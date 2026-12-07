import Link from 'next/link';
import { desc } from 'drizzle-orm';
import { auditLogs } from '@/db/schema';
import { database } from '@/db/server';
import { requireActor } from '@/lib/auth';
import { reporting } from '@/lib/reporting';

export default async function Activity() {
  const actor = await requireActor();
  const [[, , events], audit] = await Promise.all([
    reporting(actor),
    actor.role === 'administrator' ? database().select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(50) : [],
  ]);
  const rows = [
    ...events.map(({ event, firstName, lastName }) => ({ id: event.id, title: event.kind, date: event.createdAt, lead: `${firstName} ${lastName}`, href: `/leads/${event.leadId}` })),
    ...audit.map(event => ({ id: event.id, title: event.action, date: event.createdAt, lead: '', href: '' })),
  ].sort((a, b) => +b.date - +a.date).slice(0, 50);
  return <div className="grid gap-6">
    <header><p className="eyebrow">Sales workspace</p><h1 className="text-3xl font-semibold">Activity Log</h1></header>
    <section className="panel divide-y divide-slate-200 dark:divide-slate-800">
      {rows.length ? rows.map(row => <article key={row.id} className="flex flex-wrap justify-between gap-2 p-4">
        <p><span className="font-medium">{row.title}</span>{row.href && <Link className="ml-3 text-sm text-indigo-600 underline dark:text-indigo-300" href={row.href}>{row.lead}</Link>}</p>
        <time className="eyebrow" dateTime={row.date.toISOString()}>{row.date.toISOString().slice(0, 16).replace('T', ' ')} UTC</time>
      </article>) : <p className="p-5">No activity recorded.</p>}
    </section>
  </div>;
}
