import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const from = req.nextUrl.searchParams.get("from") || "2000-01-01";
  const to = req.nextUrl.searchParams.get("to") || "2100-01-01";
  const cashier = req.nextUrl.searchParams.get("cashier");

  const cashierFilter = cashier ? "AND s.user_id = ?" : "";
  const args = cashier ? [from, to, Number(cashier)] : [from, to];

  const summary = db
    .prepare(
      `SELECT COUNT(*) AS bills, COALESCE(SUM(s.total),0) AS revenue,
              COALESCE(SUM(s.discount),0) AS discount, COALESCE(SUM(s.gst_total),0) AS gst
       FROM sales s WHERE date(s.created_at) >= ? AND date(s.created_at) <= ? AND s.voided = 0 ${cashierFilter}`
    )
    .get(...(args as never[])) as { bills: number; revenue: number; discount: number; gst: number };

  const profit = db
    .prepare(
      `SELECT COALESCE(SUM(si.total - si.qty * si.cost - COALESCE(si.discount,0) * si.total / NULLIF(si.qty * si.price,0)), 0) AS profit
       FROM sale_items si JOIN sales s ON s.id = si.sale_id
       WHERE date(s.created_at) >= ? AND date(s.created_at) <= ? AND s.voided = 0 ${cashierFilter}`
    )
    .get(...(args as never[])) as { profit: number };

  const byDay = db
    .prepare(
      `SELECT date(s.created_at) AS day, COUNT(*) AS bills, SUM(s.total) AS revenue
       FROM sales s WHERE date(s.created_at) >= ? AND date(s.created_at) <= ? AND s.voided = 0 ${cashierFilter}
       GROUP BY day ORDER BY day DESC LIMIT 60`
    )
    .all(...(args as never[]));

  const topProducts = db
    .prepare(
      `SELECT si.name, SUM(si.qty) AS qty, SUM(si.total - COALESCE(si.discount,0)) AS revenue
       FROM sale_items si JOIN sales s ON s.id = si.sale_id
       WHERE date(s.created_at) >= ? AND date(s.created_at) <= ? AND s.voided = 0 ${cashierFilter}
       GROUP BY si.name ORDER BY revenue DESC LIMIT 10`
    )
    .all(...(args as never[]));

  const lowStock = db
    .prepare("SELECT id, name, stock, low_stock FROM products WHERE stock <= low_stock ORDER BY stock ASC LIMIT 20")
    .all();

  // Payment mix from actual payments rows (split-aware); legacy sales w/o rows fall back
  const paymentMix = db
    .prepare(
      `SELECT COALESCE(p.method, s.payment_method) AS payment_method,
              COUNT(DISTINCT s.id) AS bills, SUM(COALESCE(p.amount, s.total)) AS revenue
       FROM sales s
       LEFT JOIN payments p ON p.sale_id = s.id
       WHERE date(s.created_at) >= ? AND date(s.created_at) <= ? AND s.voided = 0 ${cashierFilter}
       GROUP BY payment_method`
    )
    .all(...(args as never[]));

  const byCashier = db
    .prepare(
      `SELECT u.name AS cashier, COUNT(*) AS bills, COALESCE(SUM(s.total),0) AS revenue
       FROM sales s LEFT JOIN users u ON u.id = s.user_id
       WHERE date(s.created_at) >= ? AND date(s.created_at) <= ? AND s.voided = 0
       GROUP BY s.user_id ORDER BY revenue DESC`
    )
    .all(from, to);

  const byCategory = db
    .prepare(
      `SELECT COALESCE(NULLIF(p.category,''),'Uncategorized') AS category,
              SUM(si.total - COALESCE(si.discount,0)) AS revenue, SUM(si.qty) AS qty
       FROM sale_items si
       JOIN sales s ON s.id = si.sale_id
       LEFT JOIN products p ON p.id = si.product_id
       WHERE date(s.created_at) >= ? AND date(s.created_at) <= ? AND s.voided = 0 ${cashierFilter}
       GROUP BY category ORDER BY revenue DESC LIMIT 10`
    )
    .all(...(args as never[]));

  const stockValuation = db
    .prepare("SELECT COALESCE(SUM(stock * cost_price),0) AS value, COALESCE(SUM(stock * price),0) AS retail FROM products")
    .get() as { value: number; retail: number };

  const expenses = db
    .prepare(
      `SELECT COALESCE(SUM(amount),0) AS total, COUNT(*) AS count FROM expenses
       WHERE date(created_at) >= ? AND date(created_at) <= ?`
    )
    .get(from, to) as { total: number; count: number };

  const returns = db
    .prepare(
      `SELECT COALESCE(SUM(r.total),0) AS total, COUNT(*) AS count FROM returns r
       JOIN sales s ON s.id = r.sale_id
       WHERE date(r.created_at) >= ? AND date(r.created_at) <= ?`
    )
    .get(from, to) as { total: number; count: number };

  return NextResponse.json({
    summary, profit, byDay, topProducts, lowStock, paymentMix,
    byCashier, byCategory, stockValuation, expenses, returns,
  });
}
