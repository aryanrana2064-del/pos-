import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const bills = db
    .prepare(
      `SELECT h.id, h.label, h.payload, h.created_at, u.name AS cashier
       FROM held_bills h LEFT JOIN users u ON u.id = h.user_id
       ORDER BY h.id DESC LIMIT 50`
    )
    .all();
  return NextResponse.json(bills);
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { payload, label } = await req.json();
  if (!payload) return NextResponse.json({ error: "Payload required" }, { status: 400 });
  const info = db
    .prepare("INSERT INTO held_bills (user_id, payload, label) VALUES (?, ?, ?)")
    .run(user.id, JSON.stringify(payload), label ?? "");
  return NextResponse.json({ id: Number(info.lastInsertRowid) }, { status: 201 });
}
