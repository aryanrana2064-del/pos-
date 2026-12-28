import Database from "better-sqlite3";
import path from "path";
import fs from "fs";
import bcrypt from "bcryptjs";

const dataDir = process.env.POS_DATA_DIR || path.join(process.cwd(), "data");
fs.mkdirSync(dataDir, { recursive: true });

const dbPath = path.join(dataDir, "pos.db");

// If a restore was staged (uploaded backup), swap it in before opening the DB
const restorePath = path.join(dataDir, "pos.db.restore");
if (fs.existsSync(restorePath)) {
  try {
    for (const suffix of ["", "-wal", "-shm"]) {
      const p = dbPath + suffix;
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
    fs.renameSync(restorePath, dbPath);
  } catch { /* keep staged file for retry */ }
}

const globalForDb = globalThis as unknown as { __posDb?: Database.Database };

function hasColumn(db: Database.Database, table: string, column: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  return cols.some((c) => c.name === column);
}

function addColumn(db: Database.Database, table: string, column: string, ddl: string) {
  if (!hasColumn(db, table, column)) {
    try {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
    } catch (e) {
      // Another process may have added it concurrently — safe to ignore
      if (!(e instanceof Error) || !e.message.includes("duplicate column")) throw e;
    }
  }
}

function createDb() {
  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  db.exec(`
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'cashier',
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      sku TEXT DEFAULT '',
      barcode TEXT DEFAULT '',
      category TEXT DEFAULT '',
      price REAL NOT NULL DEFAULT 0,
      cost_price REAL NOT NULL DEFAULT 0,
      gst_rate REAL NOT NULL DEFAULT 18,
      stock INTEGER NOT NULL DEFAULT 0,
      low_stock INTEGER NOT NULL DEFAULT 5,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_no TEXT UNIQUE NOT NULL,
      customer_id INTEGER,
      user_id INTEGER,
      subtotal REAL NOT NULL DEFAULT 0,
      discount REAL NOT NULL DEFAULT 0,
      gst_total REAL NOT NULL DEFAULT 0,
      total REAL NOT NULL DEFAULT 0,
      payment_method TEXT NOT NULL DEFAULT 'cash',
      voided INTEGER NOT NULL DEFAULT 0,
      voided_at TEXT,
      void_reason TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS sale_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
      product_id INTEGER,
      name TEXT NOT NULL,
      qty INTEGER NOT NULL,
      price REAL NOT NULL,
      cost REAL NOT NULL DEFAULT 0,
      gst_rate REAL NOT NULL,
      total REAL NOT NULL
    );
    CREATE TABLE IF NOT EXISTS held_bills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      payload TEXT NOT NULL,
      label TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      delta INTEGER NOT NULL,
      reason TEXT NOT NULL DEFAULT 'adjust',
      note TEXT DEFAULT '',
      user_id INTEGER,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT DEFAULT '',
      address TEXT DEFAULT '',
      gstin TEXT DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS purchases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_no TEXT DEFAULT '',
      supplier_id INTEGER,
      user_id INTEGER,
      subtotal REAL NOT NULL DEFAULT 0,
      total REAL NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS purchase_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      purchase_id INTEGER NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
      product_id INTEGER,
      name TEXT NOT NULL,
      qty INTEGER NOT NULL,
      cost REAL NOT NULL DEFAULT 0,
      total REAL NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      category TEXT DEFAULT '',
      paid_via TEXT NOT NULL DEFAULT 'cash',
      user_id INTEGER,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS returns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sale_id INTEGER NOT NULL REFERENCES sales(id),
      refund_method TEXT NOT NULL DEFAULT 'cash',
      total REAL NOT NULL DEFAULT 0,
      user_id INTEGER,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS return_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      return_id INTEGER NOT NULL REFERENCES returns(id) ON DELETE CASCADE,
      sale_item_id INTEGER NOT NULL,
      product_id INTEGER,
      name TEXT NOT NULL,
      qty INTEGER NOT NULL,
      amount REAL NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS customer_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      sale_id INTEGER,
      amount REAL NOT NULL,
      type TEXT NOT NULL DEFAULT 'payment',
      note TEXT DEFAULT '',
      user_id INTEGER,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      action TEXT NOT NULL,
      entity TEXT DEFAULT '',
      entity_id TEXT DEFAULT '',
      detail TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
      method TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS product_barcodes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      barcode TEXT NOT NULL,
      UNIQUE(product_id, barcode)
    );
    CREATE TABLE IF NOT EXISTS cash_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL DEFAULT 'in',
      amount REAL NOT NULL DEFAULT 0,
      note TEXT DEFAULT '',
      user_id INTEGER,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS day_closes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      close_date TEXT NOT NULL UNIQUE,
      opening_cash REAL NOT NULL DEFAULT 0,
      expected_cash REAL NOT NULL DEFAULT 0,
      actual_cash REAL,
      difference REAL,
      notes TEXT DEFAULT '',
      user_id INTEGER,
      closed_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(date(created_at));
    CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON sale_items(sale_id);
    CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode);
    CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON stock_movements(product_id);
  `);

  // Migrations for databases created before these columns existed
  addColumn(db, "products", "cost_price", "cost_price REAL NOT NULL DEFAULT 0");
  addColumn(db, "sale_items", "cost", "cost REAL NOT NULL DEFAULT 0");
  addColumn(db, "sales", "discount", "discount REAL NOT NULL DEFAULT 0");
  addColumn(db, "sales", "voided", "voided INTEGER NOT NULL DEFAULT 0");
  addColumn(db, "sales", "voided_at", "voided_at TEXT");
  addColumn(db, "sales", "void_reason", "void_reason TEXT");
  addColumn(db, "meta", "value", "value TEXT DEFAULT ''");
  addColumn(db, "held_bills", "label", "label TEXT DEFAULT ''");
  addColumn(db, "sale_items", "discount", "discount REAL NOT NULL DEFAULT 0");
  addColumn(db, "products", "wholesale_price", "wholesale_price REAL NOT NULL DEFAULT 0");
  addColumn(db, "products", "unit", "unit TEXT NOT NULL DEFAULT 'pcs'");
  addColumn(db, "products", "brand", "brand TEXT NOT NULL DEFAULT ''");
  addColumn(db, "products", "image", "image TEXT NOT NULL DEFAULT ''");
  addColumn(db, "customers", "type", "type TEXT NOT NULL DEFAULT 'retail'");
  addColumn(db, "customers", "address", "address TEXT NOT NULL DEFAULT ''");
  addColumn(db, "customers", "email", "email TEXT NOT NULL DEFAULT ''");
  addColumn(db, "purchases", "paid_amount", "paid_amount REAL NOT NULL DEFAULT 0");
  addColumn(db, "purchases", "payment_status", "payment_status TEXT NOT NULL DEFAULT 'paid'");
  addColumn(db, "sales", "received_amount", "received_amount REAL");
  addColumn(db, "sales", "change_amount", "change_amount REAL NOT NULL DEFAULT 0");

  const seeded = db.prepare("INSERT OR IGNORE INTO meta (key) VALUES ('seeded')").run();
  if (seeded.changes > 0) {
    seedData(db);
  }

  // Auto-backup: keep one backup per day in data/backups
  try {
    const backupDir = path.join(dataDir, "backups");
    fs.mkdirSync(backupDir, { recursive: true });
    const today = new Date().toISOString().slice(0, 10);
    const target = path.join(backupDir, `auto-${today}.db`);
    if (!fs.existsSync(target)) {
      db.pragma("wal_checkpoint(TRUNCATE)");
      fs.copyFileSync(dbPath, target);
      // prune backups older than 30 days
      for (const f of fs.readdirSync(backupDir)) {
        const fp = path.join(backupDir, f);
        if (Date.now() - fs.statSync(fp).mtimeMs > 30 * 86400_000) fs.unlinkSync(fp);
      }
    }
  } catch { /* backup is best-effort */ }

  return db;
}

function seedData(db: Database.Database) {
  {
    const hash = bcrypt.hashSync("admin123", 10);
    db.prepare(
      "INSERT INTO users (username, password_hash, name, role) VALUES (?, ?, ?, ?)"
    ).run("admin", hash, "Administrator", "admin");
  }

  {
    const insert = db.prepare(
      "INSERT INTO products (name, sku, barcode, category, price, cost_price, gst_rate, stock) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    );
    const seed: [string, string, string, string, number, number, number, number][] = [
      ["Basmati Rice 5kg", "RICE-5", "8901001", "Grocery", 289, 245, 5, 50],
      ["Toor Dal 1kg", "DAL-1", "8901002", "Grocery", 145, 118, 5, 40],
      ["Sugar 1kg", "SUG-1", "8901003", "Grocery", 46, 38, 5, 60],
      ["Milk 1L", "MLK-1", "8901004", "Dairy", 68, 55, 0, 30],
      ["Coca Cola 750ml", "COLA-750", "8901005", "Beverages", 40, 32, 28, 48],
      ["Parle-G Gold 100g", "BIS-100", "8901006", "Snacks", 10, 8, 18, 200],
      ["Aashirvaad Atta 5kg", "ATTA-5", "8901007", "Grocery", 265, 228, 5, 35],
      ["Tata Salt 1kg", "SALT-1", "8901008", "Grocery", 28, 20, 5, 80],
    ];
    for (const row of seed) insert.run(...row);
  }

  const setSetting = db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)");
  setSetting.run("shop_name", "MY STORE");
  setSetting.run("shop_address", "");
  setSetting.run("shop_phone", "");
  setSetting.run("shop_gstin", "");
  setSetting.run("currency", "₹");
  setSetting.run("default_gst", "18");
  setSetting.run("low_stock_default", "5");
  setSetting.run("allow_negative_stock", "0");
}

export const db = globalForDb.__posDb ?? createDb();
if (process.env.NODE_ENV !== "production") globalForDb.__posDb = db;

export interface ShopSettings {
  shop_name: string;
  shop_address: string;
  shop_phone: string;
  shop_gstin: string;
  receipt_footer: string;
  paper_width: string;
  invoice_prefix: string;
  currency: string;
  default_gst: string;
  low_stock_default: string;
  allow_negative_stock: string;
}

const SETTING_KEYS = ["shop_name", "shop_address", "shop_phone", "shop_gstin", "receipt_footer", "paper_width", "invoice_prefix", "currency", "default_gst", "low_stock_default", "allow_negative_stock"] as const;

export function getSettings(): ShopSettings {
  const rows = db.prepare("SELECT key, value FROM meta").all() as { key: string; value: string }[];
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const out = {} as ShopSettings;
  for (const k of SETTING_KEYS) out[k] = map.get(k) ?? "";
  return out;
}

export function setSettings(input: Partial<ShopSettings>) {
  const stmt = db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)");
  for (const k of SETTING_KEYS) {
    if (input[k] !== undefined) stmt.run(k, String(input[k]));
  }
}

export function logAudit(userId: number | null, action: string, entity = "", entityId = "", detail = "") {
  try {
    db.prepare(
      "INSERT INTO audit_logs (user_id, action, entity, entity_id, detail) VALUES (?, ?, ?, ?, ?)"
    ).run(userId, action, entity, String(entityId), String(detail).slice(0, 500));
  } catch {
    // never break the main flow for audit logging
  }
}
