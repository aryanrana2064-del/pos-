"use client";

import { useEffect, useState } from "react";

interface Settings {
  shop_name: string; shop_address: string; shop_phone: string; shop_gstin: string;
  receipt_footer: string; paper_width: string; invoice_prefix: string;
  currency: string; default_gst: string; low_stock_default: string; allow_negative_stock: string;
}

export default function SettingsClient() {
  const [form, setForm] = useState<Settings>({
    shop_name: "", shop_address: "", shop_phone: "", shop_gstin: "",
    receipt_footer: "", paper_width: "80", invoice_prefix: "INV",
    currency: "₹", default_gst: "18", low_stock_default: "5", allow_negative_stock: "0",
  });
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [restoreMsg, setRestoreMsg] = useState("");
  const [restoreBusy, setRestoreBusy] = useState(false);

  useEffect(() => {
    fetch("/api/settings").then((r) => r.json()).then(setForm).catch(() => {});
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg(""); setError("");
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (res.ok) setMsg("Saved!");
    else setError("Save failed");
  }

  async function restore(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!confirm(`Restore backup "${f.name}"?\n\nYour current data will be backed up automatically first. The app will need a restart after restore.`)) {
      e.target.value = "";
      return;
    }
    setRestoreBusy(true); setRestoreMsg("");
    const fd = new FormData();
    fd.append("file", f);
    const res = await fetch("/api/backup/restore", { method: "POST", body: fd });
    const d = await res.json().catch(() => ({}));
    setRestoreBusy(false);
    setRestoreMsg(res.ok ? d.message : d.error || "Restore failed");
    e.target.value = "";
  }

  const input = "w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-900";

  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-2xl font-bold">Settings</h1>
      <form onSubmit={save} className="space-y-4 rounded-xl bg-white p-6 shadow-sm">
        <h2 className="font-semibold">Shop Details (printed on receipts)</h2>
        <label className="block text-sm font-medium">Shop Name
          <input required className={input + " mt-1"} value={form.shop_name} onChange={(e) => setForm({ ...form, shop_name: e.target.value })} />
        </label>
        <label className="block text-sm font-medium">Address
          <input className={input + " mt-1"} value={form.shop_address} onChange={(e) => setForm({ ...form, shop_address: e.target.value })} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-medium">Phone
            <input className={input + " mt-1"} value={form.shop_phone} onChange={(e) => setForm({ ...form, shop_phone: e.target.value })} />
          </label>
          <label className="block text-sm font-medium">GSTIN
            <input className={input + " mt-1"} value={form.shop_gstin} onChange={(e) => setForm({ ...form, shop_gstin: e.target.value })} />
          </label>
        </div>
        <h2 className="font-semibold">Billing & Receipt</h2>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-medium">Invoice Prefix
            <input className={input + " mt-1"} value={form.invoice_prefix} onChange={(e) => setForm({ ...form, invoice_prefix: e.target.value })} />
          </label>
          <label className="block text-sm font-medium">Receipt Paper
            <select className={input + " mt-1"} value={form.paper_width} onChange={(e) => setForm({ ...form, paper_width: e.target.value })}>
              <option value="80">80mm thermal</option>
              <option value="58">58mm thermal</option>
              <option value="a4">A4 invoice</option>
            </select>
          </label>
          <label className="block text-sm font-medium">Currency Symbol
            <input className={input + " mt-1"} value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} />
          </label>
          <label className="block text-sm font-medium">Default GST %
            <select className={input + " mt-1"} value={form.default_gst} onChange={(e) => setForm({ ...form, default_gst: e.target.value })}>
              {[0, 5, 12, 18, 28].map((r) => <option key={r} value={r}>{r}%</option>)}
            </select>
          </label>
        </div>
        <label className="block text-sm font-medium">Receipt Footer
          <input className={input + " mt-1"} value={form.receipt_footer} onChange={(e) => setForm({ ...form, receipt_footer: e.target.value })} placeholder="Thank you! Visit again." />
        </label>
        <h2 className="font-semibold">Inventory</h2>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-medium">Default low-stock alert at
            <input type="number" min="0" className={input + " mt-1"} value={form.low_stock_default} onChange={(e) => setForm({ ...form, low_stock_default: e.target.value })} />
          </label>
          <label className="block text-sm font-medium">Allow negative stock
            <select className={input + " mt-1"} value={form.allow_negative_stock} onChange={(e) => setForm({ ...form, allow_negative_stock: e.target.value })}>
              <option value="0">No (block sale)</option>
              <option value="1">Yes (allow)</option>
            </select>
          </label>
        </div>
        {msg && <div className="rounded bg-emerald-50 px-3 py-2 text-sm text-emerald-600">{msg}</div>}
        {error && <div className="rounded bg-red-50 px-3 py-2 text-sm text-red-600">{error}</div>}
        <button type="submit" className="w-full rounded-lg bg-neutral-900 py-2.5 font-semibold text-white hover:bg-neutral-700">
          Save Settings
        </button>
      </form>

      <div className="rounded-xl bg-white p-6 shadow-sm">
        <h2 className="font-semibold">Backup & Restore</h2>
        <p className="mt-1 text-sm text-neutral-500">
          Automatic daily backups are saved in <code>data/backups/</code> (last 30 days kept).
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a
            href="/api/backup"
            className="inline-block rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-700"
          >
            Download Backup (.db)
          </a>
          <label className="inline-block cursor-pointer rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500">
            {restoreBusy ? "Restoring..." : "Restore Backup (.db)"}
            <input type="file" accept=".db" className="hidden" disabled={restoreBusy} onChange={restore} />
          </label>
        </div>
        {restoreMsg && <div className="mt-3 rounded bg-blue-50 px-3 py-2 text-sm text-blue-700">{restoreMsg}</div>}
      </div>
    </div>
  );
}
