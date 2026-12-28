"use client";

import { useEffect, useState } from "react";

interface User {
  id: number; username: string; name: string; role: string; created_at: string;
}

const empty = { username: "", password: "", name: "", role: "cashier" };

export default function UsersClient() {
  const [users, setUsers] = useState<User[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [form, setForm] = useState(empty);
  const [error, setError] = useState("");

  async function load() {
    const res = await fetch("/api/users");
    if (res.ok) setUsers(await res.json());
  }
  useEffect(() => { load(); }, []);

  function openNew() { setEditing(null); setForm(empty); setError(""); setShowForm(true); }
  function openEdit(u: User) {
    setEditing(u);
    setForm({ username: u.username, password: "", name: u.name, role: u.role });
    setError(""); setShowForm(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const payload: Record<string, string> = { name: form.name, role: form.role };
    if (!editing) { payload.username = form.username; payload.password = form.password; }
    else if (form.password) payload.password = form.password;

    const res = await fetch(editing ? `/api/users/${editing.id}` : "/api/users", {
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
    load();
  }

  async function remove(u: User) {
    if (!confirm(`Delete user "${u.username}"?`)) return;
    await fetch(`/api/users/${u.id}`, { method: "DELETE" });
    load();
  }

  const input = "w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-900";

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-bold">Users</h1>
        <button onClick={openNew} className="ml-auto rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-700">
          + Add User
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-neutral-500">
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Username</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Created</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b last:border-0 hover:bg-neutral-50">
                <td className="px-4 py-2.5 font-medium">{u.name}</td>
                <td className="px-4 py-2.5">{u.username}</td>
                <td className="px-4 py-2.5">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${u.role === "admin" ? "bg-purple-100 text-purple-700" : "bg-blue-100 text-blue-700"}`}>
                    {u.role}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-neutral-500">{new Date(u.created_at + "Z").toLocaleDateString()}</td>
                <td className="px-4 py-2.5 text-right">
                  <button onClick={() => openEdit(u)} className="mr-2 text-blue-600 hover:underline">Edit</button>
                  <button onClick={() => remove(u)} className="text-red-500 hover:underline">Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setShowForm(false)}>
          <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-bold">{editing ? "Edit User" : "Add User"}</h2>
            <div className="mt-4 space-y-3">
              {!editing && (
                <label className="block text-sm font-medium">Username
                  <input required className={input + " mt-1"} value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
                </label>
              )}
              <label className="block text-sm font-medium">Full Name
                <input required className={input + " mt-1"} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </label>
              <label className="block text-sm font-medium">
                Password {editing && <span className="font-normal text-neutral-400">(leave blank to keep)</span>}
                <input type="password" required={!editing} className={input + " mt-1"} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              </label>
              <label className="block text-sm font-medium">Role
                <select className={input + " mt-1"} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                  <option value="cashier">Cashier</option>
                  <option value="admin">Admin</option>
                </select>
              </label>
            </div>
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
