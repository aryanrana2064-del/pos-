import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

async function requireAdmin() {
  const user = await getSessionUser();
  if (!user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  if (user.role !== "admin") {
    return { error: NextResponse.json({ error: "Admin only" }, { status: 403 }) };
  }
  return { user };
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { error } = await requireAdmin();
  if (error) return error;
  const { id } = await params;
  const body = await req.json();
  const sets: string[] = [];
  const vals: unknown[] = [];
  if (body.name !== undefined) { sets.push("name = ?"); vals.push(body.name); }
  if (body.role !== undefined) {
    if (!["admin", "cashier"].includes(body.role)) {
      return NextResponse.json({ error: "Invalid role" }, { status: 400 });
    }
    sets.push("role = ?"); vals.push(body.role);
  }
  if (body.password) {
    sets.push("password_hash = ?"); vals.push(bcrypt.hashSync(body.password, 10));
  }
  if (sets.length === 0) return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  vals.push(Number(id));
  db.prepare(`UPDATE users SET ${sets.join(", ")} WHERE id = ?`).run(...(vals as never[]));
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireAdmin();
  if (error) return error;
  const { id } = await params;
  if (Number(id) === user.id) {
    return NextResponse.json({ error: "Cannot delete yourself" }, { status: 400 });
  }
  db.prepare("DELETE FROM users WHERE id = ?").run(Number(id));
  return NextResponse.json({ ok: true });
}
