import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getSessionUser } from "@/lib/auth";
import { db } from "@/lib/db";

const dataDir = process.env.POS_DATA_DIR || path.join(process.cwd(), "data");

// POST /api/backup/restore — upload a .db backup file to restore
export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "admin") return NextResponse.json({ error: "Admin only" }, { status: 403 });

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
  }
  if (file.size < 100 || file.size > 500 * 1024 * 1024) {
    return NextResponse.json({ error: "Invalid backup file size" }, { status: 400 });
  }

  const buf = Buffer.from(await file.arrayBuffer());
  // SQLite header check: "SQLite format 3\0"
  if (buf.length < 16 || buf.subarray(0, 16).toString("latin1") !== "SQLite format 3\0") {
    return NextResponse.json({ error: "Not a valid SQLite database file" }, { status: 400 });
  }

  // Save current db as safety backup, then stage the restore for next startup
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const safetyDir = path.join(dataDir, "backups");
  fs.mkdirSync(safetyDir, { recursive: true });
  try {
    db.pragma("wal_checkpoint(TRUNCATE)");
    fs.copyFileSync(path.join(dataDir, "pos.db"), path.join(safetyDir, `pre-restore-${stamp}.db`));
  } catch { /* best effort */ }

  const staged = path.join(dataDir, "pos.db.restore");
  fs.writeFileSync(staged, buf);

  return NextResponse.json({
    ok: true,
    message: "Backup uploaded. Restart the app to complete restore.",
    safetyBackup: `backups/pre-restore-${stamp}.db`,
  });
}
