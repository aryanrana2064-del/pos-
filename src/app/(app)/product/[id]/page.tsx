import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const inr = (n: number) => `₹${Number(n).toFixed(2)}`;

export default async function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  const pid = Number(id);

  const product = db.prepare("SELECT * FROM products WHERE id = ?").get(pid) as Record<string, unknown> | undefined;
  if (!product) notFound();

  const movements = db
    .prepare(
      `SELECT m.*, u.name AS cashier FROM stock_movements m
       LEFT JOIN users u ON u.id = m.user_id
       WHERE m.product_id = ? ORDER BY m.id DESC LIMIT 100`
    )
    .all(pid) as { id: number; delta: number; reason: string; note: string; created_at: string; cashier: string }[];

  const sales = db
    .prepare(
      `SELECT si.qty, si.price, si.total, s.invoice_no, s.created_at, s.voided
       FROM sale_items si JOIN sales s ON s.id = si.sale_id
       WHERE si.product_id = ? ORDER BY si.id DESC LIMIT 100`
    )
    .all(pid) as { qty: number; price: number; total: number; invoice_no: string; created_at: string; voided: number }[];

  const purchases = db
    .prepare(
      `SELECT pi.qty, pi.cost, pi.total, p.invoice_no, p.created_at
       FROM purchase_items pi JOIN purchases p ON p.id = pi.purchase_id
       WHERE pi.product_id = ? ORDER BY pi.id DESC LIMIT 50`
    )
    .all(pid) as { qty: number; cost: number; total: number; invoice_no: string; created_at: string }[];

  const totalSold = sales.filter((s) => !s.voided).reduce((a, s) => a + s.qty, 0);
  const revenue = sales.filter((s) => !s.voided).reduce((a, s) => a + s.total, 0);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Link href="/inventory" className="rounded-lg bg-white px-3 py-1.5 text-sm shadow-sm ring-1 ring-slate-200 hover:bg-slate-50">← Inventory</Link>
        <h1 className="text-2xl font-bold">{String(product.name)}</h1>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          ["Selling Price", inr(Number(product.price))],
          ["Cost Price", inr(Number(product.cost_price))],
          ["Current Stock", String(product.stock)],
          ["Total Sold", String(totalSold)],
          ["Revenue", inr(revenue)],
          ["Category", String(product.category || "—")],
          ["Barcode", String(product.barcode || "—")],
          ["SKU", String(product.sku || "—")],
        ].map(([l, v]) => (
          <div key={l} className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
            <div className="text-xs text-neutral-500">{l}</div>
            <div className="mt-1 text-lg font-bold">{v}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <h2 className="mb-3 font-semibold">Stock Movements</h2>
          <div className="max-h-80 overflow-y-auto">
            <table className="w-full text-sm">
              <tbody>
                {movements.length === 0 && <tr><td className="py-4 text-center text-neutral-400">No movements</td></tr>}
                {movements.map((m) => (
                  <tr key={m.id} className="border-b last:border-0">
                    <td className="py-1.5">{new Date(m.created_at + "Z").toLocaleString()}</td>
                    <td className="py-1.5 capitalize">{m.reason}</td>
                    <td className={`py-1.5 text-right font-semibold ${m.delta > 0 ? "text-emerald-600" : "text-red-500"}`}>
                      {m.delta > 0 ? "+" : ""}{m.delta}
                    </td>
                    <td className="py-1.5 pl-3 text-neutral-400">{m.note || m.cashier || ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <h2 className="mb-3 font-semibold">Sales History</h2>
          <div className="max-h-80 overflow-y-auto">
            <table className="w-full text-sm">
              <tbody>
                {sales.length === 0 && <tr><td className="py-4 text-center text-neutral-400">No sales</td></tr>}
                {sales.map((s, i) => (
                  <tr key={i} className="border-b last:border-0">
                    <td className="py-1.5 font-medium">{s.invoice_no}{s.voided ? " (VOID)" : ""}</td>
                    <td className="py-1.5">{s.qty} × {inr(s.price)}</td>
                    <td className="py-1.5 text-right font-semibold">{inr(s.total)}</td>
                    <td className="py-1.5 pl-3 text-neutral-400">{new Date(s.created_at + "Z").toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
        <h2 className="mb-3 font-semibold">Purchase History</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-neutral-500">
                <th className="py-2">Date</th><th className="py-2">Invoice</th>
                <th className="py-2 text-right">Qty</th><th className="py-2 text-right">Cost</th><th className="py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {purchases.length === 0 && <tr><td colSpan={5} className="py-4 text-center text-neutral-400">No purchases</td></tr>}
              {purchases.map((p, i) => (
                <tr key={i} className="border-b last:border-0">
                  <td className="py-1.5">{new Date(p.created_at + "Z").toLocaleString()}</td>
                  <td className="py-1.5">{p.invoice_no || "—"}</td>
                  <td className="py-1.5 text-right">{p.qty}</td>
                  <td className="py-1.5 text-right">{inr(p.cost)}</td>
                  <td className="py-1.5 text-right font-semibold">{inr(p.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
