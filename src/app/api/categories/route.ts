import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const rows = db
    .prepare(
      `SELECT category AS name, COUNT(*) AS products,
        COALESCE(SUM(stock * cost_price),0) AS stock_value
       FROM products WHERE category != '' GROUP BY category ORDER BY category`
    )
    .all();
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "admin") return NextResponse.json({ error: "Admin only" }, { status: 403 });
  const { action, from, to } = await req.json();

  if (action === "rename" && from && to) {
    db.prepare("UPDATE products SET category = ? WHERE category = ?").run(to, from);
    return NextResponse.json({ ok: true });
  }
  if (action === "delete" && from) {
    db.prepare("UPDATE products SET category = '' WHERE category = ?").run(from);
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
