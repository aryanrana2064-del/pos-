"use client";

import { useEffect, useState } from "react";

interface DayClose {
  date: string;
  bills: { bills: number; revenue: number };
  profit: { profit: number };
  byPayment: { method: string; bills: number; total: number }[];
  returns: { refund_method: string; count: number; total: number }[];
  cashExpenses: { total: number; count: number };
  cashMovements: { type: string; total: number; count: number }[];
  openingCash: number | null;
  expectedCash: number;
}
interface CashMove { id: number; type: string; amount: number; note: string; created_at: string; cashier: string }

const inr = (n: number) => `₹${Number(n).toFixed(2)}`;

export default function DayCloseClient({ isAdmin }: { isAdmin: boolean }) {
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(today);
  const [data, setData] = useState<DayClose | null>(null);
  const [moves, setMoves] = useState<CashMove[]>([]);
  const [form, setForm] = useState({ type: "in", amount: "", note: "" });
  const [opening, setOpening] = useState("");
  const [actual, setActual] = useState("");
  const [notes, setNotes] = useState("");
  const [saved, setSaved] = useState(false);

  async function load() {
    const [d, m] = await Promise.all([
      fetch(`/api/dayclose?date=${date}`).then((r) => r.json()),
      fetch(`/api/cash?date=${date}`).then((r) => r.json()),
    ]);
    setData(d);
    setMoves(Array.isArray(m) ? m : []);
    if (d?.openingCash != null) setOpening(String(d.openingCash));
    setSaved(false);
  }

  useEffect(() => { load(); }, [date]);

  async function addMove(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/cash", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, amount: Number(form.amount) }),
    });
    setForm({ type: "in", amount: "", note: "" });
    load();
  }

  async function saveClose() {
    const res = await fetch("/api/dayclose", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date,
        opening_cash: Number(opening) || 0,
        actual_cash: actual === "" ? null : Number(actual),
        notes,
      }),
    });
    if (res.ok) {
      setSaved(true);
      load();
    }
  }

  const cashSales = data?.byPayment.find((p) => p.method === "cash")?.total ?? 0;
  const cashReturns = data?.returns.find((r) => r.refund_method === "cash")?.total ?? 0;
  const cashIn = data?.cashMovements.find((m) => m.type === "in")?.total ?? 0;
  const cashOutManual = data?.cashMovements.find((m) => m.type === "out")?.total ?? 0;
  const openingNum = Number(opening) || 0;
  const expectedCash = data?.expectedCash ?? (openingNum + cashSales - cashReturns - (data?.cashExpenses.total ?? 0) + cashIn - cashOutManual);
  const diff = actual !== "" ? Number(actual) - expectedCash : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Day Close</h1>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5" />
        {saved && <span className="rounded bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-700">Day close saved</span>}
      </div>

      {data && (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              { label: "Bills", value: data.bills.bills },
              { label: "Revenue", value: inr(data.bills.revenue) },
              { label: "Profit", value: inr(data.profit.profit) },
              { label: "Expected Cash", value: inr(expectedCash) },
            ].map((c) => (
              <div key={c.label} className="rounded-xl bg-white p-4 shadow-sm">
                <div className="text-xs text-neutral-500">{c.label}</div>
                <div className="mt-1 text-xl font-bold">{c.value}</div>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl bg-white p-4 shadow-sm">
              <h2 className="mb-3 font-semibold">Sales by Payment</h2>
              <div className="space-y-2 text-sm">
                {data.byPayment.length === 0 && <p className="text-neutral-400">No sales</p>}
                {data.byPayment.map((p) => (
                  <div key={p.method} className="flex justify-between border-b pb-2 last:border-0">
                    <span className="capitalize">{p.method} ({p.bills} bills)</span>
                    <span className="font-semibold">{inr(p.total)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-white p-4 shadow-sm">
              <h2 className="mb-3 font-semibold">Cash Position</h2>
              <div className="space-y-1.5 text-sm">
                {[
                  ["Opening cash", `+ ${inr(openingNum)}`],
                  ["Cash sales", `+ ${inr(cashSales)}`],
                  ["Cash refunds", `- ${inr(cashReturns)}`],
                  ["Cash expenses", `- ${inr(data.cashExpenses.total)}`],
                  ["Cash added manually", `+ ${inr(cashIn)}`],
                  ["Cash taken out", `- ${inr(cashOutManual)}`],
                ].map(([label, val]) => (
                  <div key={label} className="flex justify-between">
                    <span className="text-neutral-600">{label}</span>
                    <span className="font-medium">{val}</span>
                  </div>
                ))}
                <div className="flex justify-between border-t pt-2 text-base font-bold">
                  <span>Expected in drawer</span><span>{inr(expectedCash)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Day close form */}
          <div className="rounded-xl bg-white p-4 shadow-sm">
            <h2 className="mb-3 font-semibold">Close Day</h2>
            <div className="grid gap-3 sm:grid-cols-4">
              <label className="text-sm font-medium">Opening cash (₹)
                <input type="number" min="0" step="0.01" value={opening} onChange={(e) => setOpening(e.target.value)} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm" />
              </label>
              <label className="text-sm font-medium">Actual counted cash (₹)
                <input type="number" min="0" step="0.01" value={actual} onChange={(e) => setActual(e.target.value)} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm" />
              </label>
              <label className="text-sm font-medium">Notes
                <input value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm" placeholder="Optional" />
              </label>
              <div className="flex items-end">
                <button onClick={saveClose} className="w-full rounded-lg bg-neutral-900 py-2.5 font-semibold text-white hover:bg-neutral-700">
                  Save Day Close
                </button>
              </div>
            </div>
            {diff != null && (
              <div className={`mt-3 rounded-lg px-3 py-2 text-sm font-semibold ${Math.abs(diff) < 0.01 ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                Difference: {diff >= 0 ? "surplus" : "shortage"} {inr(Math.abs(diff))}
              </div>
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl bg-white p-4 shadow-sm">
              <h2 className="mb-3 font-semibold">Returns ({data.returns.length ? data.returns.reduce((s, r) => s + r.count, 0) : 0})</h2>
              <div className="space-y-1.5 text-sm">
                {data.returns.length === 0 && <p className="text-neutral-400">No returns</p>}
                {data.returns.map((r, i) => (
                  <div key={i} className="flex justify-between border-b pb-1.5 last:border-0">
                    <span className="capitalize">{r.refund_method} refunds ({r.count})</span>
                    <span className="font-medium">{inr(r.total)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-white p-4 shadow-sm">
              <h2 className="mb-3 font-semibold">Cash In / Out</h2>
              <form onSubmit={addMove} className="mb-3 flex gap-2">
                <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="rounded-lg border border-neutral-300 px-2 py-1.5 text-sm">
                  <option value="in">Cash In</option>
                  <option value="out">Cash Out</option>
                </select>
                <input required type="number" min="0.01" step="0.01" placeholder="Amount" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="w-28 rounded-lg border border-neutral-300 px-2 py-1.5 text-sm" />
                <input placeholder="Note" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className="flex-1 rounded-lg border border-neutral-300 px-2 py-1.5 text-sm" />
                <button className="rounded-lg bg-neutral-900 px-3 py-1.5 text-sm font-semibold text-white">Add</button>
              </form>
              <div className="space-y-1.5 text-sm">
                {moves.length === 0 && <p className="text-neutral-400">No manual entries</p>}
                {moves.map((m) => (
                  <div key={m.id} className="flex justify-between border-b pb-1.5 last:border-0">
                    <span>{m.type === "in" ? "↓" : "↑"} {m.note || m.type} <span className="text-xs text-neutral-400">{m.cashier}</span></span>
                    <span className={`font-medium ${m.type === "in" ? "text-emerald-600" : "text-red-500"}`}>
                      {m.type === "in" ? "+" : "-"}{inr(m.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
