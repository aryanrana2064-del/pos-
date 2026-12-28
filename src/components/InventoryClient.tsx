"use client";

import { useEffect, useState } from "react";

interface Product {
  id: number; name: string; sku: string; barcode: string; category: string;
  price: number; wholesale_price: number; cost_price: number; gst_rate: number;
  stock: number; low_stock: number; unit: string; brand: string; image: string;
  alt_barcodes?: string | null;
}

const empty = {
  name: "", sku: "", barcode: "", category: "", price: "", wholesale_price: "", cost_price: "",
  gst_rate: "18", stock: "0", low_stock: "5", unit: "pcs", brand: "", image: "", barcodes: "",
};
const inr = (n: number) => `₹${n.toFixed(2)}`;

export default function InventoryClient({ isAdmin }: { isAdmin: boolean }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Product | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(empty);
  const [error, setError] = useState("");
  const [adjusting, setAdjusting] = useState<Product | null>(null);
  const [adjDelta, setAdjDelta] = useState("");
  const [adjNote, setAdjNote] = useState("");
  const [imgBusy, setImgBusy] = useState(false);

  async function load(query = "") {
    const res = await fetch(`/api/products?q=${encodeURIComponent(query)}`);
    if (res.ok) setProducts(await res.json());
  }

  useEffect(() => { load(); }, []);
  useEffect(() => {
    const t = setTimeout(() => load(q), 200);
    return () => clearTimeout(t);
  }, [q]);

  function openNew() { setEditing(null); setForm(empty); setError(""); setShowForm(true); }
  function openEdit(p: Product) {
    setEditing(p);
    setForm({
      name: p.name, sku: p.sku, barcode: p.barcode, category: p.category,
      price: String(p.price), wholesale_price: String(p.wholesale_price || ""), cost_price: String(p.cost_price),
      gst_rate: String(p.gst_rate), stock: String(p.stock), low_stock: String(p.low_stock),
      unit: p.unit || "pcs", brand: p.brand || "", image: p.image || "",
      barcodes: p.alt_barcodes || "",
    });
    setError(""); setShowForm(true);
  }

  async function uploadImage(pid: number, file: File) {
    setImgBusy(true);
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`/api/products/${pid}/image`, { method: "POST", body: fd });
    setImgBusy(false);
    if (res.ok) {
      const d = await res.json();
      setForm((f) => ({ ...f, image: d.image }));
      load(q);
    } else {
      const d = await res.json().catch(() => ({}));
      alert(d.error || "Upload failed");
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      name: form.name, sku: form.sku, barcode: form.barcode, category: form.category,
      price: Number(form.price), wholesale_price: Number(form.wholesale_price || 0),
      cost_price: Number(form.cost_price || 0), gst_rate: Number(form.gst_rate),
      stock: Number(form.stock), low_stock: Number(form.low_stock),
      unit: form.unit || "pcs", brand: form.brand, image: form.image,
      barcodes: form.barcodes.split(",").map((s) => s.trim()).filter(Boolean),
    };
    const res = await fetch(editing ? `/api/products/${editing.id}` : "/api/products", {
      method: editing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error || "Save failed");
      return;
    }
    setShowForm(false);
    load(q);
  }

  async function remove(p: Product) {
    if (!confirm(`Delete "${p.name}"?`)) return;
    await fetch(`/api/products/${p.id}`, { method: "DELETE" });
    load(q);
  }

  async function submitAdjust(e: React.FormEvent) {
    e.preventDefault();
    if (!adjusting) return;
    const res = await fetch(`/api/products/${adjusting.id}/adjust`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ delta: Number(adjDelta), note: adjNote }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      alert(d.error || "Adjust failed");
      return;
    }
    setAdjusting(null);
    setAdjDelta("");
    setAdjNote("");
    load(q);
  }

  const input = "w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-900";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Inventory</h1>
        <input
          placeholder="Search products..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="flex-1 rounded-lg border border-neutral-300 bg-white px-4 py-2 min-w-48"
        />
        <div className="flex gap-2">
          <a href="/api/products/io" className="rounded-lg bg-slate-200 px-3 py-2 text-sm font-semibold hover:bg-slate-300">Export CSV</a>
          <label className="cursor-pointer rounded-lg bg-slate-200 px-3 py-2 text-sm font-semibold hover:bg-slate-300">
            Import CSV
            <input type="file" accept=".csv" className="hidden" onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const text = await f.text();
              const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter(Boolean);
              const parse = (line: string) => {
                const out: string[] = []; let cur = "", q = false;
                for (let i = 0; i < line.length; i++) {
                  const ch = line[i];
                  if (ch === '"') { if (q && line[i+1] === '"') { cur += '"'; i++; } else q = !q; }
                  else if (ch === "," && !q) { out.push(cur); cur = ""; }
                  else cur += ch;
                }
                out.push(cur); return out;
              };
              const rows = lines.slice(1).map(parse).filter((r) => r[0]);
              const products = rows.map((r) => ({
                name: r[0], sku: r[1], barcode: r[2], category: r[3],
                price: Number(r[4]), wholesale_price: Number(r[9] || 0), cost_price: Number(r[5]), gst_rate: Number(r[6]),
                stock: Number(r[7]), low_stock: Number(r[8]), unit: r[10] || "pcs", brand: r[11] || "",
              }));
              const res = await fetch("/api/products/io", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ products }),
              });
              const d = await res.json().catch(() => ({}));
              alert(res.ok ? `Imported ${d.imported} products${d.errors?.length ? ` (${d.errors.length} errors)` : ""}` : d.error || "Import failed");
              e.target.value = "";
              load(q);
            }} />
          </label>
        </div>
        {isAdmin && (
          <button onClick={openNew} className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-700">
            + Add Product
          </button>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-neutral-500">
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">SKU</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3 text-right">Price</th>
              <th className="px-4 py-3 text-right">Wholesale</th>
              <th className="px-4 py-3 text-right">Cost</th>
              <th className="px-4 py-3 text-right">GST%</th>
              <th className="px-4 py-3 text-right">Stock</th>
              {isAdmin && <th className="px-4 py-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id} className="border-b last:border-0 hover:bg-neutral-50">
                <td className="px-4 py-2.5 font-medium">
                  <div className="flex items-center gap-2">
                    {p.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.image} alt="" className="h-8 w-8 rounded object-cover" />
                    ) : null}
                    <a href={`/product/${p.id}`} className="hover:underline">{p.name}</a>
                  </div>
                </td>
                <td className="px-4 py-2.5 text-neutral-500">{p.sku || "—"}</td>
                <td className="px-4 py-2.5 text-neutral-500">{p.category || "—"}</td>
                <td className="px-4 py-2.5 text-right">{inr(p.price)}</td>
                <td className="px-4 py-2.5 text-right text-neutral-500">{p.wholesale_price > 0 ? inr(p.wholesale_price) : "—"}</td>
                <td className="px-4 py-2.5 text-right text-neutral-500">{inr(p.cost_price)}</td>
                <td className="px-4 py-2.5 text-right">{p.gst_rate}%</td>
                <td className={`px-4 py-2.5 text-right font-semibold ${p.stock <= p.low_stock ? "text-red-500" : ""}`}>
                  {p.stock}{p.unit !== "pcs" ? ` ${p.unit}` : ""}
                </td>
                {isAdmin && (
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    <button onClick={() => setAdjusting(p)} className="mr-2 text-emerald-600 hover:underline">Stock</button>
                    <button onClick={() => openEdit(p)} className="mr-2 text-blue-600 hover:underline">Edit</button>
                    <button onClick={() => remove(p)} className="text-red-500 hover:underline">Delete</button>
                  </td>
                )}
              </tr>
            ))}
            {products.length === 0 && (
              <tr><td colSpan={9} className="px-4 py-8 text-center text-neutral-400">No products</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setShowForm(false)}>
          <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-bold">{editing ? "Edit Product" : "Add Product"}</h2>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <label className="col-span-2 text-sm font-medium">Name
                <input required className={input + " mt-1"} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </label>
              <label className="text-sm font-medium">SKU <span className="text-neutral-400">(auto if empty)</span>
                <input className={input + " mt-1"} value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
              </label>
              <label className="text-sm font-medium">Primary Barcode
                <input className={input + " mt-1"} value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} />
              </label>
              <label className="col-span-2 text-sm font-medium">Extra Barcodes <span className="text-neutral-400">(comma separated)</span>
                <input className={input + " mt-1"} value={form.barcodes} onChange={(e) => setForm({ ...form, barcodes: e.target.value })} placeholder="8901234, 8905678" />
              </label>
              <label className="text-sm font-medium">Category
                <input className={input + " mt-1"} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
              </label>
              <label className="text-sm font-medium">Brand
                <input className={input + " mt-1"} value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} />
              </label>
              <label className="text-sm font-medium">Unit
                <select className={input + " mt-1"} value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
                  {["pcs", "kg", "gm", "ltr", "ml", "box", "dozen", "m", "packet"].map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium">Price (₹ retail, incl. GST)
                <input required type="number" step="0.01" min="0" className={input + " mt-1"} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
              </label>
              <label className="text-sm font-medium">Wholesale Price (₹)
                <input type="number" step="0.01" min="0" className={input + " mt-1"} value={form.wholesale_price} onChange={(e) => setForm({ ...form, wholesale_price: e.target.value })} />
              </label>
              <label className="text-sm font-medium">Cost price (₹)
                <input type="number" step="0.01" min="0" className={input + " mt-1"} value={form.cost_price} onChange={(e) => setForm({ ...form, cost_price: e.target.value })} />
              </label>
              <label className="text-sm font-medium">GST %
                <select className={input + " mt-1"} value={form.gst_rate} onChange={(e) => setForm({ ...form, gst_rate: e.target.value })}>
                  {[0, 5, 12, 18, 28].map((r) => <option key={r} value={r}>{r}%</option>)}
                </select>
              </label>
              <label className="text-sm font-medium">Stock qty
                <input required type="number" step="any" min="0" className={input + " mt-1"} value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} />
              </label>
              <label className="text-sm font-medium">Low stock alert at
                <input type="number" min="0" className={input + " mt-1"} value={form.low_stock} onChange={(e) => setForm({ ...form, low_stock: e.target.value })} />
              </label>
            </div>
            <div className="mt-3">
              <span className="text-sm font-medium">Product Image</span>
              <div className="mt-1 flex items-center gap-3">
                {form.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={form.image} alt="" className="h-16 w-16 rounded-lg object-cover ring-1 ring-neutral-200" />
                )}
                {editing ? (
                  <label className="cursor-pointer rounded-lg bg-slate-200 px-3 py-2 text-sm font-semibold hover:bg-slate-300">
                    {imgBusy ? "Uploading..." : "Upload Image"}
                    <input type="file" accept="image/*" className="hidden" disabled={imgBusy}
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadImage(editing.id, f); e.target.value = ""; }} />
                  </label>
                ) : (
                  <span className="text-xs text-neutral-400">Save product first, then upload image</span>
                )}
              </div>
            </div>
            {error && <div className="mt-3 rounded bg-red-50 px-3 py-2 text-sm text-red-600">{error}</div>}
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setShowForm(false)} className="flex-1 rounded-lg bg-neutral-100 py-2.5 font-semibold">Cancel</button>
              <button type="submit" className="flex-1 rounded-lg bg-neutral-900 py-2.5 font-semibold text-white">Save</button>
            </div>
          </form>
        </div>
      )}

      {adjusting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setAdjusting(null)}>
          <form onSubmit={submitAdjust} onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-bold">Adjust Stock</h2>
            <p className="mt-1 text-sm text-neutral-500">
              {adjusting.name} — current stock: <b>{adjusting.stock}</b>
            </p>
            <label className="mt-4 block text-sm font-medium">Quantity (+ add / − remove)</label>
            <input
              required autoFocus type="number" step="any" className={input + " mt-1"}
              value={adjDelta} onChange={(e) => setAdjDelta(e.target.value)}
              placeholder="e.g. 10 or -3"
            />
            <label className="mt-3 block text-sm font-medium">Note (optional)</label>
            <input className={input + " mt-1"} value={adjNote} onChange={(e) => setAdjNote(e.target.value)} placeholder="Purchase, damage, count correction..." />
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setAdjusting(null)} className="flex-1 rounded-lg bg-neutral-100 py-2.5 font-semibold">Cancel</button>
              <button type="submit" className="flex-1 rounded-lg bg-emerald-600 py-2.5 font-semibold text-white">Apply</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
