import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const from = req.nextUrl.searchParams.get("from");
  const to = req.nextUrl.searchParams.get("to");
  const purchases = db
    .prepare(
      `SELECT p.*, s.name AS supplier_name, u.name AS cashier
       FROM purchases p
       LEFT JOIN suppliers s ON s.id = p.supplier_id
       LEFT JOIN users u ON u.id = p.user_id
       WHERE (? IS NULL OR date(p.created_at) >= ?)
         AND (? IS NULL OR date(p.created_at) <= ?)
       ORDER BY p.id DESC LIMIT 300`
    )
    .all(from, from, to, to);
  return NextResponse.json(purchases);
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const items = body.items as { product_id: number; qty: number; cost: number }[];
  const supplierId = body.supplier_id ? Number(body.supplier_id) : null;
  const invoiceNo = (body.invoice_no ?? "").toString();
  const paidAmount = Math.max(0, Number(body.paid_amount) || 0);

  if (!Array.isArray(items) || items.length === 0) {
    return NextResponse.json({ error: "No items" }, { status: 400 });
  }

  try {
    const result = db.transaction(() => {
      let total = 0;
      const lines: { product_id: number; name: string; qty: number; cost: number; lineTotal: number }[] = [];

      for (const it of items) {
        const qty = Math.floor(Number(it.qty));
        const cost = Math.max(0, Number(it.cost) || 0);
        if (!qty || qty <= 0) throw new Error("Invalid quantity");
        const p = db.prepare("SELECT id, name FROM products WHERE id = ?").get(Number(it.product_id)) as
          | { id: number; name: string }
          | undefined;
        if (!p) throw new Error("Product not found");
        const lineTotal = Math.round(qty * cost * 100) / 100;
        total += lineTotal;
        lines.push({ product_id: p.id, name: p.name, qty, cost, lineTotal });
        db.prepare("UPDATE products SET stock = stock + ?, cost_price = ? WHERE id = ?").run(qty, cost, p.id);
        db.prepare(
          "INSERT INTO stock_movements (product_id, delta, reason, note, user_id) VALUES (?, ?, 'purchase', ?, ?)"
        ).run(p.id, qty, invoiceNo || "Purchase", user.id);
      }

      total = Math.round(total * 100) / 100;
      const paid = Math.min(Math.round(paidAmount * 100) / 100, total);
      const status = paid <= 0 ? "unpaid" : paid >= total ? "paid" : "partial";
      const info = db
        .prepare("INSERT INTO purchases (invoice_no, supplier_id, user_id, subtotal, total, paid_amount, payment_status) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .run(invoiceNo, supplierId, user.id, total, total, paid, status);
      const purchaseId = Number(info.lastInsertRowid);

      const ins = db.prepare(
        "INSERT INTO purchase_items (purchase_id, product_id, name, qty, cost, total) VALUES (?, ?, ?, ?, ?, ?)"
      );
      for (const l of lines) ins.run(purchaseId, l.product_id, l.name, l.qty, l.cost, l.lineTotal);

      return db.prepare("SELECT * FROM purchases WHERE id = ?").get(purchaseId);
    })();
    return NextResponse.json(result, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Purchase failed" }, { status: 400 });
  }
}
