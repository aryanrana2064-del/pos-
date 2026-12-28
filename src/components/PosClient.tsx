"use client";

import { useEffect, useMemo, useRef, useState } from "react";

interface Product {
  id: number;
  name: string;
  sku: string;
  barcode: string;
  price: number;
  wholesale_price: number;
  gst_rate: number;
  stock: number;
  category: string;
  unit: string;
  brand: string;
  image: string;
  alt_barcodes: string | null;
}
interface Customer { id: number; name: string; phone: string; balance: number; type: string }
interface CartLine { product: Product; qty: number; discount: number }
interface Sale {
  id: number;
  invoice_no: string;
  subtotal: number;
  discount: number;
  total: number;
  gst_total: number;
  payment_method: string;
  received_amount: number | null;
  change_amount: number;
  created_at: string;
}
interface SaleItem { name: string; qty: number; price: number; discount: number; total: number; gst_rate: number }
interface ReceiptPayment { method: string; amount: number }
interface Receipt {
  sale: Sale;
  items: SaleItem[];
  payments: ReceiptPayment[];
  customerName?: string;
}
interface HeldBill {
  id: number;
  label: string;
  payload: string;
  created_at: string;
  cashier?: string;
}
interface Settings { shop_name: string; shop_address: string; shop_phone: string; shop_gstin: string; receipt_footer: string; paper_width: string }

const inr = (n: number) => `₹${n.toFixed(2)}`;
const CAT_COLORS = ["#0f766e", "#7c3aed", "#b45309", "#be123c", "#1d4ed8", "#047857", "#a16207", "#4338ca"];
const PAY_METHODS = [
  { v: "cash", l: "Cash" },
  { v: "upi", l: "UPI" },
  { v: "card", l: "Card" },
  { v: "credit", l: "Credit / Udhaar" },
];

function catColor(cat: string) {
  let h = 0;
  for (let i = 0; i < cat.length; i++) h = (h * 31 + cat.charCodeAt(i)) >>> 0;
  return CAT_COLORS[h % CAT_COLORS.length];
}

export default function PosClient() {
  const [products, setProducts] = useState<Product[]>([]);
  const [cats, setCats] = useState<string[]>([]);
  const [catCounts, setCatCounts] = useState<Record<string, number>>({});
  const [cat, setCat] = useState("");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [settings, setSettings] = useState<Settings>({ shop_name: "MY STORE", shop_address: "", shop_phone: "", shop_gstin: "", receipt_footer: "", paper_width: "80" });
  const [q, setQ] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [payment, setPayment] = useState("cash");
  const [discount, setDiscount] = useState("");
  const [splitRows, setSplitRows] = useState<{ method: string; amount: string }[]>([
    { method: "cash", amount: "" },
    { method: "upi", amount: "" },
  ]);
  const [received, setReceived] = useState("");
  const [listView, setListView] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [held, setHeld] = useState<HeldBill[]>([]);
  const [showHeld, setShowHeld] = useState(false);
  const [showCustomerForm, setShowCustomerForm] = useState(false);
  const [newCust, setNewCust] = useState({ name: "", phone: "", type: "retail" });
  const [qtyEdit, setQtyEdit] = useState<number | null>(null);
  const [qtyInput, setQtyInput] = useState("");

  const searchRef = useRef<HTMLInputElement>(null);
  const discountRef = useRef<HTMLInputElement>(null);
  const chargeRef = useRef<HTMLButtonElement>(null);

  const wholesale = customers.find((c) => String(c.id) === customerId)?.type === "wholesale";
  const unitPrice = (p: Product) => (wholesale && p.wholesale_price > 0 ? p.wholesale_price : p.price);

  async function loadProducts(query = "", category = "") {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (category) params.set("category", category);
    const res = await fetch(`/api/products?${params}`);
    if (res.ok) setProducts(await res.json());
  }

  async function loadHeld() {
    const res = await fetch("/api/held");
    if (res.ok) setHeld(await res.json());
  }

  useEffect(() => {
    loadProducts();
    loadHeld();
    fetch("/api/customers").then((r) => r.json()).then(setCustomers).catch(() => {});
    fetch("/api/settings").then((r) => r.json()).then(setSettings).catch(() => {});
    fetch("/api/products")
      .then((r) => r.json())
      .then((all: Product[]) => {
        const set = new Set(all.map((p) => p.category).filter(Boolean));
        const counts: Record<string, number> = {};
        for (const p of all) if (p.category) counts[p.category] = (counts[p.category] ?? 0) + 1;
        setCatCounts(counts);
        setCats(Array.from(set).sort());
      })
      .catch(() => {});
  }, []);

  // Global keyboard shortcuts — barcode scanner keeps working via search input
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName;
      const typing = tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA";
      if (e.key === "F2") { e.preventDefault(); searchRef.current?.focus(); searchRef.current?.select(); }
      else if (e.key === "F4") { e.preventDefault(); holdBill(); }
      else if (e.key === "F5") { e.preventDefault(); setShowHeld((s) => !s); loadHeld(); }
      else if (e.key === "F6") { e.preventDefault(); chargeRef.current?.focus(); }
      else if (e.key === "F7") { e.preventDefault(); discountRef.current?.focus(); discountRef.current?.select(); }
      else if (e.key === "F9") { e.preventDefault(); setCart([]); }
      else if (e.key === "F8") {
        e.preventDefault();
        if (receipt) window.print();
      }
      else if (e.key === "Escape") {
        if (typing) (e.target as HTMLElement).blur();
        setShowHeld(false); setShowCustomerForm(false); setReceipt(null); setQtyEdit(null);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cart, customerId, payment, discount, held, receipt]);

  useEffect(() => {
    const t = setTimeout(() => loadProducts(q, cat), 200);
    return () => clearTimeout(t);
  }, [q, cat]);

  function addToCart(p: Product) {
    setError("");
    setCart((c) => {
      const found = c.find((l) => l.product.id === p.id);
      const price = unitPrice(p);
      void price;
      if (found) {
        if (found.qty + 1 > p.stock) { setError(`Only ${p.stock} in stock`); return c; }
        return c.map((l) => (l.product.id === p.id ? { ...l, qty: l.qty + 1 } : l));
      }
      if (p.stock < 1) { setError(`${p.name} is out of stock`); return c; }
      return [...c, { product: p, qty: 1, discount: 0 }];
    });
  }

  function onSearchKey(e: React.KeyboardEvent) {
    if (e.key !== "Enter") return;
    const term = q.trim().toLowerCase();
    if (!term) return;
    const allCodes = (p: Product) => [p.barcode, p.sku, ...(p.alt_barcodes ? p.alt_barcodes.split(",") : [])]
      .map((s) => s.trim().toLowerCase()).filter(Boolean);
    const exact = products.find((p) => allCodes(p).includes(term));
    if (exact) {
      addToCart(exact);
      setQ("");
    } else if (products.length === 1) {
      addToCart(products[0]);
      setQ("");
    }
  }

  function setQty(id: number, qty: number) {
    setCart((c) =>
      qty <= 0
        ? c.filter((l) => l.product.id !== id)
        : c.map((l) =>
            l.product.id === id
              ? { ...l, qty: Math.min(qty, l.product.stock) }
              : l
          )
    );
  }

  function commitQty(id: number) {
    const v = Number(qtyInput);
    if (Number.isFinite(v) && v > 0) setQty(id, v);
    setQtyEdit(null);
    setQtyInput("");
  }

  const { subtotal, itemDiscountTotal, discountAmt, gstTotal, total } = useMemo(() => {
    let sub = 0, gst = 0, itemDisc = 0;
    for (const l of cart) {
      const price = wholesale && l.product.wholesale_price > 0 ? l.product.wholesale_price : l.product.price;
      const gross = Math.round(l.qty * price * 100) / 100;
      const d = Math.min(Math.max(0, l.discount), gross);
      const t = Math.round((gross - d) * 100) / 100;
      sub += t;
      itemDisc += d;
      gst += t - t / (1 + l.product.gst_rate / 100);
    }
    sub = Math.round(sub * 100) / 100;
    const disc = Math.min(Math.max(0, Number(discount) || 0), sub);
    const tot = Math.round((sub - disc) * 100) / 100;
    const ratio = sub > 0 ? tot / sub : 1;
    return {
      subtotal: sub,
      itemDiscountTotal: Math.round(itemDisc * 100) / 100,
      discountAmt: Math.round(disc * 100) / 100,
      gstTotal: Math.round(gst * ratio * 100) / 100,
      total: tot,
    };
  }, [cart, discount, wholesale]);

  const splitTotal = useMemo(
    () => splitRows.reduce((s, r) => s + (Number(r.amount) || 0), 0),
    [splitRows]
  );
  const change = payment === "cash" && received !== "" ? Math.max(0, Number(received) - total) : 0;

  function buildPayments(): { method: string; amount: number }[] | null {
    if (payment === "split") {
      const rows = splitRows
        .map((r) => ({ method: r.method, amount: Math.round((Number(r.amount) || 0) * 100) / 100 }))
        .filter((r) => r.amount > 0);
      if (rows.length === 0) { setError("Enter split amounts"); return null; }
      const sum = Math.round(rows.reduce((s, r) => s + r.amount, 0) * 100) / 100;
      const hasCredit = rows.some((r) => r.method === "credit");
      if (!hasCredit && sum < total - 0.01) { setError(`Split total ${inr(sum)} < bill ${inr(total)}`); return null; }
      return rows;
    }
    return undefined as unknown as null; // single payment — server fills total
  }

  async function checkout() {
    if (cart.length === 0) return;
    setBusy(true);
    setError("");
    const payments = buildPayments();
    if (payments === null) { setBusy(false); return; }
    const res = await fetch("/api/sales", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: cart.map((l) => ({
          product_id: l.product.id,
          qty: l.qty,
          discount: l.discount || undefined,
        })),
        customer_id: customerId ? Number(customerId) : null,
        payment_method: payment === "split" ? "split" : payment,
        payments: payments ?? undefined,
        discount: discountAmt || undefined,
        received_amount: payment === "cash" && received !== "" ? Number(received) : undefined,
      }),
    });
    setBusy(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Checkout failed");
      return;
    }
    const sale = (await res.json()) as Sale;
    const payRes = await fetch(`/api/sales/${sale.id}`).then((r) => r.json()).catch(() => null);
    const cust = customers.find((c) => String(c.id) === customerId);
    setReceipt({
      sale,
      customerName: cust?.name,
      payments: payRes?.payments ?? [{ method: sale.payment_method, amount: sale.total }],
      items: cart.map((l) => {
        const price = wholesale && l.product.wholesale_price > 0 ? l.product.wholesale_price : l.product.price;
        const gross = Math.round(l.qty * price * 100) / 100;
        const d = Math.min(Math.max(0, l.discount), gross);
        return {
          name: l.product.name, qty: l.qty, price, discount: d,
          total: Math.round((gross - d) * 100) / 100, gst_rate: l.product.gst_rate,
        };
      }),
    });
    setCart([]);
    setCustomerId("");
    setDiscount("");
    setReceived("");
    setPayment("cash");
    setSplitRows([{ method: "cash", amount: "" }, { method: "upi", amount: "" }]);
    loadProducts(q, cat);
  }

  function newBill() {
    setReceipt(null);
    setError("");
    searchRef.current?.focus();
  }

  async function holdBill() {
    if (cart.length === 0) return;
    const label = `${cart.length} item(s) · ${inr(total)}`;
    await fetch("/api/held", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        label,
        payload: {
          items: cart.map((l) => ({ product_id: l.product.id, qty: l.qty, discount: l.discount || 0 })),
          customer_id: customerId ? Number(customerId) : null,
          payment_method: payment,
          discount: discountAmt,
        },
      }),
    });
    setCart([]);
    setCustomerId("");
    setDiscount("");
    loadHeld();
  }

  async function resumeBill(h: HeldBill) {
    try {
      const payload = JSON.parse(h.payload);
      const res = await fetch("/api/products");
      const all: Product[] = res.ok ? await res.json() : [];
      const map = new Map(all.map((p) => [p.id, p]));
      const lines: CartLine[] = [];
      for (const it of payload.items ?? []) {
        const p = map.get(it.product_id);
        if (!p) { setError(`Product #${it.product_id} no longer exists`); continue; }
        lines.push({ product: p, qty: Math.min(it.qty, p.stock), discount: it.discount ?? 0 });
      }
      setCart(lines);
      setCustomerId(payload.customer_id ? String(payload.customer_id) : "");
      setPayment(payload.payment_method ?? "cash");
      setDiscount(payload.discount ? String(payload.discount) : "");
      setShowHeld(false);
      setError("");
    } catch {
      setError("Could not load held bill");
    }
  }

  async function deleteHeld(id: number) {
    if (!confirm("Delete this held bill?")) return;
    await fetch(`/api/held/${id}`, { method: "DELETE" });
    loadHeld();
  }

  async function addCustomer(e: React.FormEvent) {
    e.preventDefault();
    if (!newCust.name.trim()) return;
    const res = await fetch("/api/customers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newCust),
    });
    if (res.ok) {
      const { id } = await res.json();
      const list = await fetch("/api/customers").then((r) => r.json());
      setCustomers(list);
      setCustomerId(String(id));
      setShowCustomerForm(false);
      setNewCust({ name: "", phone: "", type: "retail" });
    }
  }

  const input = "rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600";

  return (
    <div className="grid gap-4 lg:grid-cols-5">
      {/* Product panel */}
      <div className="lg:col-span-3">
        <div className="mb-2 flex gap-2">
          <input
            ref={searchRef}
            autoFocus
            placeholder="🔍 Search / scan barcode — Enter to add (F2)"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onSearchKey}
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-lg shadow-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
          />
          <button
            onClick={() => setListView((v) => !v)}
            title="Grid/List view"
            className="rounded-xl bg-white px-3 text-sm font-semibold text-slate-600 shadow-sm ring-1 ring-slate-200 hover:bg-slate-50"
          >
            {listView ? "▦" : "☰"}
          </button>
        </div>

        {cats.length > 0 && (
          <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1">
            <button
              onClick={() => setCat("")}
              className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold transition ${
                cat === "" ? "bg-slate-900 text-white" : "bg-white text-slate-600 hover:bg-slate-200"
              }`}
            >
              All ({products.length})
            </button>
            {cats.map((c) => (
              <button
                key={c}
                onClick={() => setCat(cat === c ? "" : c)}
                className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold transition ${
                  cat === c ? "text-white" : "bg-white text-slate-600 hover:bg-slate-200"
                }`}
                style={cat === c ? { backgroundColor: catColor(c) } : undefined}
              >
                {c} ({catCounts[c] ?? 0})
              </button>
            ))}
          </div>
        )}

        {listView ? (
          <div className="max-h-[62vh] overflow-y-auto rounded-xl bg-white shadow-sm">
            <table className="w-full text-sm">
              <tbody>
                {products.map((p) => {
                  const out = p.stock < 1;
                  const price = unitPrice(p);
                  return (
                    <tr key={p.id} onClick={() => addToCart(p)} className={`cursor-pointer border-b last:border-0 hover:bg-teal-50 ${out ? "opacity-40" : ""}`}>
                      <td className="px-3 py-2">
                        {p.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.image} alt="" className="h-9 w-9 rounded object-cover" />
                        ) : (
                          <div className="flex h-9 w-9 items-center justify-center rounded bg-slate-100 text-xs text-slate-400">{p.name.slice(0, 2)}</div>
                        )}
                      </td>
                      <td className="px-2 py-2 font-medium">{p.name}</td>
                      <td className="px-2 py-2 text-neutral-500">{p.category || "—"}</td>
                      <td className="px-2 py-2 text-right text-neutral-500">{p.stock}{p.unit !== "pcs" ? ` ${p.unit}` : ""}</td>
                      <td className="px-3 py-2 text-right font-bold">{inr(price)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {products.length === 0 && <div className="py-16 text-center text-slate-400">No products found</div>}
          </div>
        ) : (
          <div className="grid max-h-[62vh] grid-cols-2 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-3 xl:grid-cols-4">
            {products.map((p) => {
              const color = catColor(p.category || "misc");
              const out = p.stock < 1;
              const low = !out && p.stock <= 5;
              const price = unitPrice(p);
              return (
                <button
                  key={p.id}
                  onClick={() => addToCart(p)}
                  disabled={out}
                  className={`group relative overflow-hidden rounded-xl bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg disabled:opacity-40 disabled:hover:translate-y-0 ${
                    low ? "ring-2 ring-amber-400" : ""
                  }`}
                >
                  <div className="h-1.5 w-full" style={{ backgroundColor: color }} />
                  {p.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.image} alt="" className="h-20 w-full object-cover" />
                  )}
                  <div className="p-3">
                    <div className="truncate text-sm font-semibold leading-tight">{p.name}</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">{p.category || "—"}{p.brand ? ` · ${p.brand}` : ""}</div>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-base font-bold text-slate-900">
                        {inr(price)}
                        {wholesale && p.wholesale_price > 0 && <span className="ml-1 text-[10px] font-semibold text-violet-600">WS</span>}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          out ? "bg-red-100 text-red-600" : low ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {out ? "OUT" : `${p.stock} ${p.unit !== "pcs" ? p.unit : "left"}`}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
            {products.length === 0 && (
              <div className="col-span-full py-16 text-center text-slate-400">No products found</div>
            )}
          </div>
        )}
      </div>

      {/* Cart panel */}
      <div className="flex flex-col overflow-hidden rounded-xl bg-white shadow-md ring-1 ring-slate-200 lg:col-span-2">
        <div className="flex items-center justify-between bg-slate-900 px-4 py-3 text-white">
          <h2 className="font-semibold">Current Bill</h2>
          <div className="flex items-center gap-1.5">
            <button
              onClick={holdBill}
              disabled={cart.length === 0}
              className="rounded-md bg-amber-400/20 px-2.5 py-1 text-xs font-semibold text-amber-300 hover:bg-amber-400/30 disabled:opacity-40"
              title="Hold bill (F4)"
            >
              Hold
            </button>
            <button
              onClick={() => { loadHeld(); setShowHeld(!showHeld); }}
              className="rounded-md bg-white/10 px-2.5 py-1 text-xs font-semibold hover:bg-white/20"
              title="Held bills (F5)"
            >
              Held ({held.length})
            </button>
            {cart.length > 0 && (
              <button onClick={() => setCart([])} className="rounded-md px-2 py-1 text-xs text-red-300 hover:bg-red-500/20" title="Clear (F9)">
                Clear
              </button>
            )}
          </div>
        </div>

        {showHeld && (
          <div className="max-h-44 overflow-y-auto border-b border-amber-200 bg-amber-50 px-3 py-2">
            {held.length === 0 && <div className="py-3 text-center text-xs text-slate-400">No held bills</div>}
            {held.map((h) => (
              <div key={h.id} className="flex items-center gap-2 py-1.5 text-sm">
                <button onClick={() => resumeBill(h)} className="flex-1 text-left hover:underline">
                  {h.label || `Bill #${h.id}`}
                  <span className="ml-2 text-xs text-slate-400">{h.cashier}</span>
                </button>
                <button onClick={() => deleteHeld(h.id)} className="text-xs text-red-500">✕</button>
              </div>
            ))}
          </div>
        )}

        <div className="max-h-[30vh] flex-1 overflow-y-auto px-2 py-2">
          {cart.length === 0 && (
            <div className="flex h-full flex-col items-center justify-center py-8 text-slate-400">
              <div className="text-3xl">🛒</div>
              <div className="mt-2 text-sm">Cart is empty</div>
              <div className="text-xs">Tap products or scan barcode</div>
            </div>
          )}
          {cart.map((l) => {
            const price = wholesale && l.product.wholesale_price > 0 ? l.product.wholesale_price : l.product.price;
            const gross = Math.round(l.qty * price * 100) / 100;
            const lineTotal = Math.round((gross - Math.min(l.discount, gross)) * 100) / 100;
            return (
              <div key={l.product.id} className="rounded-lg px-2 py-1.5 hover:bg-slate-50">
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{l.product.name}</div>
                    <div className="text-xs text-slate-400">
                      {inr(price)} each{l.discount > 0 ? ` · disc ${inr(l.discount)}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => setQty(l.product.id, l.qty - 1)} className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100 text-sm hover:bg-slate-200">−</button>
                    {qtyEdit === l.product.id ? (
                      <input
                        autoFocus
                        type="number" min="0.001" step="any"
                        className="w-14 rounded border border-teal-500 px-1 text-center text-sm font-bold outline-none"
                        value={qtyInput}
                        onChange={(e) => setQtyInput(e.target.value)}
                        onBlur={() => commitQty(l.product.id)}
                        onKeyDown={(e) => { if (e.key === "Enter") commitQty(l.product.id); }}
                      />
                    ) : (
                      <button
                        onClick={() => { setQtyEdit(l.product.id); setQtyInput(String(l.qty)); }}
                        className="w-10 text-center text-sm font-bold hover:text-teal-600"
                        title="Click to edit qty"
                      >
                        {l.qty}
                      </button>
                    )}
                    <button onClick={() => setQty(l.product.id, l.qty + 1)} className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100 text-sm hover:bg-slate-200">+</button>
                  </div>
                  <div className="w-20 text-right text-sm font-semibold">{inr(lineTotal)}</div>
                </div>
                <div className="mt-0.5 flex items-center justify-end gap-1 text-[11px] text-slate-400">
                  <span>Item disc ₹</span>
                  <input
                    type="number" min="0" max={gross} step="0.01" placeholder="0"
                    value={l.discount || ""}
                    onChange={(e) => setCart((c) => c.map((x) => x.product.id === l.product.id ? { ...x, discount: Math.max(0, Number(e.target.value) || 0) } : x))}
                    className="w-16 rounded border border-slate-200 px-1 py-0.5 text-right"
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="space-y-2 border-t border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex justify-between text-sm text-slate-500">
            <span>Items total (incl. GST){itemDiscountTotal > 0 ? ` (−${inr(itemDiscountTotal)} item disc)` : ""}</span>
            <span className="font-medium text-slate-700">{inr(subtotal)}</span>
          </div>
          <div className="flex items-center justify-between text-sm text-slate-500">
            <span>Bill discount (F7)</span>
            <input
              ref={discountRef}
              type="number"
              min="0"
              max={subtotal}
              step="0.01"
              placeholder="0.00"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
              className="w-24 rounded-md border border-slate-300 bg-white px-2 py-1 text-right text-sm"
            />
          </div>
          <div className="flex justify-between text-sm text-slate-500">
            <span>GST included</span><span>{inr(gstTotal)}</span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-slate-900 px-3 py-2.5 text-white">
            <span className="font-semibold">TOTAL</span>
            <span className="text-2xl font-black">{inr(total)}</span>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <div className="flex gap-1">
              <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className={input + " flex-1"}>
                <option value="">Walk-in</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}{c.type === "wholesale" ? " [WS]" : ""}{c.balance > 0 ? ` (₹${c.balance.toFixed(0)} due)` : ""}
                  </option>
                ))}
              </select>
              <button
                onClick={() => setShowCustomerForm(true)}
                title="Add customer"
                className="rounded-lg bg-slate-200 px-2.5 text-sm font-bold hover:bg-slate-300"
              >
                +
              </button>
            </div>
            <select value={payment} onChange={(e) => setPayment(e.target.value)} className={input}>
              {PAY_METHODS.map((m) => <option key={m.v} value={m.v}>{m.l}</option>)}
              <option value="split">Split Payment</option>
            </select>
          </div>
          {wholesale && <div className="rounded bg-violet-50 px-2 py-1 text-xs font-semibold text-violet-700">Wholesale prices applied</div>}

          {payment === "split" && (
            <div className="space-y-1.5 rounded-lg bg-blue-50 p-2.5">
              {splitRows.map((r, i) => (
                <div key={i} className="flex items-center gap-2">
                  <select
                    value={r.method}
                    onChange={(e) => setSplitRows((rows) => rows.map((x, j) => j === i ? { ...x, method: e.target.value } : x))}
                    className={input + " flex-1"}
                  >
                    {PAY_METHODS.map((m) => <option key={m.v} value={m.v}>{m.l}</option>)}
                  </select>
                  <input
                    type="number" min="0" step="0.01" placeholder="₹"
                    value={r.amount}
                    onChange={(e) => setSplitRows((rows) => rows.map((x, j) => j === i ? { ...x, amount: e.target.value } : x))}
                    className={input + " w-28 text-right"}
                  />
                  {splitRows.length > 1 && (
                    <button onClick={() => setSplitRows((rows) => rows.filter((_, j) => j !== i))} className="text-red-500">✕</button>
                  )}
                </div>
              ))}
              <div className="flex items-center justify-between text-xs">
                <button onClick={() => setSplitRows((rows) => [...rows, { method: "cash", amount: "" }])} className="text-blue-600 hover:underline">
                  + Add payment
                </button>
                <span className={splitTotal >= total ? "font-semibold text-emerald-600" : "font-semibold text-red-600"}>
                  {inr(splitTotal)} / {inr(total)}
                </span>
              </div>
            </div>
          )}

          {payment === "cash" && (
            <div className="flex items-center justify-between text-sm text-slate-500">
              <span>Cash received (F6 area)</span>
              <input
                type="number" min="0" step="0.01" placeholder="0.00"
                value={received}
                onChange={(e) => setReceived(e.target.value)}
                className="w-28 rounded-md border border-slate-300 bg-white px-2 py-1 text-right text-sm"
              />
            </div>
          )}
          {payment === "cash" && received !== "" && (
            <div className={`flex justify-between rounded-lg px-3 py-2 text-sm font-bold ${change >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"}`}>
              <span>Change to return</span><span>{inr(change)}</span>
            </div>
          )}
          {(payment === "credit" || (payment === "split" && splitRows.some((r) => r.method === "credit"))) && customerId === "" && (
            <div className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">Credit needs a customer selected</div>
          )}

          {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-600 ring-1 ring-red-200">{error}</div>}
          <button
            ref={chargeRef}
            onClick={checkout}
            disabled={busy || cart.length === 0}
            className="w-full rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 py-3.5 text-lg font-black tracking-wide text-white shadow-lg shadow-teal-600/25 transition hover:from-teal-500 hover:to-emerald-500 disabled:opacity-40"
          >
            {busy ? "Processing..." : `CHARGE ${inr(total)}`}
          </button>
          <div className="text-center text-[10px] text-slate-400">
            F2 search · F4 hold · F5 held · F6 charge · F7 discount · F9 clear · Esc close
          </div>
        </div>
      </div>

      {/* New customer modal */}
      {showCustomerForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setShowCustomerForm(false)}>
          <form onSubmit={addCustomer} onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-bold">New Customer</h2>
            <label className="mt-4 block text-sm font-medium">Name</label>
            <input required autoFocus className={input + " mt-1 w-full"} value={newCust.name} onChange={(e) => setNewCust({ ...newCust, name: e.target.value })} />
            <label className="mt-3 block text-sm font-medium">Phone</label>
            <input className={input + " mt-1 w-full"} value={newCust.phone} onChange={(e) => setNewCust({ ...newCust, phone: e.target.value })} />
            <label className="mt-3 block text-sm font-medium">Type</label>
            <select className={input + " mt-1 w-full"} value={newCust.type} onChange={(e) => setNewCust({ ...newCust, type: e.target.value })}>
              <option value="retail">Retail</option>
              <option value="wholesale">Wholesale</option>
            </select>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setShowCustomerForm(false)} className="flex-1 rounded-lg bg-slate-100 py-2.5 font-semibold">Cancel</button>
              <button type="submit" className="flex-1 rounded-lg bg-slate-900 py-2.5 font-semibold text-white">Save</button>
            </div>
          </form>
        </div>
      )}

      {/* Receipt modal */}
      {receipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={newBill}>
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-center">
              <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-2xl">✓</div>
              <h3 className="text-xl font-bold">Payment Successful</h3>
              <p className="text-sm text-slate-500">{receipt.sale.invoice_no}</p>
            </div>
            <div className="mt-4 max-h-56 space-y-1 overflow-y-auto text-sm">
              {receipt.items.map((i, idx) => (
                <div key={idx}>
                  <div className="flex justify-between">
                    <span>{i.qty} × {i.name}</span>
                    <span>{inr(i.total)}</span>
                  </div>
                  {i.discount > 0 && <div className="text-right text-[11px] text-slate-400">item disc −{inr(i.discount)}</div>}
                </div>
              ))}
            </div>
            <div className="mt-3 space-y-1 border-t pt-2 text-sm">
              {receipt.sale.discount > 0 && (
                <div className="flex justify-between"><span>Bill discount</span><span>-{inr(receipt.sale.discount)}</span></div>
              )}
              <div className="flex justify-between"><span>GST included</span><span>{inr(receipt.sale.gst_total)}</span></div>
              <div className="flex justify-between text-lg font-bold"><span>Total</span><span>{inr(receipt.sale.total)}</span></div>
              {receipt.payments.map((p, i) => (
                <div key={i} className="flex justify-between capitalize"><span>{p.method}{receipt.payments.length > 1 ? ` (${i + 1})` : ""}</span><span>{inr(p.amount)}</span></div>
              ))}
              {receipt.sale.received_amount != null && (
                <>
                  <div className="flex justify-between"><span>Received</span><span>{inr(receipt.sale.received_amount)}</span></div>
                  <div className="flex justify-between font-semibold text-emerald-600"><span>Change</span><span>{inr(receipt.sale.change_amount)}</span></div>
                </>
              )}
            </div>
            <div className="mt-5 flex gap-2">
              <button onClick={() => window.print()} className="flex-1 rounded-lg bg-slate-900 py-2.5 font-semibold text-white">
                Print Receipt (F8)
              </button>
              <button onClick={newBill} className="flex-1 rounded-lg bg-teal-600 py-2.5 font-semibold text-white">
                New Bill
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable receipt */}
      {receipt && (
        <div id="receipt-print" className="hidden print:block">
          <div style={{ fontFamily: "monospace", maxWidth: settings.paper_width === "a4" ? 700 : 300, margin: "0 auto", fontSize: settings.paper_width === "a4" ? 14 : 13 }}>
            <div style={{ textAlign: "center" }}>
              <h2 style={{ margin: 0, fontSize: settings.paper_width === "a4" ? 24 : 18 }}>{settings.shop_name}</h2>
              {settings.shop_address && <p style={{ margin: "2px 0" }}>{settings.shop_address}</p>}
              {settings.shop_phone && <p style={{ margin: "2px 0" }}>Ph: {settings.shop_phone}</p>}
              {settings.shop_gstin && <p style={{ margin: "2px 0" }}>GSTIN: {settings.shop_gstin}</p>}
              <p style={{ margin: "4px 0" }}>GST Invoice</p>
              <p style={{ margin: "2px 0" }}>{receipt.sale.invoice_no}</p>
              <p style={{ margin: "2px 0" }}>{new Date(receipt.sale.created_at + "Z").toLocaleString()}</p>
              {receipt.customerName && <p style={{ margin: "2px 0" }}>Customer: {receipt.customerName}</p>}
            </div>
            <hr />
            {receipt.items.map((i, idx) => (
              <div key={idx}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>{i.qty} x {i.name}</span>
                  <span>{inr(i.total)}</span>
                </div>
                {i.discount > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#666" }}>
                    <span>item discount</span><span>-{inr(i.discount)}</span>
                  </div>
                )}
              </div>
            ))}
            <hr />
            {receipt.sale.discount > 0 && (
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Bill discount</span><span>-{inr(receipt.sale.discount)}</span>
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>GST included</span><span>{inr(receipt.sale.gst_total)}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: "bold", fontSize: 16 }}>
              <span>TOTAL</span><span>{inr(receipt.sale.total)}</span>
            </div>
            {receipt.payments.map((p, i) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", textTransform: "capitalize" }}>
                <span>{p.method}</span><span>{inr(p.amount)}</span>
              </div>
            ))}
            {receipt.sale.received_amount != null && (
              <>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Received</span><span>{inr(receipt.sale.received_amount)}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontWeight: "bold" }}>
                  <span>Change</span><span>{inr(receipt.sale.change_amount)}</span>
                </div>
              </>
            )}
            {settings.receipt_footer && <div style={{ textAlign: "center", marginTop: 8 }}>{settings.receipt_footer}</div>}
            {!settings.receipt_footer && <div style={{ textAlign: "center", marginTop: 8 }}>Thank you! Visit again.</div>}
          </div>
        </div>
      )}
    </div>
  );
}
