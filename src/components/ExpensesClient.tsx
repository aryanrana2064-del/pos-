"use client";

import { useEffect, useState } from "react";

interface Expense {
  id: number; title: string; amount: number; category: string;
  paid_via: string; created_at: string; cashier: string;
}

const inr = (n: number) => `₹${Number(n).toFixed(2)}`;

export default function ExpensesClient({ isAdmin }: { isAdmin: boolean }) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: "", amount: "", category: "", paid_via: "cash" });
  const [error, setError] = useState("");

  async function load() {
    const res = await fetch("/api/expenses");
    if (res.ok) setExpenses(await res.json());
  }

  useEffect(() => { load(); }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/expenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, amount: Number(form.amount) }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error || "Save failed");
      return;
    }
    setShowForm(false);
    setForm({ title: "", amount: "", category: "", paid_via: "cash" });
    setError("");
    load();
  }

  async function remove(e: Expense) {
    if (!confirm(`Delete expense "${e.title}"?`)) return;
    await fetch(`/api/expenses/${e.id}`, { method: "DELETE" });
    load();
  }

  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const input = "w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-900";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Expenses</h1>
        <span className="text-sm text-neutral-500">Total: <b>{inr(total)}</b></span>
        <button onClick={() => setShowForm(true)} className="ml-auto rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-700">
          + Add Expense
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-neutral-500">
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Paid Via</th>
              <th className="px-4 py-3">By</th>
              <th className="px-4 py-3 text-right">Amount</th>
              {isAdmin && <th className="px-4 py-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {expenses.map((e) => (
              <tr key={e.id} className="border-b last:border-0 hover:bg-neutral-50">
                <td className="px-4 py-2.5">{new Date(e.created_at + "Z").toLocaleString()}</td>
                <td className="px-4 py-2.5 font-medium">{e.title}</td>
                <td className="px-4 py-2.5 text-neutral-500">{e.category || "—"}</td>
                <td className="px-4 py-2.5 capitalize">{e.paid_via}</td>
                <td className="px-4 py-2.5 text-neutral-500">{e.cashier}</td>
                <td className="px-4 py-2.5 text-right font-semibold">{inr(e.amount)}</td>
                {isAdmin && (
                  <td className="px-4 py-2.5 text-right">
                    <button onClick={() => remove(e)} className="text-red-500 hover:underline">Delete</button>
                  </td>
                )}
              </tr>
            ))}
            {expenses.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-neutral-400">No expenses</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setShowForm(false)}>
          <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-bold">Add Expense</h2>
            <label className="mt-4 block text-sm font-medium">Title</label>
            <input required autoFocus className={input + " mt-1"} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Shop rent, electricity" />
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="block text-sm font-medium">Amount (₹)
                <input required type="number" min="0.01" step="0.01" className={input + " mt-1"} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
              </label>
              <label className="block text-sm font-medium">Category
                <input className={input + " mt-1"} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Rent, Utilities..." />
              </label>
            </div>
            <label className="mt-3 block text-sm font-medium">Paid Via</label>
            <select className={input + " mt-1"} value={form.paid_via} onChange={(e) => setForm({ ...form, paid_via: e.target.value })}>
              <option value="cash">Cash</option>
              <option value="upi">UPI</option>
              <option value="card">Card</option>
            </select>
            {error && <div className="mt-3 rounded bg-red-50 px-3 py-2 text-sm text-red-600">{error}</div>}
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setShowForm(false)} className="flex-1 rounded-lg bg-neutral-100 py-2.5 font-semibold">Cancel</button>
              <button type="submit" className="flex-1 rounded-lg bg-neutral-900 py-2.5 font-semibold text-white">Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
