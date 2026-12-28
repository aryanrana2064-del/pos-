import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const from = req.nextUrl.searchParams.get("from");
  const to = req.nextUrl.searchParams.get("to");
  const rows = db
    .prepare(
      `SELECT r.*, s.invoice_no, c.name AS customer_name, u.name AS cashier
       FROM returns r
       JOIN sales s ON s.id = r.sale_id
       LEFT JOIN customers c ON c.id = s.customer_id
       LEFT JOIN users u ON u.id = r.user_id
       WHERE (? IS NULL OR date(r.created_at) >= ?)
         AND (? IS NULL OR date(r.created_at) <= ?)
       ORDER BY r.id DESC LIMIT 300`
    )
    .all(from, from, to, to);
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const saleId = Number(body.sale_id);
  const refundMethod = ["cash", "upi", "card", "credit"].includes(body.refund_method) ? body.refund_method : "cash";
  const items = body.items as { sale_item_id: number; qty: number }[];

  if (!saleId || !Array.isArray(items) || items.length === 0) {
    return NextResponse.json({ error: "Sale and items required" }, { status: 400 });
  }

  try {
    const result = db.transaction(() => {
      const sale = db.prepare("SELECT * FROM sales WHERE id = ?").get(saleId) as
        | { id: number; voided: number; invoice_no: string; customer_id: number | null }
        | undefined;
      if (!sale) throw new Error("Sale not found");
      if (sale.voided) throw new Error("Bill is already voided");

      let total = 0;
      const lines: { sale_item_id: number; product_id: number | null; name: string; qty: number; amount: number }[] = [];

      for (const it of items) {
        const qty = Math.floor(Number(it.qty));
        if (!qty || qty <= 0) continue;
        const si = db.prepare("SELECT * FROM sale_items WHERE id = ? AND sale_id = ?").get(Number(it.sale_item_id), saleId) as
          | { id: number; product_id: number | null; name: string; qty: number; price: number; total: number }
          | undefined;
        if (!si) throw new Error("Sale item not found");

        const already = (db.prepare(
          "SELECT COALESCE(SUM(ri.qty),0) AS q FROM return_items ri JOIN returns r ON r.id = ri.return_id WHERE ri.sale_item_id = ?"
        ).get(si.id) as { q: number }).q;
        const remaining = si.qty - already;
        if (qty > remaining) throw new Error(`Cannot return ${qty} of ${si.name} (only ${remaining} left)`);

        const amount = Math.round(qty * si.price * 100) / 100;
        total += amount;
        lines.push({ sale_item_id: si.id, product_id: si.product_id, name: si.name, qty, amount });

        if (si.product_id != null) {
          db.prepare("UPDATE products SET stock = stock + ? WHERE id = ?").run(qty, si.product_id);
          db.prepare(
            "INSERT INTO stock_movements (product_id, delta, reason, note, user_id) VALUES (?, ?, 'return', ?, ?)"
          ).run(si.product_id, qty, `Return ${sale.invoice_no}`, user.id);
        }
      }

      if (lines.length === 0) throw new Error("Nothing to return");
      total = Math.round(total * 100) / 100;

      const info = db
        .prepare("INSERT INTO returns (sale_id, refund_method, total, user_id) VALUES (?, ?, ?, ?)")
        .run(saleId, refundMethod, total, user.id);
      const returnId = Number(info.lastInsertRowid);

      const ins = db.prepare(
        "INSERT INTO return_items (return_id, sale_item_id, product_id, name, qty, amount) VALUES (?, ?, ?, ?, ?, ?)"
      );
      for (const l of lines) ins.run(returnId, l.sale_item_id, l.product_id, l.name, l.qty, l.amount);

      // If original sale was on credit, reduce customer's outstanding by refund to credit
      if (refundMethod === "credit" && sale.customer_id) {
        db.prepare(
          "INSERT INTO customer_ledger (customer_id, sale_id, amount, type, note, user_id) VALUES (?, ?, ?, 'payment', ?, ?)"
        ).run(sale.customer_id, saleId, total, `Return credit ${sale.invoice_no}`, user.id);
      }

      return { id: returnId, total };
    })();
    return NextResponse.json(result, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Return failed" }, { status: 400 });
  }
}
