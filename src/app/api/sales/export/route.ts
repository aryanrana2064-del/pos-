import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

function csvEscape(v: unknown) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(req: NextRequest) {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const from = req.nextUrl.searchParams.get("from") || "2000-01-01";
  const to = req.nextUrl.searchParams.get("to") || "2100-01-01";

  const sales = db
    .prepare(
      `SELECT s.invoice_no, s.created_at, s.subtotal, s.discount, s.gst_total, s.total,
              s.payment_method, s.voided, s.void_reason,
              c.name AS customer, u.name AS cashier
       FROM sales s
       LEFT JOIN customers c ON c.id = s.customer_id
       LEFT JOIN users u ON u.id = s.user_id
       WHERE date(s.created_at) >= ? AND date(s.created_at) <= ?
       ORDER BY s.id`
    )
    .all(from, to) as Record<string, unknown>[];

  const header = [
    "Invoice", "Date", "Customer", "Cashier", "Payment", "Subtotal", "Discount", "GST", "Total", "Status", "Void Reason",
  ];
  const rows = sales.map((s) => [
    s.invoice_no, s.created_at, s.customer ?? "Walk-in", s.cashier,
    s.payment_method, s.subtotal, s.discount, s.gst_total, s.total,
    s.voided ? "VOID" : "OK", s.void_reason ?? "",
  ]);

  const csv = "\uFEFF" + [header, ...rows].map((r) => r.map(csvEscape).join(",")).join("\r\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="sales-${from}-to-${to}.csv"`,
    },
  });
}
