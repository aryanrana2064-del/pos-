import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

function csvEscape(v: unknown) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const HEADER = ["name", "sku", "barcode", "category", "price", "cost_price", "gst_rate", "stock", "low_stock", "wholesale_price", "unit", "brand"];

export async function GET() {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const products = db.prepare("SELECT * FROM products ORDER BY name").all() as Record<string, unknown>[];
  const rows = products.map((p) => HEADER.map((h) => p[h]));
  const csv = "﻿" + [HEADER, ...rows].map((r) => r.map(csvEscape).join(",")).join("\r\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="products.csv"',
    },
  });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "admin") return NextResponse.json({ error: "Admin only" }, { status: 403 });

  const { products } = await req.json();
  if (!Array.isArray(products) || products.length === 0) {
    return NextResponse.json({ error: "No products" }, { status: 400 });
  }
  const ins = db.prepare(
    `INSERT INTO products (name, sku, barcode, category, price, cost_price, gst_rate, stock, low_stock, wholesale_price, unit, brand)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  let imported = 0;
  const errors: string[] = [];
  db.transaction(() => {
    products.forEach((p: Record<string, unknown>, i: number) => {
      try {
        if (!p.name) throw new Error("name required");
        ins.run(
          String(p.name), String(p.sku ?? ""), String(p.barcode ?? ""), String(p.category ?? ""),
          Number(p.price) || 0, Number(p.cost_price) || 0, Number(p.gst_rate ?? 18) || 18,
          Number(p.stock) || 0, Number(p.low_stock ?? 5), Number(p.wholesale_price) || 0,
          String(p.unit || "pcs"), String(p.brand ?? "")
        );
        imported++;
      } catch (e) {
        errors.push(`Row ${i + 1}: ${e instanceof Error ? e.message : "failed"}`);
      }
    });
  })();
  return NextResponse.json({ imported, errors: errors.slice(0, 10) }, { status: 201 });
}
