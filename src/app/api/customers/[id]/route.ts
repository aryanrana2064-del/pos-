import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const { name, phone, type, address, email } = await req.json();
  const sets: string[] = [];
  const vals: unknown[] = [];
  if (name !== undefined) { sets.push("name = ?"); vals.push(name); }
  if (phone !== undefined) { sets.push("phone = ?"); vals.push(phone); }
  if (type !== undefined) { sets.push("type = ?"); vals.push(type === "wholesale" ? "wholesale" : "retail"); }
  if (address !== undefined) { sets.push("address = ?"); vals.push(address); }
  if (email !== undefined) { sets.push("email = ?"); vals.push(email); }
  if (sets.length === 0) return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  vals.push(Number(id));
  db.prepare(`UPDATE customers SET ${sets.join(", ")} WHERE id = ?`).run(...(vals as never[]));
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  db.prepare("DELETE FROM customers WHERE id = ?").run(Number(id));
  return NextResponse.json({ ok: true });
}
