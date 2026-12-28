import { NextRequest, NextResponse } from "next/server";
import { getSettings, setSettings } from "@/lib/db";
import { ShopSettings } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json(getSettings());
}

export async function PUT(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role !== "admin") return NextResponse.json({ error: "Admin only" }, { status: 403 });
  const body = (await req.json()) as Partial<ShopSettings>;
  setSettings(body);
  return NextResponse.json(getSettings());
}
