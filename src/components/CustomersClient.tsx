"use client";

import { useEffect, useState } from "react";

interface Customer {
  id: number; name: string; phone: string; balance: number;
  type: string; address: string; email: string;
  total_bills: number; total_spent: number;
}
interface LedgerEntry {
  id: number; amount: number; type: string; note: string;
  invoice_no: string | null; created_at: string; cashier: string;
}

const inr = (n: number) => `₹${Number(n).toFixed(2)}`;

export default function CustomersClient() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Customer | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", type: "retail", address: "", email: "" });
  const [error, setError] = useState("");
  const [ledgerFor, setLedgerFor] = useState<Customer | null>(null);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [payAmount, setPayAmount] = useState("");
  const [payNote, setPayNote] = useState("");

  async function load(query = "") {
    const res = await fetch(`/api/customers?q=${encodeURIComponent(query)}`);
    if (res.ok) setCustomers(await res.json());
  }

  useEffect(() => { load(); }, []);
  useEffect(() => {
    const t = setTimeout(() => load(q), 200);
    return () => clearTimeout(t);
  }, [q]);

  function openNew() { setEditing(null); setForm({ name: "", phone: "", type: "retail", address: "", email: "" }); setError(""); setShowForm(true); }
  function openEdit(c: Customer) {
    setEditing(c);
    setForm({ name: c.name, phone: c.phone, type: c.type || "retail", address: c.address || "", email: c.email || "" });
    setError(""); setShowForm(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(editing ? `/api/customers/${editing.id}` : "/api/customers", {
      method: editing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error || "Save failed");
      return;
    }
    setShowForm(false);
    load(q);
  }

  async function remove(c: Customer) {
    if (!confirm(`Delete customer "${c.name}"?`)) return;
    await fetch(`/api/customers/${c.id}`, { method: "DELETE" });
    load(q);
  }

  async function openLedger(c: Customer) {
    setLedgerFor(c);
    const res = await fetch(`/api/customers/${c.id}/ledger`);
    if (res.ok) {
      const d = await res.json();
      setLedger(d.entries);
    }
  }

  async function addPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!ledgerFor) return;
    const res = await fetch(`/api/customers/${ledgerFor.id}/ledger`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: Number(payAmount), note: payNote }),
    });
    if (res.ok) {
      setPayAmount(""); setPayNote("");
      openLedger(ledgerFor);
      load(q);
    }
  }

  const input = "w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-900";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Customers</h1>
        <input
          placeholder="Search name / phone..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="flex-1 rounded-lg border border-neutral-300 bg-white px-4 py-2 min-w-48"
        />
        <button onClick={openNew} className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-700">
          + Add Customer
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-neutral-500">
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3 text-right">Bills</th>
              <th className="px-4 py-3 text-right">Total Spent</th>
              <th className="px-4 py-3 text-right">Udhaar Balance</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id} className="border-b last:border-0 hover:bg-neutral-50">
                <td className="px-4 py-2.5 font-medium">{c.name}</td>
                <td className="px-4 py-2.5">
                  <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${c.type === "wholesale" ? "bg-violet-100 text-violet-700" : "bg-slate-100 text-slate-600"}`}>
                    {c.type === "wholesale" ? "Wholesale" : "Retail"}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-neutral-500">{c.phone || "—"}</td>
                <td className="px-4 py-2.5 text-right text-neutral-500">{c.total_bills}</td>
                <td className="px-4 py-2.5 text-right text-neutral-500">{inr(c.total_spent)}</td>
                <td className={`px-4 py-2.5 text-right font-semibold ${c.balance > 0 ? "text-red-500" : "text-emerald-600"}`}>
                  {inr(c.balance)}
                </td>
                <td className="px-4 py-2.5 text-right whitespace-nowrap">
                  <button onClick={() => openLedger(c)} className="mr-3 text-emerald-600 hover:underline">Ledger</button>
                  <button onClick={() => openEdit(c)} className="mr-3 text-blue-600 hover:underline">Edit</button>
                  <button onClick={() => remove(c)} className="text-red-500 hover:underline">Delete</button>
                </td>
              </tr>
            ))}
            {customers.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-neutral-400">No customers</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setShowForm(false)}>
          <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-bold">{editing ? "Edit Customer" : "Add Customer"}</h2>
            <label className="mt-4 block text-sm font-medium">Name</label>
            <input required autoFocus className={input + " mt-1"} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <label className="mt-3 block text-sm font-medium">Phone</label>
            <input className={input + " mt-1"} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <label className="mt-3 block text-sm font-medium">Type</label>
            <select className={input + " mt-1"} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              <option value="retail">Retail</option>
              <option value="wholesale">Wholesale (special prices)</option>
            </select>
            <label className="mt-3 block text-sm font-medium">Address</label>
            <input className={input + " mt-1"} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            <label className="mt-3 block text-sm font-medium">Email</label>
            <input type="email" className={input + " mt-1"} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            {error && <div className="mt-3 rounded bg-red-50 px-3 py-2 text-sm text-red-600">{error}</div>}
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setShowForm(false)} className="flex-1 rounded-lg bg-neutral-100 py-2.5 font-semibold">Cancel</button>
              <button type="submit" className="flex-1 rounded-lg bg-neutral-900 py-2.5 font-semibold text-white">Save</button>
            </div>
          </form>
        </div>
      )}

      {ledgerFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setLedgerFor(null)}>
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-bold">{ledgerFor.name} — Ledger</h2>
            <p className="text-sm text-neutral-500">
              Balance: <b className={ledgerFor.balance > 0 ? "text-red-500" : "text-emerald-600"}>{inr(ledgerFor.balance)}</b>
              {ledgerFor.balance > 0 ? " (udhaar)" : ledgerFor.balance < 0 ? " (advance)" : ""}
            </p>

            <form onSubmit={addPayment} className="mt-4 flex gap-2">
              <input required type="number" min="0.01" step="0.01" placeholder="Amount ₹" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="w-32 rounded-lg border border-neutral-300 px-3 py-2 text-sm" />
              <input placeholder="Note" value={payNote} onChange={(e) => setPayNote(e.target.value)} className="flex-1 rounded-lg border border-neutral-300 px-3 py-2 text-sm" />
              <button className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">Collect</button>
            </form>

            <div className="mt-4 space-y-1.5 text-sm">
              {ledger.length === 0 && <p className="py-4 text-center text-neutral-400">No transactions</p>}
              {ledger.map((l) => (
                <div key={l.id} className="flex items-center justify-between border-b pb-1.5 last:border-0">
                  <div>
                    <div>{l.note || l.type}</div>
                    <div className="text-xs text-neutral-400">
                      {new Date(l.created_at + "Z").toLocaleString()} {l.invoice_no ? `· ${l.invoice_no}` : ""} {l.cashier ? `· ${l.cashier}` : ""}
                    </div>
                  </div>
                  <span className={`font-semibold ${l.amount < 0 ? "text-red-500" : "text-emerald-600"}`}>
                    {l.amount < 0 ? "" : "+"}{inr(l.amount)}
                  </span>
                </div>
              ))}
            </div>
            <button onClick={() => setLedgerFor(null)} className="mt-5 w-full rounded-lg bg-neutral-100 py-2.5 font-semibold">Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
