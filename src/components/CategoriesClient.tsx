"use client";

import { useEffect, useState } from "react";

interface Cat { name: string; products: number; stock_value: number }
const inr = (n: number) => `₹${Number(n).toFixed(2)}`;

export default function CategoriesClient({ isAdmin }: { isAdmin: boolean }) {
  const [cats, setCats] = useState<Cat[]>([]);
  const [renameFor, setRenameFor] = useState<Cat | null>(null);
  const [newName, setNewName] = useState("");

  async function load() {
    const res = await fetch("/api/categories");
    if (res.ok) setCats(await res.json());
  }
  useEffect(() => { load(); }, []);

  async function act(action: string, from: string, to = "") {
    await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, from, to }),
    });
    setRenameFor(null);
    load();
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Categories</h1>
      <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-neutral-500">
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3 text-right">Products</th>
              <th className="px-4 py-3 text-right">Stock Value</th>
              {isAdmin && <th className="px-4 py-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {cats.map((c) => (
              <tr key={c.name} className="border-b last:border-0 hover:bg-neutral-50">
                <td className="px-4 py-2.5 font-medium">{c.name}</td>
                <td className="px-4 py-2.5 text-right">{c.products}</td>
                <td className="px-4 py-2.5 text-right font-semibold">{inr(c.stock_value)}</td>
                {isAdmin && (
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    <button onClick={() => { setRenameFor(c); setNewName(c.name); }} className="mr-3 text-blue-600 hover:underline">Rename</button>
                    <button onClick={() => confirm(`Remove category "${c.name}"? Products will become uncategorized.`) && act("delete", c.name)} className="text-red-500 hover:underline">Delete</button>
                  </td>
                )}
              </tr>
            ))}
            {cats.length === 0 && (
              <tr><td colSpan={4} className="px-4 py-8 text-center text-neutral-400">No categories — set category while adding products</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {renameFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setRenameFor(null)}>
          <form onSubmit={(e) => { e.preventDefault(); act("rename", renameFor.name, newName.trim()); }} onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-bold">Rename Category</h2>
            <p className="mt-1 text-sm text-neutral-500">"{renameFor.name}" →</p>
            <input required autoFocus className="mt-3 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm" value={newName} onChange={(e) => setNewName(e.target.value)} />
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setRenameFor(null)} className="flex-1 rounded-lg bg-neutral-100 py-2.5 font-semibold">Cancel</button>
              <button type="submit" className="flex-1 rounded-lg bg-neutral-900 py-2.5 font-semibold text-white">Rename</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
