import { NextRequest, NextResponse } from "next/server";
import { db, logAudit } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "admin") return NextResponse.json({ error: "Admin only" }, { status: 403 });
  const { id } = await params;
  const { delta, note } = await req.json();
  const change = Math.floor(Number(delta));
  if (!change || change === 0) {
    return NextResponse.json({ error: "Delta must be a non-zero integer" }, { status: 400 });
  }
  const product = db.prepare("SELECT id, stock FROM products WHERE id = ?").get(Number(id)) as
    | { id: number; stock: number }
    | undefined;
  if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 });
  if (product.stock + change < 0) {
    return NextResponse.json({ error: "Stock cannot go below zero" }, { status: 400 });
  }
  db.transaction(() => {
    db.prepare("UPDATE products SET stock = stock + ? WHERE id = ?").run(change, product.id);
    db.prepare(
      "INSERT INTO stock_movements (product_id, delta, reason, note, user_id) VALUES (?, ?, 'adjust', ?, ?)"
    ).run(product.id, change, note ?? "", user.id);
  })();
  logAudit(user.id, "stock.adjust", "products", String(product.id), `delta=${change} note=${note ?? ""}`);
  return NextResponse.json({ stock: product.stock + change });
}
