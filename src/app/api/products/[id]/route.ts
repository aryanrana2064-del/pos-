import { NextRequest, NextResponse } from "next/server";
import { db, logAudit } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

async function requireAdmin() {
  const user = await getSessionUser();
  if (!user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  if (user.role !== "admin") {
    return { error: NextResponse.json({ error: "Admin only" }, { status: 403 }) };
  }
  return { user };
}

const NUM_FIELDS = ["price", "wholesale_price", "cost_price", "gst_rate", "stock", "low_stock"];
const TEXT_FIELDS = ["name", "sku", "barcode", "category", "unit", "brand", "image"];

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireAdmin();
  if (error) return error;
  const { id } = await params;
  const body = await req.json();
  const sets: string[] = [];
  const vals: unknown[] = [];
  for (const f of [...TEXT_FIELDS, ...NUM_FIELDS]) {
    if (body[f] !== undefined) {
      sets.push(`${f} = ?`);
      vals.push(NUM_FIELDS.includes(f) ? Number(body[f]) : String(body[f] ?? ""));
    }
  }
  if (body.barcodes !== undefined) {
    db.prepare("DELETE FROM product_barcodes WHERE product_id = ?").run(Number(id));
    const ins = db.prepare("INSERT OR IGNORE INTO product_barcodes (product_id, barcode) VALUES (?, ?)");
    for (const b of Array.isArray(body.barcodes) ? body.barcodes : []) {
      if (b) ins.run(Number(id), String(b));
    }
  }
  if (sets.length > 0) {
    vals.push(Number(id));
    db.prepare(`UPDATE products SET ${sets.join(", ")} WHERE id = ?`).run(...(vals as never[]));
    logAudit(user!.id, "product.update", "products", id, Object.keys(body).join(","));
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { error } = await requireAdmin();
  if (error) return error;
  const { id } = await params;
  db.prepare("DELETE FROM products WHERE id = ?").run(Number(id));
  return NextResponse.json({ ok: true });
}
