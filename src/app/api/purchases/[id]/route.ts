import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const purchase = db.prepare("SELECT * FROM purchases WHERE id = ?").get(Number(id));
  if (!purchase) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const items = db.prepare("SELECT * FROM purchase_items WHERE purchase_id = ?").all(Number(id));
  return NextResponse.json({ ...(purchase as object), items });
}
