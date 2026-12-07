'use client';

import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

type Point = { name: string; value: number };

export function Chart({ title, data, line = false }: { title: string; data: Point[]; line?: boolean }) {
  const Component = line ? LineChart : BarChart;
  return <section className="panel min-w-0 p-5">
    <h2 className="mb-4 font-semibold">{title}</h2>
    {!data.some(point => point.value) ? <p className="eyebrow py-14">No data for this view.</p> :
      <figure className="h-52 min-w-0" aria-label={title}>
        <ResponsiveContainer width="100%" height="100%">
          <Component data={data} margin={{ left: -20, right: 8, top: 8, bottom: 8 }}>
            <CartesianGrid stroke="#94a3b8" strokeOpacity={0.2} vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} tickLine={false} />
            <YAxis tick={{ fontSize: 10, fill: '#64748b' }} tickLine={false} />
            <Tooltip contentStyle={{ background: '#fff', color: '#111827', borderRadius: 10 }} />
            {line ? <Line type="monotone" dataKey="value" stroke="#6366f1" strokeWidth={3} /> : <Bar dataKey="value" fill="#6366f1" radius={[4, 4, 0, 0]} />}
          </Component>
        </ResponsiveContainer>
      </figure>}
  </section>;
}
