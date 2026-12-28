"use client";

import { useEffect, useMemo, useState } from "react";

interface Product { id: number; name: string; price: number; cost_price: number; stock: number }
interface Supplier { id: number; name: string }
interface Purchase {
  id: number; invoice_no: string; supplier_name: string | null; total: number;
  paid_amount: number; payment_status: string;
  created_at: string; cashier: string;
}
interface PurchaseItem { product_id: number; name: string; qty: number; cost: number; total: number }
interface Detail extends Purchase { items: PurchaseItem[] }

const inr = (n: number) => `₹${Number(n).toFixed(2)}`;

export default function PurchasesClient() {
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [supplierId, setSupplierId] = useState("");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [paidAmount, setPaidAmount] = useState("");
  const [lines, setLines] = useState<{ product_id: number; qty: string; cost: string }[]>([
    { product_id: 0, qty: "", cost: "" },
  ]);

  async function load() {
    const [p, s, pr] = await Promise.all([
      fetch("/api/purchases").then((r) => r.json()),
      fetch("/api/suppliers").then((r) => r.json()),
      fetch("/api/products").then((r) => r.json()),
    ]);
    setPurchases(Array.isArray(p) ? p : []);
    setSuppliers(Array.isArray(s) ? s : []);
    setProducts(Array.isArray(pr) ? pr : []);
  }

  useEffect(() => { load(); }, []);

  const total = useMemo(
    () => lines.reduce((sum, l) => sum + (Number(l.qty) || 0) * (Number(l.cost) || 0), 0),
    [lines]
  );

  function setLine(i: number, patch: Partial<(typeof lines)[number]>) {
    setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    const items = lines
      .filter((l) => l.product_id && Number(l.qty) > 0)
      .map((l) => ({ product_id: l.product_id, qty: Number(l.qty), cost: Number(l.cost) || 0 }));
    if (items.length === 0) { setError("Add at least one item"); setBusy(false); return; }
    const res = await fetch("/api/purchases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        supplier_id: supplierId ? Number(supplierId) : null,
        invoice_no: invoiceNo,
        paid_amount: paidAmount === "" ? 0 : Number(paidAmount),
        items,
      }),
    });
    setBusy(false);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error || "Save failed");
      return;
    }
    setShowForm(false);
    setLines([{ product_id: 0, qty: "", cost: "" }]);
    setSupplierId(""); setInvoiceNo(""); setPaidAmount("");
    load();
  }

  async function openDetail(id: number) {
    const res = await fetch(`/api/purchases/${id}`);
    if (res.ok) setDetail(await res.json());
  }

  const input = "rounded-lg border border-neutral-300 px-2 py-1.5 text-sm outline-none focus:border-neutral-900";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Purchases</h1>
        <button onClick={() => setShowForm(true)} className="ml-auto rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-700">
          + New Purchase
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-neutral-500">
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Supplier Invoice</th>
              <th className="px-4 py-3">Supplier</th>
              <th className="px-4 py-3">By</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3 text-right">Paid</th>
              <th className="px-4 py-3 text-right">Status</th>
            </tr>
          </thead>
          <tbody>
            {purchases.map((p) => (
              <tr key={p.id} className="cursor-pointer border-b last:border-0 hover:bg-neutral-50" onClick={() => openDetail(p.id)}>
                <td className="px-4 py-2.5">{new Date(p.created_at + "Z").toLocaleString()}</td>
                <td className="px-4 py-2.5 font-medium">{p.invoice_no || "—"}</td>
                <td className="px-4 py-2.5 text-neutral-500">{p.supplier_name || "—"}</td>
                <td className="px-4 py-2.5 text-neutral-500">{p.cashier}</td>
                <td className="px-4 py-2.5 text-right font-semibold">{inr(p.total)}</td>
                <td className="px-4 py-2.5 text-right text-neutral-500">{inr(p.paid_amount ?? 0)}</td>
                <td className="px-4 py-2.5 text-right">
                  <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${
                    p.payment_status === "paid" ? "bg-emerald-100 text-emerald-700" :
                    p.payment_status === "partial" ? "bg-amber-100 text-amber-700" : "bg-red-100 text-red-600"
                  }`}>{p.payment_status || "unpaid"}</span>
                </td>
              </tr>
            ))}
            {purchases.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-neutral-400">No purchases yet</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setShowForm(false)}>
          <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-bold">New Purchase Bill</h2>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <label className="text-sm font-medium">Supplier
                <select className={input + " mt-1 w-full"} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                  <option value="">— None —</option>
                  {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium">Supplier Invoice No.
                <input className={input + " mt-1 w-full"} value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} />
              </label>
              <label className="text-sm font-medium">Paid Now (₹)
                <input type="number" min="0" step="0.01" className={input + " mt-1 w-full"} value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} placeholder="0 = credit" />
              </label>
            </div>

            <div className="mt-4 space-y-2">
              {lines.map((l, i) => (
                <div key={i} className="grid grid-cols-[1fr_90px_110px_32px] items-center gap-2">
                  <select
                    required
                    className={input + " w-full"}
                    value={l.product_id}
                    onChange={(e) => {
                      const pid = Number(e.target.value);
                      const p = products.find((x) => x.id === pid);
                      setLine(i, { product_id: pid, cost: p ? String(p.cost_price || "") : l.cost });
                    }}
                  >
                    <option value={0}>Select product...</option>
                    {products.map((p) => <option key={p.id} value={p.id}>{p.name} (stock {p.stock})</option>)}
                  </select>
                  <input required type="number" min="1" placeholder="Qty" className={input + " w-full"} value={l.qty} onChange={(e) => setLine(i, { qty: e.target.value })} />
                  <input required type="number" min="0" step="0.01" placeholder="Cost ₹" className={input + " w-full"} value={l.cost} onChange={(e) => setLine(i, { cost: e.target.value })} />
                  <button type="button" onClick={() => setLines((ls) => ls.filter((_, idx) => idx !== i))} className="text-red-500">✕</button>
                </div>
              ))}
              <button type="button" onClick={() => setLines((ls) => [...ls, { product_id: 0, qty: "", cost: "" }])} className="text-sm text-blue-600 hover:underline">
                + Add row
              </button>
            </div>

            <div className="mt-4 flex justify-between border-t pt-3 text-lg font-bold">
              <span>Total Purchase</span><span>{inr(total)}</span>
            </div>
            <p className="mt-1 text-xs text-neutral-500">Stock will be added automatically and cost price updated.</p>
            {error && <div className="mt-3 rounded bg-red-50 px-3 py-2 text-sm text-red-600">{error}</div>}
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setShowForm(false)} className="flex-1 rounded-lg bg-neutral-100 py-2.5 font-semibold">Cancel</button>
              <button type="submit" disabled={busy} className="flex-1 rounded-lg bg-neutral-900 py-2.5 font-semibold text-white disabled:opacity-50">
                {busy ? "Saving..." : "Save Purchase"}
              </button>
            </div>
          </form>
        </div>
      )}

      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setDetail(null)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold">Purchase #{detail.id}</h3>
            <p className="text-sm text-neutral-500">{new Date(detail.created_at + "Z").toLocaleString()} · {detail.supplier_name || "No supplier"}</p>
            <div className="mt-3 space-y-1 text-sm">
              {detail.items.map((i, idx) => (
                <div key={idx} className="flex justify-between">
                  <span>{i.qty} × {i.name} <span className="text-xs text-neutral-400">@{inr(i.cost)}</span></span>
                  <span>{inr(i.total)}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 flex justify-between border-t pt-2 font-bold"><span>Total</span><span>{inr(detail.total)}</span></div>
            <button onClick={() => setDetail(null)} className="mt-5 w-full rounded-lg bg-neutral-900 py-2.5 font-semibold text-white">Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
