import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { getSessionUser } from "@/lib/auth";
import { db } from "@/lib/db";

const dataDir = process.env.POS_DATA_DIR || path.join(process.cwd(), "data");
const uploadDir = path.join(dataDir, "uploads");

const MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif",
};

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "admin") return NextResponse.json({ error: "Admin only" }, { status: 403 });
  const { id } = await params;

  const product = db.prepare("SELECT id FROM products WHERE id = ?").get(Number(id));
  if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 });

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file" }, { status: 400 });
  const ext = MIME_EXT[file.type];
  if (!ext) return NextResponse.json({ error: "Only JPG/PNG/WebP/GIF allowed" }, { status: 400 });
  if (file.size > 5 * 1024 * 1024) return NextResponse.json({ error: "Max 5MB" }, { status: 400 });

  fs.mkdirSync(uploadDir, { recursive: true });
  const name = `${id}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
  fs.writeFileSync(path.join(uploadDir, name), Buffer.from(await file.arrayBuffer()));

  // Remove old image file if any
  const old = db.prepare("SELECT image FROM products WHERE id = ?").get(Number(id)) as { image: string };
  if (old.image) {
    const oldName = path.basename(old.image);
    const oldPath = path.join(uploadDir, oldName);
    if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
  }

  const url = `/api/uploads/${name}`;
  db.prepare("UPDATE products SET image = ? WHERE id = ?").run(url, Number(id));
  return NextResponse.json({ image: url });
}
