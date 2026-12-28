import { NextRequest, NextResponse } from "next/server";
import { db, logAudit } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const sale = db
    .prepare(
      `SELECT s.*, u.name AS cashier, c.name AS customer_name, c.phone AS customer_phone
       FROM sales s
       LEFT JOIN users u ON u.id = s.user_id
       LEFT JOIN customers c ON c.id = s.customer_id
       WHERE s.id = ?`
    )
    .get(Number(id)) as Record<string, unknown> | undefined;
  if (!sale) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const items = db
    .prepare(
      `SELECT si.*,
        (SELECT COALESCE(SUM(ri.qty),0) FROM return_items ri JOIN returns r ON r.id = ri.return_id
         WHERE ri.sale_item_id = si.id) AS returned_qty
       FROM sale_items si WHERE si.sale_id = ?`
    )
    .all(Number(id));
  const returns = db.prepare("SELECT * FROM returns WHERE sale_id = ? ORDER BY id").all(Number(id));
  const payments = db.prepare("SELECT * FROM payments WHERE sale_id = ? ORDER BY id").all(Number(id));
  return NextResponse.json({ ...sale, items, returns, payments });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "admin") return NextResponse.json({ error: "Admin only" }, { status: 403 });
  const { id } = await params;
  const { reason } = await req.json().catch(() => ({}));

  try {
    const result = db.transaction(() => {
      const sale = db.prepare("SELECT * FROM sales WHERE id = ?").get(Number(id)) as
        | { id: number; voided: number; invoice_no: string }
        | undefined;
      if (!sale) throw new Error("Sale not found");
      if (sale.voided) throw new Error("Bill already voided");

      db.prepare(
        "UPDATE sales SET voided = 1, voided_at = datetime('now'), void_reason = ? WHERE id = ?"
      ).run(reason ?? "", sale.id);

      const items = db.prepare("SELECT product_id, qty FROM sale_items WHERE sale_id = ?").all(sale.id) as
        | { product_id: number | null; qty: number }[];
      const restock = db.prepare("UPDATE products SET stock = stock + ? WHERE id = ?");
      const move = db.prepare(
        "INSERT INTO stock_movements (product_id, delta, reason, note, user_id) VALUES (?, ?, 'void', ?, ?)"
      );
      for (const it of items) {
        if (it.product_id == null) continue;
        restock.run(it.qty, it.product_id);
        move.run(it.product_id, it.qty, `Void ${sale.invoice_no}`, user.id);
      }
      logAudit(user.id, "sale.void", "sales", String(sale.id), `Voided ${sale.invoice_no}: ${reason ?? ""}`);
      return { ok: true };
    })();
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Void failed" }, { status: 400 });
  }
}
