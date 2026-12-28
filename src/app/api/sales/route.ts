import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db, getSettings } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

const saleSchema = z.object({
  items: z.array(z.object({
    product_id: z.number().int().positive(),
    qty: z.number().positive().max(100000),
    discount: z.number().min(0).optional(),
  })).min(1).max(500),
  customer_id: z.number().int().positive().nullable().optional(),
  payments: z.array(z.object({
    method: z.enum(["cash", "upi", "card", "credit"]),
    amount: z.number().min(0).max(10_000_000),
  })).max(10).optional(),
  payment_method: z.enum(["cash", "upi", "card", "credit", "split"]).optional(),
  discount: z.number().min(0).optional(),
  received_amount: z.number().min(0).optional(),
});

export async function GET(req: NextRequest) {
  if (!(await getSessionUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const from = req.nextUrl.searchParams.get("from");
  const to = req.nextUrl.searchParams.get("to");
  const cashier = req.nextUrl.searchParams.get("cashier");
  const includeVoided = req.nextUrl.searchParams.get("voided") === "1";
  const sales = db
    .prepare(
      `SELECT s.*, u.name AS cashier, c.name AS customer_name
       FROM sales s
       LEFT JOIN users u ON u.id = s.user_id
       LEFT JOIN customers c ON c.id = s.customer_id
       WHERE (? IS NULL OR date(s.created_at) >= ?)
         AND (? IS NULL OR date(s.created_at) <= ?)
         AND (? IS NULL OR s.user_id = ?)
         AND (? = 1 OR s.voided = 0)
       ORDER BY s.id DESC LIMIT 500`
    )
    .all(from, from, to, to, cashier, cashier ? Number(cashier) : null, includeVoided ? 1 : 0);
  return NextResponse.json(sales);
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = saleSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid sale data", details: parsed.error.issues }, { status: 400 });
  }
  const body = parsed.data;
  const items = body.items;
  const customerId = body.customer_id ?? null;
  const billDiscount = Math.max(0, body.discount ?? 0);
  const received = body.received_amount != null ? Math.max(0, body.received_amount) : null;

  // Determine payment method + split payments
  let payments: { method: string; amount: number }[];
  if (body.payments && body.payments.length > 0) {
    payments = body.payments.filter((p) => p.amount > 0);
  } else {
    payments = [{ method: body.payment_method ?? "cash", amount: -1 }]; // -1 = fill with total
  }
  const distinctMethods = new Set(payments.map((p) => p.method));
  const isSplit = distinctMethods.size > 1;
  const primaryMethod = isSplit ? "split" : payments[0].method;

  try {
    const result = db.transaction(() => {
      const settings = getSettings();
      const allowNegative = settings.allow_negative_stock === "1";

      // Wholesale price if customer is wholesale type
      let customerType = "retail";
      if (customerId) {
        const c = db.prepare("SELECT type FROM customers WHERE id = ?").get(customerId) as { type: string } | undefined;
        customerType = c?.type ?? "retail";
      }

      let subtotal = 0;
      let gstTotal = 0;
      const lines: {
        product_id: number; name: string; qty: number; price: number; cost: number;
        gst_rate: number; discount: number; total: number;
      }[] = [];

      for (const it of items) {
        const qty = Number(it.qty);
        const p = db.prepare("SELECT * FROM products WHERE id = ?").get(it.product_id) as
          | { id: number; name: string; price: number; wholesale_price: number; cost_price: number; gst_rate: number; stock: number }
          | undefined;
        if (!p) throw new Error("Product not found");
        if (!allowNegative && p.stock < qty) throw new Error(`Insufficient stock for ${p.name}`);
        const unitPrice = customerType === "wholesale" && p.wholesale_price > 0 ? p.wholesale_price : p.price;
        const gross = Math.round(qty * unitPrice * 100) / 100;
        const itemDisc = Math.min(Math.max(0, Number(it.discount) || 0), gross);
        const total = Math.round((gross - itemDisc) * 100) / 100;
        const taxable = total / (1 + p.gst_rate / 100);
        const gst = Math.round((total - taxable) * 100) / 100;
        subtotal += gross - itemDisc;
        gstTotal += gst;
        lines.push({
          product_id: p.id, name: p.name, qty, price: unitPrice,
          cost: p.cost_price, gst_rate: p.gst_rate, discount: itemDisc, total,
        });
        db.prepare("UPDATE products SET stock = stock - ? WHERE id = ?").run(qty, p.id);
        db.prepare(
          "INSERT INTO stock_movements (product_id, delta, reason, note, user_id) VALUES (?, ?, 'sale', ?, ?)"
        ).run(p.id, -qty, "", user.id);
      }

      subtotal = Math.round(subtotal * 100) / 100;
      gstTotal = Math.round(gstTotal * 100) / 100;
      if (billDiscount > subtotal) throw new Error("Discount cannot exceed subtotal");
      const total = Math.round((subtotal - billDiscount) * 100) / 100;
      const discountRatio = subtotal > 0 ? total / subtotal : 1;
      gstTotal = Math.round(gstTotal * discountRatio * 100) / 100;

      // Resolve payment amounts (single placeholder gets total; credit may be partial)
      const resolved = payments.map((p) => ({
        method: p.method,
        amount: p.amount < 0 ? total : Math.round(p.amount * 100) / 100,
      }));
      const paidSum = Math.round(resolved.reduce((s, p) => s + p.amount, 0) * 100) / 100;
      const hasCredit = resolved.some((p) => p.method === "credit");
      if (!hasCredit && paidSum < total - 0.01) {
        throw new Error(`Payments (${paidSum}) less than total (${total}) — use Credit for balance`);
      }
      // Change only applies to non-credit overpayment
      const nonCreditPaid = resolved.filter((p) => p.method !== "credit").reduce((s, p) => s + p.amount, 0);
      const change = received != null && !hasCredit
        ? Math.max(0, Math.round((received - total) * 100) / 100)
        : Math.max(0, Math.round((nonCreditPaid - (total - resolved.filter(p=>p.method==="credit").reduce((s,p)=>s+p.amount,0))) * 100) / 100);

      const prefix = settings.invoice_prefix || "INV";
      const year = new Date().getFullYear();
      const count = (db.prepare("SELECT COUNT(*) AS c FROM sales WHERE invoice_no LIKE ?").get(`${prefix}-${year}-%`) as { c: number }).c + 1;
      const invoiceNo = `${prefix}-${year}-${String(count).padStart(5, "0")}`;

      const info = db
        .prepare(
          `INSERT INTO sales (invoice_no, customer_id, user_id, subtotal, discount, gst_total, total, payment_method, received_amount, change_amount)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(invoiceNo, customerId, user.id, subtotal, billDiscount, gstTotal, total, primaryMethod, received, change);
      const saleId = Number(info.lastInsertRowid);

      const ins = db.prepare(
        "INSERT INTO sale_items (sale_id, product_id, name, qty, price, cost, gst_rate, discount, total) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
      );
      for (const l of lines) ins.run(saleId, l.product_id, l.name, l.qty, l.price, l.cost, l.gst_rate, l.discount, l.total);

      const payIns = db.prepare("INSERT INTO payments (sale_id, method, amount) VALUES (?, ?, ?)");
      for (const p of resolved) payIns.run(saleId, p.method, p.amount);

      // Credit portion → customer owes us (negative ledger amount)
      const creditAmt = resolved.filter((p) => p.method === "credit").reduce((s, p) => s + p.amount, 0);
      if (creditAmt > 0) {
        if (!customerId) throw new Error("Credit payment requires a customer");
        db.prepare(
          "INSERT INTO customer_ledger (customer_id, sale_id, amount, type, note, user_id) VALUES (?, ?, ?, 'sale', ?, ?)"
        ).run(customerId, saleId, -creditAmt, `Credit sale ${invoiceNo}`, user.id);
      }

      return db.prepare("SELECT * FROM sales WHERE id = ?").get(saleId);
    })();
    return NextResponse.json(result, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Sale failed" }, { status: 400 });
  }
}
