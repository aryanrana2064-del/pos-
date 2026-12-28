"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

interface Props {
  user: { name: string; role: string };
}

const links = [
  { href: "/", label: "Dashboard", icon: "▦" },
  { href: "/pos", label: "POS Billing", icon: "🛒" },
  { href: "/inventory", label: "Inventory", icon: "📦" },
  { href: "/categories", label: "Categories", icon: "🗂️" },
  { href: "/reports", label: "Reports", icon: "📊" },
  { href: "/customers", label: "Customers", icon: "👥" },
  { href: "/suppliers", label: "Suppliers", icon: "🏭" },
  { href: "/purchases", label: "Purchases", icon: "🧾" },
  { href: "/expenses", label: "Expenses", icon: "💸" },
  { href: "/dayclose", label: "Day Close", icon: "🌙" },
  { href: "/audit", label: "Activity Log", icon: "📋", adminOnly: true },
  { href: "/users", label: "Users", icon: "🔑", adminOnly: true },
  { href: "/settings", label: "Settings", icon: "⚙️", adminOnly: true },
];

export default function Nav({ user }: Props) {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const visible = links.filter((l) => !("adminOnly" in l && l.adminOnly) || user.role === "admin");

  return (
    <aside className="fixed inset-y-0 left-0 z-40 flex w-56 flex-col bg-slate-900 text-slate-200">
      <div className="flex items-center gap-2.5 border-b border-white/10 px-4 py-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-500 text-lg font-black text-white">
          P
        </div>
        <div>
          <div className="text-sm font-bold tracking-wide text-white">POS App</div>
          <div className="text-[11px] text-slate-400">Point of Sale</div>
        </div>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-3">
        {visible.map((l) => {
          const active = pathname === l.href;
          return (
            <Link
              key={l.href}
              href={l.href}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition ${
                active
                  ? "bg-teal-500/15 font-semibold text-teal-300"
                  : "text-slate-300 hover:bg-white/5 hover:text-white"
              }`}
            >
              <span className="w-5 text-center text-sm">{l.icon}</span>
              {l.label}
              {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-teal-400" />}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3">
        <div className="mb-2 px-1 text-xs text-slate-400">
          <span className="font-semibold text-slate-200">{user.name}</span>
          <span className="ml-1.5 rounded bg-white/10 px-1.5 py-0.5 text-[10px] uppercase">{user.role}</span>
        </div>
        <button
          onClick={logout}
          className="w-full rounded-lg bg-white/10 px-3 py-1.5 text-sm text-slate-200 hover:bg-red-500/20 hover:text-red-300"
        >
          Sign Out
        </button>
      </div>
    </aside>
  );
}
