"use client";

import { useEffect, useState } from "react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

interface Report {
  summary: { bills: number; revenue: number; discount: number; gst: number };
  profit: { profit: number };
  byDay: { day: string; bills: number; revenue: number }[];
  topProducts: { name: string; qty: number; revenue: number }[];
  lowStock: { id: number; name: string; stock: number; low_stock: number }[];
  paymentMix: { payment_method: string; bills: number; revenue: number }[];
  byCashier: { cashier: string; bills: number; revenue: number }[];
  byCategory: { category: string; revenue: number; qty: number }[];
  stockValuation: { value: number; retail: number };
  expenses: { total: number; count: number };
  returns: { total: number; count: number };
}
interface Sale {
  id: number; invoice_no: string; subtotal: number; discount: number; total: number;
  gst_total: number; payment_method: string; created_at: string;
  cashier: string; customer_name: string | null; voided: number;
}
interface SaleDetail extends Sale {
  items: { id: number; name: string; qty: number; returned_qty: number; price: number; cost: number; discount: number; total: number; gst_rate: number }[];
  returns: { id: number; refund_method: string; total: number; created_at: string }[];
  payments: { method: string; amount: number }[];
  customer_phone?: string;
  void_reason?: string;
  voided_at?: string;
  received_amount: number | null;
  change_amount: number;
}
interface Settings { shop_name: string; shop_address: string; shop_phone: string; shop_gstin: string; receipt_footer: string; paper_width: string }
interface User { id: number; name: string; role: string }

const inr = (n: number) => `₹${Number(n).toFixed(2)}`;
const PIE_COLORS = ["#0d9488", "#2563eb", "#7c3aed", "#f59e0b", "#dc2626", "#64748b"];

export default function ReportsClient({ isAdmin }: { isAdmin: boolean }) {
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = today.slice(0, 8) + "01";
  const [from, setFrom] = useState(monthStart);
  const [to, setTo] = useState(today);
  const [cashier, setCashier] = useState("");
  const [users, setUsers] = useState<User[]>([]);
  const [showVoided, setShowVoided] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const [sales, setSales] = useState<Sale[]>([]);
  const [detail, setDetail] = useState<SaleDetail | null>(null);
  const [returnQty, setReturnQty] = useState<Record<number, string>>({});
  const [refundMethod, setRefundMethod] = useState("cash");
  const [returnBusy, setReturnBusy] = useState(false);
  const [settings, setSettings] = useState<Settings>({ shop_name: "MY STORE", shop_address: "", shop_phone: "", shop_gstin: "", receipt_footer: "", paper_width: "80" });

  async function load() {
    const params = new URLSearchParams({ from, to });
    if (cashier) params.set("cashier", cashier);
    const [r, s] = await Promise.all([
      fetch(`/api/reports?${params}`).then((x) => x.json()),
      fetch(`/api/sales?from=${from}&to=${to}${showVoided ? "&voided=1" : ""}${cashier ? `&cashier=${cashier}` : ""}`).then((x) => x.json()),
    ]);
    setReport(r);
    setSales(Array.isArray(s) ? s : []);
  }

  useEffect(() => { load(); }, [from, to, showVoided, cashier]);
  useEffect(() => {
    fetch("/api/settings").then((r) => r.json()).then(setSettings).catch(() => {});
    fetch("/api/users").then((r) => r.json()).then((d) => setUsers(Array.isArray(d) ? d : [])).catch(() => {});
  }, []);

  async function openDetail(id: number) {
    const res = await fetch(`/api/sales/${id}`);
    if (res.ok) {
      const d = await res.json();
      setDetail(d);
      setReturnQty({});
      setRefundMethod("cash");
    }
  }

  async function submitReturn() {
    if (!detail) return;
    const items = Object.entries(returnQty)
      .map(([id, q]) => ({ sale_item_id: Number(id), qty: Math.floor(Number(q) || 0) }))
      .filter((i) => i.qty > 0);
    if (items.length === 0) { alert("Enter qty to return"); return; }
    setReturnBusy(true);
    const res = await fetch("/api/returns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sale_id: detail.id, items, refund_method: refundMethod }),
    });
    setReturnBusy(false);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      alert(d.error || "Return failed");
      return;
    }
    openDetail(detail.id);
    load();
  }

  async function voidSale() {
    if (!detail) return;
    const reason = prompt("Void reason (optional):", "");
    if (reason === null) return;
    const res = await fetch(`/api/sales/${detail.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      alert(d.error || "Void failed");
      return;
    }
    setDetail(null);
    load();
  }

  const dayChart = (report?.byDay ?? []).slice().reverse().map((d) => ({ ...d, label: d.day.slice(5) }));
  const pieData = (report?.paymentMix ?? []).map((p) => ({ name: p.payment_method, value: p.revenue }));
  const catData = report?.byCategory ?? [];
  const maxCat = Math.max(1, ...catData.map((c) => c.revenue));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Reports</h1>
        <div className="ml-auto flex flex-wrap items-center gap-2 text-sm">
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5" />
          <span>to</span>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5" />
          <select value={cashier} onChange={(e) => setCashier(e.target.value)} className="rounded-lg border border-neutral-300 bg-white px-2 py-1.5">
            <option value="">All cashiers</option>
            {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <label className="flex items-center gap-1.5 text-neutral-600">
            <input type="checkbox" checked={showVoided} onChange={(e) => setShowVoided(e.target.checked)} />
            Show voided
          </label>
          <a
            href={`/api/sales/export?from=${from}&to=${to}`}
            className="rounded-lg bg-neutral-900 px-3 py-1.5 font-semibold text-white hover:bg-neutral-700"
          >
            Export CSV
          </a>
        </div>
      </div>

      {report && (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: "Total Bills", value: report.summary.bills },
              { label: "Revenue", value: inr(report.summary.revenue) },
              { label: "Discounts", value: inr(report.summary.discount) },
              { label: "GST Collected", value: inr(report.summary.gst) },
              { label: "Profit", value: inr(report.profit.profit) },
              { label: "Avg Bill", value: inr(report.summary.bills ? report.summary.revenue / report.summary.bills : 0) },
            ].map((c) => (
              <div key={c.label} className="rounded-xl bg-white p-4 shadow-sm">
                <div className="text-xs text-neutral-500">{c.label}</div>
                <div className={`mt-1 text-xl font-bold ${c.label === "Profit" ? "text-emerald-600" : ""}`}>{c.value}</div>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-xl bg-white p-4 shadow-sm lg:col-span-2">
              <h2 className="mb-3 font-semibold">Sales Trend</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dayChart} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0d9488" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="#0d9488" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${v}`} width={60} />
                    <Tooltip formatter={(v) => inr(Number(v))} />
                    <Area type="monotone" dataKey="revenue" stroke="#0d9488" strokeWidth={2} fill="url(#rev)" name="Revenue" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl bg-white p-4 shadow-sm">
              <h2 className="mb-3 font-semibold">Payment Mix</h2>
              {pieData.length === 0 ? (
                <p className="py-10 text-center text-sm text-neutral-400">No data</p>
              ) : (
                <>
                  <div className="h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={45} outerRadius={70} paddingAngle={3}>
                          {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                        </Pie>
                        <Tooltip formatter={(v) => inr(Number(v))} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="mt-2 space-y-1 text-xs">
                    {pieData.map((p, i) => (
                      <div key={p.name} className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }} />
                        <span className="flex-1 capitalize">{p.name}</span>
                        <span className="font-semibold">{inr(p.value)}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-xl bg-white p-4 shadow-sm">
              <h2 className="mb-3 font-semibold">Top Products</h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.topProducts} layout="vertical" margin={{ top: 0, right: 10, left: 10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${v}`} />
                    <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v) => inr(Number(v))} />
                    <Bar dataKey="revenue" fill="#2563eb" radius={[0, 4, 4, 0]} name="Revenue" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl bg-white p-4 shadow-sm">
              <h2 className="mb-3 font-semibold">Category-wise Sales</h2>
              <div className="space-y-2 text-sm">
                {catData.length === 0 && <p className="text-neutral-400">No data</p>}
                {catData.map((c) => (
                  <div key={c.category}>
                    <div className="flex justify-between text-xs">
                      <span className="truncate">{c.category}</span>
                      <span className="font-medium">{inr(c.revenue)}</span>
                    </div>
                    <div className="mt-0.5 h-2 rounded bg-neutral-100">
                      <div className="h-2 rounded bg-teal-500" style={{ width: `${(c.revenue / maxCat) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-white p-4 shadow-sm">
              <h2 className="mb-3 font-semibold">Cashier Performance</h2>
              <table className="w-full text-sm">
                <tbody>
                  {(report.byCashier ?? []).length === 0 && <tr><td className="py-4 text-neutral-400">No data</td></tr>}
                  {(report.byCashier ?? []).map((c) => (
                    <tr key={c.cashier} className="border-b last:border-0">
                      <td className="py-2">{c.cashier || "Unknown"}</td>
                      <td className="py-2 text-right text-neutral-500">{c.bills} bills</td>
                      <td className="py-2 text-right font-semibold">{inr(c.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-xl bg-white p-4 shadow-sm">
              <h2 className="mb-3 font-semibold">Expenses & Returns</h2>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between border-b pb-2">
                  <span className="text-neutral-600">Expenses ({report.expenses.count})</span>
                  <span className="font-semibold text-red-500">-{inr(report.expenses.total)}</span>
                </div>
                <div className="flex justify-between border-b pb-2">
                  <span className="text-neutral-600">Returns ({report.returns.count})</span>
                  <span className="font-semibold text-amber-600">-{inr(report.returns.total)}</span>
                </div>
                <div className="flex justify-between border-b pb-2">
                  <span className="text-neutral-600">Stock value (cost)</span>
                  <span className="font-semibold">{inr(report.stockValuation.value)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-600">Stock value (retail)</span>
                  <span className="font-semibold">{inr(report.stockValuation.retail)}</span>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-white p-4 shadow-sm lg:col-span-2">
              <h2 className="mb-3 font-semibold">Low Stock Alerts</h2>
              {report.lowStock.length === 0 && <p className="text-sm text-neutral-400">All stock levels OK</p>}
              <div className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
                {report.lowStock.map((p) => (
                  <div key={p.id} className="flex justify-between">
                    <a href={`/product/${p.id}`} className="truncate hover:underline">{p.name}</a>
                    <span className="font-semibold text-red-500">{p.stock} left</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      <div className="rounded-xl bg-white p-4 shadow-sm">
        <h2 className="mb-3 font-semibold">Bills ({sales.length}) — click a bill to view/reprint</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-neutral-500">
                <th className="py-2 pr-4">Invoice</th>
                <th className="py-2 pr-4">Customer</th>
                <th className="py-2 pr-4">Cashier</th>
                <th className="py-2 pr-4">Payment</th>
                <th className="py-2 pr-4">Date</th>
                <th className="py-2 pr-4 text-right">Total</th>
                <th className="py-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody>
              {sales.length === 0 && (
                <tr><td colSpan={7} className="py-6 text-center text-neutral-400">No bills in this range</td></tr>
              )}
              {sales.map((s) => (
                <tr key={s.id} className="cursor-pointer border-b last:border-0 hover:bg-neutral-50" onClick={() => openDetail(s.id)}>
                  <td className="py-2 pr-4 font-medium">{s.invoice_no}</td>
                  <td className="py-2 pr-4">{s.customer_name || "Walk-in"}</td>
                  <td className="py-2 pr-4">{s.cashier}</td>
                  <td className="py-2 pr-4 capitalize">{s.payment_method}</td>
                  <td className="py-2 pr-4">{new Date(s.created_at + "Z").toLocaleString()}</td>
                  <td className="py-2 pr-4 text-right font-semibold">{inr(s.total)}</td>
                  <td className="py-2 text-right">
                    {s.voided ? (
                      <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-600">VOID</span>
                    ) : (
                      <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-600">OK</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bill detail modal */}
      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setDetail(null)}>
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="text-center">
              <h3 className="text-xl font-bold">{settings.shop_name}</h3>
              {settings.shop_address && <p className="text-xs text-neutral-500">{settings.shop_address}</p>}
              {settings.shop_phone && <p className="text-xs text-neutral-500">Ph: {settings.shop_phone}</p>}
              <h4 className="mt-2 font-semibold">{detail.invoice_no}</h4>
              <p className="text-xs text-neutral-500">
                {new Date(detail.created_at + "Z").toLocaleString()} · {detail.cashier}
                {detail.customer_name ? ` · ${detail.customer_name}` : ""}
              </p>
              {detail.voided ? (
                <p className="mt-1 text-sm font-semibold text-red-600">
                  VOIDED{detail.voided_at ? ` on ${new Date(detail.voided_at + "Z").toLocaleString()}` : ""}
                  {detail.void_reason ? ` — ${detail.void_reason}` : ""}
                </p>
              ) : null}
            </div>
            <hr className="my-3" />
            <div className="space-y-1 text-sm">
              {detail.items.map((i, idx) => {
                const returnable = i.qty - (i.returned_qty || 0);
                return (
                  <div key={idx} className="flex items-center justify-between gap-2">
                    <span className="flex-1">
                      {i.qty} × {i.name} <span className="text-xs text-neutral-400">@{inr(i.price)}</span>
                      {(i.discount || 0) > 0 && <span className="ml-1 text-xs text-amber-600">(−{inr(i.discount)})</span>}
                      {(i.returned_qty || 0) > 0 && (
                        <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-700">
                          {i.returned_qty} returned
                        </span>
                      )}
                    </span>
                    <span>{inr(i.total)}</span>
                    {!detail.voided && returnable > 0 && (
                      <input
                        type="number" min="0" max={returnable} placeholder="0"
                        value={returnQty[i.id] ?? ""}
                        onChange={(e) => setReturnQty((m) => ({ ...m, [i.id]: e.target.value }))}
                        className="w-14 rounded border border-neutral-300 px-1.5 py-1 text-right text-xs"
                        title={`Return qty (max ${returnable})`}
                      />
                    )}
                  </div>
                );
              })}
            </div>
            {!detail.voided && detail.items.some((i) => i.qty - (i.returned_qty || 0) > 0) && (
              <div className="mt-3 flex items-center gap-2 rounded-lg bg-neutral-50 p-2.5">
                <select value={refundMethod} onChange={(e) => setRefundMethod(e.target.value)} className="rounded border border-neutral-300 px-2 py-1.5 text-sm">
                  <option value="cash">Refund Cash</option>
                  <option value="upi">Refund UPI</option>
                  <option value="card">Refund Card</option>
                  <option value="credit">Credit to Udhaar</option>
                </select>
                <button onClick={submitReturn} disabled={returnBusy} className="flex-1 rounded-lg bg-amber-500 py-2 text-sm font-semibold text-white hover:bg-amber-400 disabled:opacity-50">
                  {returnBusy ? "..." : "Return Items"}
                </button>
              </div>
            )}
            {detail.returns.length > 0 && (
              <div className="mt-2 text-xs text-neutral-500">
                Returns: {detail.returns.map((r) => `${inr(r.total)} (${r.refund_method})`).join(", ")}
              </div>
            )}
            <hr className="my-3" />
            <div className="space-y-1 text-sm">
              <div className="flex justify-between"><span>Subtotal</span><span>{inr(detail.subtotal)}</span></div>
              {detail.discount > 0 && (
                <div className="flex justify-between"><span>Bill discount</span><span>-{inr(detail.discount)}</span></div>
              )}
              <div className="flex justify-between"><span>GST included</span><span>{inr(detail.gst_total)}</span></div>
              <div className="flex justify-between text-lg font-bold"><span>Total</span><span>{inr(detail.total)}</span></div>
              {(detail.payments?.length ?? 0) > 0 ? (
                detail.payments.map((p, i) => (
                  <div key={i} className="flex justify-between capitalize"><span>{p.method}</span><span>{inr(p.amount)}</span></div>
                ))
              ) : (
                <div className="flex justify-between capitalize"><span>Payment</span><span>{detail.payment_method}</span></div>
              )}
              {detail.received_amount != null && (
                <>
                  <div className="flex justify-between"><span>Received</span><span>{inr(detail.received_amount)}</span></div>
                  <div className="flex justify-between font-semibold text-emerald-600"><span>Change</span><span>{inr(detail.change_amount)}</span></div>
                </>
              )}
            </div>
            <div className="mt-5 flex gap-2">
              <button onClick={() => window.print()} className="flex-1 rounded-lg bg-neutral-900 py-2.5 font-semibold text-white">
                Print
              </button>
              {isAdmin && !detail.voided && (
                <button onClick={voidSale} className="flex-1 rounded-lg bg-red-600 py-2.5 font-semibold text-white hover:bg-red-500">
                  Void Bill
                </button>
              )}
              <button onClick={() => setDetail(null)} className="flex-1 rounded-lg bg-neutral-100 py-2.5 font-semibold">
                Close
              </button>
            </div>

            {/* Printable copy */}
            <div id="receipt-print" className="hidden print:block">
              <div style={{ fontFamily: "monospace", maxWidth: settings.paper_width === "a4" ? 700 : 300, margin: "0 auto", fontSize: settings.paper_width === "a4" ? 14 : 13 }}>
                <div style={{ textAlign: "center" }}>
                  <h2 style={{ margin: 0, fontSize: settings.paper_width === "a4" ? 24 : 18 }}>{settings.shop_name}</h2>
                  {settings.shop_address && <p style={{ margin: "2px 0" }}>{settings.shop_address}</p>}
                  {settings.shop_phone && <p style={{ margin: "2px 0" }}>Ph: {settings.shop_phone}</p>}
                  {settings.shop_gstin && <p style={{ margin: "2px 0" }}>GSTIN: {settings.shop_gstin}</p>}
                  <p style={{ margin: "4px 0" }}>{detail.invoice_no}</p>
                  <p style={{ margin: "2px 0" }}>{new Date(detail.created_at + "Z").toLocaleString()}</p>
                  {detail.customer_name && <p style={{ margin: "2px 0" }}>Customer: {detail.customer_name}</p>}
                  {detail.voided && <p style={{ margin: "2px 0", fontWeight: "bold" }}>*** VOID ***</p>}
                </div>
                <hr />
                {detail.items.map((i, idx) => (
                  <div key={idx}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span>{i.qty} x {i.name}</span>
                      <span>{inr(i.total)}</span>
                    </div>
                    {(i.discount || 0) > 0 && (
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#666" }}>
                        <span>item discount</span><span>-{inr(i.discount)}</span>
                      </div>
                    )}
                  </div>
                ))}
                <hr />
                {detail.discount > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>Bill discount</span><span>-{inr(detail.discount)}</span>
                  </div>
                )}
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>GST included</span><span>{inr(detail.gst_total)}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontWeight: "bold", fontSize: 16 }}>
                  <span>TOTAL</span><span>{inr(detail.total)}</span>
                </div>
                {(detail.payments?.length ?? 0) > 0
                  ? detail.payments.map((p, i) => (
                      <div key={i} style={{ display: "flex", justifyContent: "space-between", textTransform: "capitalize" }}>
                        <span>{p.method}</span><span>{inr(p.amount)}</span>
                      </div>
                    ))
                  : <div style={{ display: "flex", justifyContent: "space-between", textTransform: "capitalize" }}><span>{detail.payment_method}</span><span>{inr(detail.total)}</span></div>}
                {settings.receipt_footer && <div style={{ textAlign: "center", marginTop: 8 }}>{settings.receipt_footer}</div>}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
