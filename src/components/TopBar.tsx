"use client";

import { useEffect, useState } from "react";

export default function TopBar({ shopName }: { shopName: string }) {
  const [now, setNow] = useState<Date | null>(null);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    setDark(document.documentElement.classList.contains("dark"));
    return () => clearInterval(t);
  }, []);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try { localStorage.setItem("pos-theme", next ? "dark" : "light"); } catch {}
  }

  return (
    <div className="mb-4 flex items-center justify-between rounded-xl bg-white px-5 py-3 shadow-sm ring-1 ring-slate-200">
      <div>
        <div className="text-sm font-bold text-slate-800">{shopName || "POS App"}</div>
        <div className="text-xs text-slate-400">Billing & Inventory Manager</div>
      </div>
      <div className="text-right">
        <div className="text-sm font-semibold text-slate-700">
          {now?.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
        </div>
        <div className="font-mono text-lg font-bold tabular-nums text-teal-700">
          {now?.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
        </div>
      </div>
      <button
        onClick={toggleTheme}
        title="Toggle dark mode"
        className="ml-4 rounded-lg bg-slate-100 px-3 py-1.5 text-sm hover:bg-slate-200"
      >
        {dark ? "☀️" : "🌙"}
      </button>
    </div>
  );
}
