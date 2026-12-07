import { z } from 'zod';
import { requireActor } from '@/lib/auth';
import { euro, groupDeals, summarize } from '@/lib/metrics';
import { reporting } from '@/lib/reporting';
import { stageLabels } from '@/lib/stages';
import { Chart } from '../charts';

const date = z.iso.date().optional().catch(undefined);

export default async function Analytics({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const actor = await requireActor();
  const raw = await searchParams;
  const from = date.parse(raw.from);
  const to = date.parse(raw.to);
  const invalid = from && to && from > to;
  const start = from && !invalid ? new Date(from) : undefined;
  const end = to && !invalid ? new Date(Date.parse(to) + 86_400_000) : undefined;
  const [leads, tasks, , , wins] = await reporting(actor, start, end);
  const metrics = summarize(leads, tasks.map(({ task }) => task), new Date());
  const source = groupDeals(leads, lead => lead.source);
  const reps = groupDeals(leads, lead => lead.owner ?? 'Unassigned');
  const reasons = groupDeals(leads.filter(lead => lead.stage === 'lost' && lead.lostReason), lead => lead.lostReason ?? '');
  const revenue = new Map<string, number>();
  for (const win of wins) {
    if (!win.date) continue;
    const period = win.date.toISOString().slice(0, 7);
    revenue.set(period, (revenue.get(period) ?? 0) + Math.round(Number(win.value ?? 0) * 100));
  }
  const revenueSeries = [...revenue].sort(([a], [b]) => a.localeCompare(b)).map(([name, value]) => ({ name, value: value / 100 }));
  return <div className="grid gap-6">
    <header><p className="eyebrow">Reporting</p><h1 className="text-3xl font-semibold">Analytics</h1></header>
    <form className="panel flex flex-wrap items-end gap-3 p-5"><label>From (UTC)<input name="from" type="date" defaultValue={from} /></label>
      <label>To (UTC)<input name="to" type="date" defaultValue={to} /></label><button className="secondary">Apply dates</button>
      {invalid && <p role="alert" className="text-rose-500">The start date must be on or before the end date.</p>}
    </form>
    <p className="eyebrow">Lead cohorts use creation dates. Revenue uses deal close dates. Follow-up completion uses task due dates.</p>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[
        ['Conversion rate', `${metrics.conversion}%`], ['Follow-up completion', `${metrics.completion}%`],
        ['Average time to conversion', `${metrics.conversionDays} days`], ['Won revenue by close date', euro(revenueSeries.reduce((sum, row) => sum + row.value, 0))],
      ].map(([label, value]) => <section key={label} className="panel p-5"><h2 className="eyebrow">{label}</h2><p className="mt-2 text-2xl font-semibold">{value}</p></section>)}
    </div>
    <div className="grid gap-4 lg:grid-cols-2">
      <Chart title="Revenue by month (EUR)" line data={revenueSeries} />
      <Chart title="Pipeline performance" data={Object.entries(stageLabels).map(([stage, name]) => ({ name, value: leads.filter(lead => lead.stage === stage).length }))} />
      <Chart title="Lead source conversion (%)" data={source.map(row => ({ name: row.name, value: Math.round(row.won / row.leads * 1000) / 10 }))} />
      <Chart title="Representative performance · wins" data={reps.map(row => ({ name: row.name, value: row.won }))} />
      <Chart title="Lost opportunity reasons" data={reasons.map(row => ({ name: row.name, value: row.leads }))} />
    </div>
  </div>;
}
