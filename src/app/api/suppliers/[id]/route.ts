import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const { name, phone, address, gstin } = await req.json();
  const sets: string[] = [];
  const vals: unknown[] = [];
  for (const [k, v] of Object.entries({ name, phone, address, gstin })) {
    if (v !== undefined) { sets.push(`${k} = ?`); vals.push(v); }
  }
  if (sets.length === 0) return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  vals.push(Number(id));
  db.prepare(`UPDATE suppliers SET ${sets.join(", ")} WHERE id = ?`).run(...(vals as never[]));
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  db.prepare("DELETE FROM suppliers WHERE id = ?").run(Number(id));
  return NextResponse.json({ ok: true });
}
