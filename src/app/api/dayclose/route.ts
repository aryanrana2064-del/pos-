import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const date = req.nextUrl.searchParams.get("date") || new Date().toISOString().slice(0, 10);

  // Split-aware payment totals: sum payments rows, fall back to sales.payment_method
  const byPayment = db
    .prepare(
      `SELECT COALESCE(p.method, s.payment_method) AS method,
              COUNT(DISTINCT s.id) AS bills, SUM(COALESCE(p.amount, s.total)) AS total
       FROM sales s LEFT JOIN payments p ON p.sale_id = s.id
       WHERE date(s.created_at) = ? AND s.voided = 0
       GROUP BY method`
    )
    .all(date);

  const returns = db
    .prepare(
      `SELECT refund_method, COUNT(*) AS count, COALESCE(SUM(total),0) AS total
       FROM returns WHERE date(created_at) = ? GROUP BY refund_method`
    )
    .all(date);

  const cashExpenses = db
    .prepare(
      "SELECT COALESCE(SUM(amount),0) AS total, COUNT(*) AS count FROM expenses WHERE date(created_at) = ? AND paid_via = 'cash'"
    )
    .get(date) as { total: number; count: number };

  const cashMovements = db
    .prepare(
      `SELECT type, COALESCE(SUM(amount),0) AS total, COUNT(*) AS count
       FROM cash_movements WHERE date(created_at) = ? GROUP BY type`
    )
    .all(date) as { type: string; total: number; count: number }[];

  const bills = db
    .prepare(
      `SELECT COUNT(*) AS bills, COALESCE(SUM(total),0) AS revenue FROM sales
       WHERE date(created_at) = ? AND voided = 0`
    )
    .get(date) as { bills: number; revenue: number };

  const profit = db
    .prepare(
      `SELECT COALESCE(SUM(si.total - si.qty * si.cost - COALESCE(si.discount,0)),0) AS profit
       FROM sale_items si JOIN sales s ON s.id = si.sale_id
       WHERE date(s.created_at) = ? AND s.voided = 0`
    )
    .get(date) as { profit: number };

  const opening = db
    .prepare("SELECT opening_cash FROM day_closes WHERE close_date = ?")
    .get(date) as { opening_cash: number } | undefined;

  // Expected cash in drawer = opening + cash sales - cash refunds - cash expenses + manual in - out
  const cashSales = (byPayment as { method: string; total: number }[]).find((p) => p.method === "cash")?.total ?? 0;
  const cashRefunds = (returns as { refund_method: string; total: number }[]).find((r) => r.refund_method === "cash")?.total ?? 0;
  const manualIn = (cashMovements as { type: string; total: number }[]).find((m) => m.type === "in")?.total ?? 0;
  const manualOut = (cashMovements as { type: string; total: number }[]).find((m) => m.type === "out")?.total ?? 0;
  const expected =
    (opening?.opening_cash ?? 0) + cashSales - cashRefunds - cashExpenses.total + manualIn - manualOut;

  return NextResponse.json({
    date, bills, profit,
    byPayment, returns, cashExpenses, cashMovements,
    openingCash: opening?.opening_cash ?? null,
    expectedCash: Math.round(expected * 100) / 100,
  });
}

// POST — save day close (opening cash, actual cash counted, notes)
export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { date, opening_cash, actual_cash, notes } = await req.json();
  const closeDate = date || new Date().toISOString().slice(0, 10);
  const opening = Math.max(0, Number(opening_cash) || 0);
  const actual = actual_cash != null && actual_cash !== "" ? Number(actual_cash) : null;

  // Recompute expected with this opening cash
  const cashSales = (db.prepare(
    `SELECT COALESCE(SUM(p.amount),0) AS t FROM payments p JOIN sales s ON s.id = p.sale_id
     WHERE date(s.created_at) = ? AND s.voided = 0 AND p.method = 'cash'`
  ).get(closeDate) as { t: number }).t;
  const legacyCash = (db.prepare(
    `SELECT COALESCE(SUM(s.total),0) AS t FROM sales s
     WHERE date(s.created_at) = ? AND s.voided = 0 AND s.payment_method = 'cash'
       AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.sale_id = s.id)`
  ).get(closeDate) as { t: number }).t;
  const cashRefunds = (db.prepare(
    "SELECT COALESCE(SUM(total),0) AS t FROM returns WHERE date(created_at) = ? AND refund_method = 'cash'"
  ).get(closeDate) as { t: number }).t;
  const cashExp = (db.prepare(
    "SELECT COALESCE(SUM(amount),0) AS t FROM expenses WHERE date(created_at) = ? AND paid_via = 'cash'"
  ).get(closeDate) as { t: number }).t;
  const moves = db.prepare(
    "SELECT type, COALESCE(SUM(amount),0) AS t FROM cash_movements WHERE date(created_at) = ? GROUP BY type"
  ).all(closeDate) as { type: string; t: number }[];
  const mIn = moves.find((m) => m.type === "in")?.t ?? 0;
  const mOut = moves.find((m) => m.type === "out")?.t ?? 0;

  const expected = Math.round((opening + cashSales + legacyCash - cashRefunds - cashExp + mIn - mOut) * 100) / 100;
  const difference = actual != null ? Math.round((actual - expected) * 100) / 100 : null;

  db.prepare(
    `INSERT INTO day_closes (close_date, opening_cash, expected_cash, actual_cash, difference, notes, user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(close_date) DO UPDATE SET opening_cash=excluded.opening_cash, expected_cash=excluded.expected_cash,
       actual_cash=excluded.actual_cash, difference=excluded.difference, notes=excluded.notes, user_id=excluded.user_id`
  ).run(closeDate, opening, expected, actual, difference, notes ?? "", user.id);

  return NextResponse.json({ ok: true, expectedCash: expected, difference });
}
