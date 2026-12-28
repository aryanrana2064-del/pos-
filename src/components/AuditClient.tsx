"use client";

import { useEffect, useState } from "react";

interface Log {
  id: number; user_name: string | null; action: string; entity: string;
  entity_id: string; detail: string; created_at: string;
}

export default function AuditClient() {
  const [logs, setLogs] = useState<Log[]>([]);
  const [q, setQ] = useState("");

  useEffect(() => {
    const t = setTimeout(() => {
      fetch(`/api/audit?limit=300${q ? `&action=${encodeURIComponent(q)}` : ""}`)
        .then((r) => r.json()).then((d) => setLogs(Array.isArray(d) ? d : [])).catch(() => {});
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Activity Log</h1>
        <input
          placeholder="Filter by action..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="ml-auto rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm"
        />
      </div>
      <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-neutral-500">
              <th className="px-4 py-3">Time</th>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Entity</th>
              <th className="px-4 py-3">Detail</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id} className="border-b last:border-0">
                <td className="px-4 py-2 text-neutral-500">{new Date(l.created_at + "Z").toLocaleString()}</td>
                <td className="px-4 py-2">{l.user_name || "—"}</td>
                <td className="px-4 py-2"><span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs">{l.action}</span></td>
                <td className="px-4 py-2 text-neutral-500">{l.entity} {l.entity_id}</td>
                <td className="px-4 py-2 text-neutral-500">{l.detail}</td>
              </tr>
            ))}
            {logs.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-neutral-400">No activity logged yet</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
