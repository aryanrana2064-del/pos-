import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  // Any logged-in user can see cashier names for filters; admin manages accounts
  const users = db.prepare("SELECT id, username, name, role, created_at FROM users ORDER BY id").all();
  return NextResponse.json(users);
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "admin") return NextResponse.json({ error: "Admin only" }, { status: 403 });

  const { username, password, name, role } = await req.json();
  if (!username || !password || !name) {
    return NextResponse.json({ error: "Username, password and name required" }, { status: 400 });
  }
  if (role && !["admin", "cashier"].includes(role)) {
    return NextResponse.json({ error: "Invalid role" }, { status: 400 });
  }
  const exists = db.prepare("SELECT id FROM users WHERE username = ?").get(username);
  if (exists) return NextResponse.json({ error: "Username already exists" }, { status: 409 });

  const info = db
    .prepare("INSERT INTO users (username, password_hash, name, role) VALUES (?, ?, ?, ?)")
    .run(username, bcrypt.hashSync(password, 10), name, role ?? "cashier");
  return NextResponse.json({ id: Number(info.lastInsertRowid) }, { status: 201 });
}
