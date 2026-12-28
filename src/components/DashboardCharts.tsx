"use client";

import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

interface Props {
  daily: { day: string; revenue: number }[];
  paymentMix: { payment_method: string; revenue: number }[];
  topProducts: { name: string; revenue: number }[];
}

const COLORS = ["#0d9488", "#2563eb", "#7c3aed", "#f59e0b", "#dc2626", "#64748b"];
const inr = (n: number) => `₹${Number(n).toFixed(0)}`;

export default function DashboardCharts({ daily, paymentMix, topProducts }: Props) {
  const dayData = daily.slice().reverse().map((d) => ({ ...d, label: d.day.slice(5) }));
  const pieData = paymentMix.filter((p) => p.revenue > 0);
  const top5 = topProducts.slice(0, 5);

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="rounded-xl bg-white p-4 shadow-sm lg:col-span-2">
        <h2 className="mb-2 font-semibold">Last 14 Days Sales</h2>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={dayData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="dash-rev" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0d9488" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="#0d9488" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${v}`} width={55} />
              <Tooltip formatter={(v) => inr(Number(v))} />
              <Area type="monotone" dataKey="revenue" stroke="#0d9488" strokeWidth={2} fill="url(#dash-rev)" name="Sales" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-xl bg-white p-4 shadow-sm">
        <h2 className="mb-2 font-semibold">Payment Mix (month)</h2>
        {pieData.length === 0 ? (
          <p className="py-10 text-center text-sm text-neutral-400">No data</p>
        ) : (
          <>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={pieData} dataKey="revenue" nameKey="payment_method" innerRadius={38} outerRadius={62} paddingAngle={3}>
                    {pieData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v) => inr(Number(v))} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-1 space-y-1 text-xs">
              {pieData.map((p, i) => (
                <div key={p.payment_method} className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                  <span className="flex-1 capitalize">{p.payment_method}</span>
                  <span className="font-semibold">{inr(p.revenue)}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="rounded-xl bg-white p-4 shadow-sm lg:col-span-3">
        <h2 className="mb-2 font-semibold">Top Products (month)</h2>
        {top5.length === 0 ? (
          <p className="py-6 text-center text-sm text-neutral-400">No sales yet</p>
        ) : (
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={top5} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-15} textAnchor="end" height={50} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${v}`} width={55} />
                <Tooltip formatter={(v) => inr(Number(v))} />
                <Bar dataKey="revenue" fill="#2563eb" radius={[4, 4, 0, 0]} name="Revenue" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
