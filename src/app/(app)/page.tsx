import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import DashboardCharts from "@/components/DashboardCharts";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  await requireUser();

  const today = new Date().toISOString().slice(0, 10);
  const stats = db
    .prepare(
      `SELECT COUNT(*) AS bills, COALESCE(SUM(total),0) AS revenue
       FROM sales WHERE date(created_at) = ? AND voided = 0`
    )
    .get(today) as { bills: number; revenue: number };

  const month = db
    .prepare(
      `SELECT COALESCE(SUM(total),0) AS revenue FROM sales
       WHERE strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now', 'localtime') AND voided = 0`
    )
    .get() as { revenue: number };

  const lowStock = db
    .prepare("SELECT COUNT(*) AS c FROM products WHERE stock <= low_stock")
    .get() as { c: number };

  const productCount = db.prepare("SELECT COUNT(*) AS c FROM products").get() as { c: number };
  const customerCount = db.prepare("SELECT COUNT(*) AS c FROM customers").get() as { c: number };

  const profitToday = db
    .prepare(
      `SELECT COALESCE(SUM(si.total - si.qty * si.cost - COALESCE(si.discount,0)),0) AS profit
       FROM sale_items si JOIN sales s ON s.id = si.sale_id
       WHERE date(s.created_at) = ? AND s.voided = 0`
    )
    .get(today) as { profit: number };

  const expensesToday = db
    .prepare("SELECT COALESCE(SUM(amount),0) AS total FROM expenses WHERE date(created_at) = ?")
    .get(today) as { total: number };

  const outstanding = db
    .prepare("SELECT COALESCE(-SUM(amount),0) AS bal FROM customer_ledger")
    .get() as { bal: number };

  const supplierDue = db
    .prepare("SELECT COALESCE(SUM(total - paid_amount),0) AS due FROM purchases")
    .get() as { due: number };

  const recent = db
    .prepare(
      `SELECT s.invoice_no, s.total, s.payment_method, s.created_at, u.name AS cashier
       FROM sales s LEFT JOIN users u ON u.id = s.user_id
       ORDER BY s.id DESC LIMIT 8`
    )
    .all() as { invoice_no: string; total: number; payment_method: string; created_at: string; cashier: string }[];

  const daily = db
    .prepare(
      `SELECT date(created_at) AS day, COALESCE(SUM(total),0) AS revenue
       FROM sales WHERE created_at >= date('now', '-14 days') AND voided = 0
       GROUP BY day ORDER BY day`
    )
    .all() as { day: string; revenue: number }[];

  const paymentMix = db
    .prepare(
      `SELECT COALESCE(p.method, s.payment_method) AS payment_method, SUM(COALESCE(p.amount, s.total)) AS revenue
       FROM sales s LEFT JOIN payments p ON p.sale_id = s.id
       WHERE strftime('%Y-%m', s.created_at) = strftime('%Y-%m', 'now', 'localtime') AND s.voided = 0
       GROUP BY payment_method`
    )
    .all() as { payment_method: string; revenue: number }[];

  const topProducts = db
    .prepare(
      `SELECT si.name, SUM(si.total - COALESCE(si.discount,0)) AS revenue
       FROM sale_items si JOIN sales s ON s.id = si.sale_id
       WHERE strftime('%Y-%m', s.created_at) = strftime('%Y-%m', 'now', 'localtime') AND s.voided = 0
       GROUP BY si.name ORDER BY revenue DESC LIMIT 5`
    )
    .all() as { name: string; revenue: number }[];

  const cards = [
    { label: "Today's Sales", value: `₹${stats.revenue.toFixed(2)}`, cls: "from-teal-500 to-emerald-600" },
    { label: "Today's Bills", value: stats.bills, cls: "from-blue-500 to-indigo-600" },
    { label: "This Month", value: `₹${month.revenue.toFixed(2)}`, cls: "from-violet-500 to-purple-600" },
    { label: "Today's Profit", value: `₹${profitToday.profit.toFixed(2)}`, cls: "from-emerald-500 to-green-600" },
    { label: "Today's Expenses", value: `₹${expensesToday.total.toFixed(2)}`, cls: "from-amber-500 to-orange-600" },
    { label: "Products", value: productCount.c, cls: "from-sky-500 to-cyan-600" },
    { label: "Customers", value: customerCount.c, cls: "from-rose-500 to-pink-600" },
    { label: "Low Stock", value: lowStock.c, cls: "from-red-500 to-rose-600" },
    { label: "Customer Udhaar", value: `₹${outstanding.bal.toFixed(0)}`, cls: "from-orange-500 to-amber-600" },
    { label: "Supplier Due", value: `₹${supplierDue.due.toFixed(0)}`, cls: "from-slate-600 to-slate-800" },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Dashboard</h1>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map((c) => (
          <div key={c.label} className={`rounded-xl bg-gradient-to-br ${c.cls} p-4 text-white shadow-md`}>
            <div className="text-xs font-medium text-white/80">{c.label}</div>
            <div className="mt-1 text-xl font-bold">{c.value}</div>
          </div>
        ))}
      </div>

      <DashboardCharts daily={daily} paymentMix={paymentMix} topProducts={topProducts} />

      <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <h2 className="mb-3 font-semibold">Recent Bills</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-neutral-500">
                <th className="py-2 pr-4">Invoice</th>
                <th className="py-2 pr-4">Cashier</th>
                <th className="py-2 pr-4">Payment</th>
                <th className="py-2 pr-4">Time</th>
                <th className="py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {recent.length === 0 && (
                <tr><td colSpan={5} className="py-6 text-center text-neutral-400">No sales yet</td></tr>
              )}
              {recent.map((r) => (
                <tr key={r.invoice_no} className="border-b last:border-0">
                  <td className="py-2 pr-4 font-medium">{r.invoice_no}</td>
                  <td className="py-2 pr-4">{r.cashier}</td>
                  <td className="py-2 pr-4 capitalize">{r.payment_method}</td>
                  <td className="py-2 pr-4">{new Date(r.created_at + "Z").toLocaleString()}</td>
                  <td className="py-2 text-right font-semibold">₹{r.total.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
