import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  const customers = db
    .prepare(
      `SELECT c.*,
        (SELECT COALESCE(-SUM(l.amount),0) FROM customer_ledger l WHERE l.customer_id = c.id) AS balance,
        (SELECT COUNT(*) FROM sales s WHERE s.customer_id = c.id AND s.voided = 0) AS total_bills,
        (SELECT COALESCE(SUM(s.total),0) FROM sales s WHERE s.customer_id = c.id AND s.voided = 0) AS total_spent
       FROM customers c
       WHERE (? = '' OR c.name LIKE '%' || ? || '%' OR c.phone LIKE '%' || ? || '%')
       ORDER BY c.name LIMIT 200`
    )
    .all(q, q, q);
  return NextResponse.json(customers);
}

export async function POST(req: NextRequest) {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { name, phone, type, address, email } = await req.json();
  if (!name) return NextResponse.json({ error: "Name required" }, { status: 400 });
  const info = db
    .prepare("INSERT INTO customers (name, phone, type, address, email) VALUES (?, ?, ?, ?, ?)")
    .run(name, phone ?? "", ["retail", "wholesale"].includes(type) ? type : "retail", address ?? "", email ?? "");
  return NextResponse.json({ id: Number(info.lastInsertRowid) }, { status: 201 });
}
