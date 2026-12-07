import Link from 'next/link';
import { ArrowUpRight, CircleDollarSign, Clock3, Target, Users } from 'lucide-react';
import { requireActor } from '@/lib/auth';
import { groupDeals, summarize, euro } from '@/lib/metrics';
import { reporting } from '@/lib/reporting';
import { stageLabels } from '@/lib/stages';
import { Chart } from './charts';

export default async function Overview() {
  const actor = await requireActor();
  const [deals, tasks, events, analyses] = await reporting(actor);
  const now = new Date();
  const kpi = summarize(deals, tasks.map(row => row.task), now);
  const upcoming = tasks.filter(({ task }) => task.status === 'pending' && task.dueAt >= now).slice(0, 5);
  const cards = [
    { label: 'Total leads', value: kpi.total, Icon: Users, detail: `${kpi.new} new · ${kpi.qualified} qualified` },
    { label: 'Open pipeline', value: euro(kpi.estimated), Icon: CircleDollarSign, detail: `${kpi.hot} hot leads` },
    { label: 'Won revenue', value: euro(kpi.revenue), Icon: Target, detail: `${kpi.won} converted · ${kpi.conversion}% conversion` },
    { label: 'Pending follow-ups', value: kpi.pending, Icon: Clock3, detail: `${kpi.overdue} overdue` },
  ];
  return <div className="grid gap-6">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="eyebrow">Sales workspace</p><h1 className="text-3xl font-semibold tracking-tight">Overview</h1></div>
      <Link href="/leads" className="primary">Manage leads <ArrowUpRight size={16} /></Link>
    </header>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map(({ label, value, Icon, detail }) => <article key={label} className="panel p-5">
        <div className="mb-4 flex items-center justify-between gap-2"><h2 className="eyebrow">{label}</h2><Icon className="text-indigo-500" size={19} /></div>
        <p className="text-2xl font-semibold tabular-nums">{value}</p><p className="eyebrow mt-2">{detail}</p>
      </article>)}
    </div>
    <div className="grid gap-4 lg:grid-cols-2">
      <Chart title="Leads over time" line data={groupDeals(deals, lead => lead.createdAt.toISOString().slice(0, 7)).sort((a, b) => a.name.localeCompare(b.name)).map(row => ({ name: row.name, value: row.leads }))} />
      <Chart title="Pipeline distribution" data={Object.entries(stageLabels).map(([stage, name]) => ({ name, value: deals.filter(lead => lead.stage === stage).length }))} />
      <Chart title="Conversion funnel by current stage" data={Object.entries(stageLabels).filter(([stage]) => stage !== 'lost').map(([stage, name]) => ({ name, value: deals.filter(lead => lead.stage === stage).length }))} />
      <Chart title="Lead source performance · wins" data={groupDeals(deals, lead => lead.source).map(row => ({ name: row.name, value: row.won }))} />
      <Chart title="Representative performance · wins" data={groupDeals(deals, lead => lead.owner ?? 'Unassigned').map(row => ({ name: row.name, value: row.won }))} />
      <section className="panel p-5"><h2 className="mb-3 font-semibold">High-priority leads</h2>
        {deals.filter(lead => ['hot', 'high'].includes(lead.priority) && !['won', 'lost'].includes(lead.stage)).slice(0, 6).map(lead => <Link className="block border-b border-slate-200 py-2 text-sm hover:underline dark:border-slate-800" key={lead.id} href={`/leads/${lead.id}`}>{lead.firstName} {lead.lastName} · {lead.company ?? lead.source}</Link>)}
        {!deals.some(lead => ['hot', 'high'].includes(lead.priority) && !['won', 'lost'].includes(lead.stage)) && <p className="eyebrow">No open priority leads.</p>}
      </section>
      <section className="panel p-5"><h2 className="mb-3 font-semibold">Upcoming follow-ups</h2>
        {upcoming.map(({ task }) => <p key={task.id} className="border-b border-slate-200 py-2 text-sm dark:border-slate-800">{task.title} · {task.dueAt.toISOString().slice(0, 10)}</p>)}
        {!upcoming.length && <p className="eyebrow">No upcoming follow-ups.</p>}
      </section>
      <section className="panel p-5"><h2 className="mb-3 font-semibold">Recent activity</h2>
        {events.slice(0, 5).map(({ event, firstName, lastName }) => <p key={event.id} className="border-b border-slate-200 py-2 text-sm dark:border-slate-800">{event.kind} · {firstName} {lastName}</p>)}
        {!events.length && <p className="eyebrow">No recent activity.</p>}
      </section>
      <section className="panel p-5"><h2 className="mb-3 font-semibold">AI recommendations</h2>
        {analyses.map(({ analysis, firstName, lastName }) => <p key={analysis.id} className="border-b border-slate-200 py-2 text-sm dark:border-slate-800"><Link className="hover:underline" href={`/leads/${analysis.leadId}`}>{firstName} {lastName}</Link> · {analysis.score}/100 · {analysis.provider === 'mock' ? 'Simulated AI' : 'OpenAI'}</p>)}
        {!analyses.length && <p className="eyebrow">No saved analyses.</p>}
      </section>
    </div>
  </div>;
}
