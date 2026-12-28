import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "admin") return NextResponse.json({ error: "Admin only" }, { status: 403 });

  const limit = Math.min(Number(req.nextUrl.searchParams.get("limit")) || 200, 1000);
  const action = req.nextUrl.searchParams.get("action")?.trim() ?? "";
  const logs = db
    .prepare(
      `SELECT a.*, u.name AS user_name
       FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
       WHERE (? = '' OR a.action LIKE '%' || ? || '%')
       ORDER BY a.id DESC LIMIT ?`
    )
    .all(action, action, limit);
  return NextResponse.json(logs);
}
