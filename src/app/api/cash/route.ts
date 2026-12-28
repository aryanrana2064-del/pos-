import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const date = req.nextUrl.searchParams.get("date") || new Date().toISOString().slice(0, 10);
  const rows = db
    .prepare(
      `SELECT m.*, u.name AS cashier FROM cash_movements m
       LEFT JOIN users u ON u.id = m.user_id
       WHERE date(m.created_at) = ? ORDER BY m.id`
    )
    .all(date);
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { type, amount, note } = await req.json();
  const amt = Number(amount);
  if (!["in", "out"].includes(type) || !(amt > 0)) {
    return NextResponse.json({ error: "Type (in/out) and positive amount required" }, { status: 400 });
  }
  const info = db
    .prepare("INSERT INTO cash_movements (type, amount, note, user_id) VALUES (?, ?, ?, ?)")
    .run(type, amt, note ?? "", user.id);
  return NextResponse.json({ id: Number(info.lastInsertRowid) }, { status: 201 });
}
