import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const from = req.nextUrl.searchParams.get("from");
  const to = req.nextUrl.searchParams.get("to");
  const expenses = db
    .prepare(
      `SELECT e.*, u.name AS cashier FROM expenses e
       LEFT JOIN users u ON u.id = e.user_id
       WHERE (? IS NULL OR date(e.created_at) >= ?)
         AND (? IS NULL OR date(e.created_at) <= ?)
       ORDER BY e.id DESC LIMIT 300`
    )
    .all(from, from, to, to);
  return NextResponse.json(expenses);
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { title, amount, category, paid_via } = await req.json();
  if (!title || !(Number(amount) > 0)) {
    return NextResponse.json({ error: "Title and amount required" }, { status: 400 });
  }
  const info = db
    .prepare("INSERT INTO expenses (title, amount, category, paid_via, user_id) VALUES (?, ?, ?, ?, ?)")
    .run(title, Number(amount), category ?? "", ["cash", "upi", "card"].includes(paid_via) ? paid_via : "cash", user.id);
  return NextResponse.json({ id: Number(info.lastInsertRowid) }, { status: 201 });
}
