import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const entries = db
    .prepare(
      `SELECT l.*, s.invoice_no, u.name AS cashier
       FROM customer_ledger l
       LEFT JOIN sales s ON s.id = l.sale_id
       LEFT JOIN users u ON u.id = l.user_id
       WHERE l.customer_id = ? ORDER BY l.id DESC LIMIT 200`
    )
    .all(Number(id));
  const balance = (db.prepare(
    "SELECT COALESCE(SUM(amount),0) AS b FROM customer_ledger WHERE customer_id = ?"
  ).get(Number(id)) as { b: number }).b;
  // balance: negative = customer owes us (udhaar), positive = advance/credit
  return NextResponse.json({ entries, balance: -balance });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const { amount, note } = await req.json();
  const amt = Number(amount);
  if (!(amt > 0)) return NextResponse.json({ error: "Amount must be positive" }, { status: 400 });
  const cust = db.prepare("SELECT id FROM customers WHERE id = ?").get(Number(id));
  if (!cust) return NextResponse.json({ error: "Customer not found" }, { status: 404 });
  const info = db
    .prepare("INSERT INTO customer_ledger (customer_id, amount, type, note, user_id) VALUES (?, ?, 'payment', ?, ?)")
    .run(Number(id), amt, note ?? "Payment received", user.id);
  return NextResponse.json({ id: Number(info.lastInsertRowid) }, { status: 201 });
}
