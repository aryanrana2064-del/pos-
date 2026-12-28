"use client";

import { useEffect, useState } from "react";

interface Supplier { id: number; name: string; phone: string; address: string; gstin: string; purchased: number; paid: number; outstanding: number }

const inr = (n: number) => `₹${Number(n).toFixed(2)}`;

export default function SuppliersClient() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", address: "", gstin: "" });
  const [error, setError] = useState("");

  async function load(query = "") {
    const res = await fetch(`/api/suppliers?q=${encodeURIComponent(query)}`);
    if (res.ok) setSuppliers(await res.json());
  }

  useEffect(() => { load(); }, []);
  useEffect(() => {
    const t = setTimeout(() => load(q), 200);
    return () => clearTimeout(t);
  }, [q]);

  function openNew() { setEditing(null); setForm({ name: "", phone: "", address: "", gstin: "" }); setError(""); setShowForm(true); }
  function openEdit(s: Supplier) { setEditing(s); setForm({ name: s.name, phone: s.phone, address: s.address, gstin: s.gstin }); setError(""); setShowForm(true); }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(editing ? `/api/suppliers/${editing.id}` : "/api/suppliers", {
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

  async function remove(s: Supplier) {
    if (!confirm(`Delete supplier "${s.name}"?`)) return;
    await fetch(`/api/suppliers/${s.id}`, { method: "DELETE" });
    load(q);
  }

  const input = "w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-900";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Suppliers</h1>
        <input
          placeholder="Search suppliers..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="flex-1 rounded-lg border border-neutral-300 bg-white px-4 py-2 min-w-48"
        />
        <button onClick={openNew} className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-700">
          + Add Supplier
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-neutral-500">
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3">GSTIN</th>
              <th className="px-4 py-3 text-right">Total Purchased</th>
              <th className="px-4 py-3 text-right">Paid</th>
              <th className="px-4 py-3 text-right">Outstanding</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {suppliers.map((s) => (
              <tr key={s.id} className="border-b last:border-0 hover:bg-neutral-50">
                <td className="px-4 py-2.5 font-medium">{s.name}</td>
                <td className="px-4 py-2.5 text-neutral-500">{s.phone || "—"}</td>
                <td className="px-4 py-2.5 text-neutral-500">{s.gstin || "—"}</td>
                <td className="px-4 py-2.5 text-right font-semibold">{inr(s.purchased)}</td>
                <td className="px-4 py-2.5 text-right text-neutral-500">{inr(s.paid)}</td>
                <td className={`px-4 py-2.5 text-right font-semibold ${s.outstanding > 0.01 ? "text-red-500" : "text-emerald-600"}`}>{inr(s.outstanding)}</td>
                <td className="px-4 py-2.5 text-right">
                  <button onClick={() => openEdit(s)} className="mr-3 text-blue-600 hover:underline">Edit</button>
                  <button onClick={() => remove(s)} className="text-red-500 hover:underline">Delete</button>
                </td>
              </tr>
            ))}
            {suppliers.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-neutral-400">No suppliers</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setShowForm(false)}>
          <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-bold">{editing ? "Edit Supplier" : "Add Supplier"}</h2>
            <label className="mt-4 block text-sm font-medium">Name</label>
            <input required autoFocus className={input + " mt-1"} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="block text-sm font-medium">Phone
                <input className={input + " mt-1"} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </label>
              <label className="block text-sm font-medium">GSTIN
                <input className={input + " mt-1"} value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} />
              </label>
            </div>
            <label className="mt-3 block text-sm font-medium">Address
              <input className={input + " mt-1"} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </label>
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
