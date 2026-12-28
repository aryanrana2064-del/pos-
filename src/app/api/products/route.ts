import { NextRequest, NextResponse } from "next/server";
import { db, logAudit } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  const cat = req.nextUrl.searchParams.get("category")?.trim() ?? "";
  const sql = `SELECT p.*,
      (SELECT GROUP_CONCAT(barcode, ',') FROM product_barcodes pb WHERE pb.product_id = p.id) AS alt_barcodes
    FROM products p
    WHERE (? = '' OR p.name LIKE '%' || ? || '%' OR p.sku LIKE '%' || ? || '%' OR p.barcode LIKE '%' || ? || '%'
      OR EXISTS (SELECT 1 FROM product_barcodes pb WHERE pb.product_id = p.id AND pb.barcode LIKE '%' || ? || '%'))
      AND (? = '' OR p.category = ?)
    ORDER BY p.name`;
  const products = db.prepare(sql).all(q, q, q, q, q, cat, cat);
  return NextResponse.json(products);
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "admin") {
    return NextResponse.json({ error: "Admin only" }, { status: 403 });
  }
  const body = await req.json();
  const { name, sku, barcode, category, price, wholesale_price, cost_price, gst_rate, stock, low_stock, unit, brand, image, barcodes } = body;
  if (!name || price == null) {
    return NextResponse.json({ error: "Name and price required" }, { status: 400 });
  }
  // Auto SKU if empty
  let finalSku = sku ?? "";
  if (!finalSku) {
    const maxId = (db.prepare("SELECT COALESCE(MAX(id),0) AS m FROM products").get() as { m: number }).m + 1;
    finalSku = `SKU-${String(maxId).padStart(5, "0")}`;
  }
  const info = db
    .prepare(
      `INSERT INTO products (name, sku, barcode, category, price, wholesale_price, cost_price, gst_rate, stock, low_stock, unit, brand, image)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      name, finalSku, barcode ?? "", category ?? "",
      Number(price), Number(wholesale_price ?? 0), Number(cost_price ?? 0), Number(gst_rate ?? 18),
      Number(stock ?? 0), Number(low_stock ?? 5), unit || "pcs", brand ?? "", image ?? ""
    );
  const productId = Number(info.lastInsertRowid);
  const extra = Array.isArray(barcodes) ? barcodes.filter(Boolean) : [];
  const insBc = db.prepare("INSERT OR IGNORE INTO product_barcodes (product_id, barcode) VALUES (?, ?)");
  for (const b of extra) insBc.run(productId, String(b));
  logAudit(user.id, "product.create", "products", String(productId), name);
  return NextResponse.json({ id: productId }, { status: 201 });
}
