import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  const rows = db
    .prepare(
      `SELECT s.*,
        (SELECT COALESCE(SUM(p.total),0) FROM purchases p WHERE p.supplier_id = s.id) AS purchased,
        (SELECT COALESCE(SUM(p.paid_amount),0) FROM purchases p WHERE p.supplier_id = s.id) AS paid,
        (SELECT COALESCE(SUM(p.total - p.paid_amount),0) FROM purchases p WHERE p.supplier_id = s.id) AS outstanding
       FROM suppliers s
       WHERE (? = '' OR s.name LIKE '%' || ? || '%' OR s.phone LIKE '%' || ? || '%')
       ORDER BY s.name`
    )
    .all(q, q, q);
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { name, phone, address, gstin } = await req.json();
  if (!name) return NextResponse.json({ error: "Name required" }, { status: 400 });
  const info = db
    .prepare("INSERT INTO suppliers (name, phone, address, gstin) VALUES (?, ?, ?, ?)")
    .run(name, phone ?? "", address ?? "", gstin ?? "");
  return NextResponse.json({ id: Number(info.lastInsertRowid) }, { status: 201 });
}
