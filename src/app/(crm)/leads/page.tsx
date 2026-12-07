import Link from 'next/link';
import { and, asc, count, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { database } from '@/db/server';
import { leads, priorities, users } from '@/db/schema';
import { requireActor } from '@/lib/auth';
import { leadScope } from '@/lib/access';
import { stageInput, stageLabels } from '@/lib/leads';
import { CsvImport, LeadForm } from './forms';

const pageSize = 12;
const filters = z.object({
  q: z.string().trim().max(100).catch(''),
  stage: stageInput.optional().catch(undefined),
  priority: z.enum(priorities.enumValues).optional().catch(undefined),
  sort: z.enum(['recent', 'value', 'name']).catch('recent'),
  page: z.coerce.number().int().min(1).max(10000).catch(1),
});
const sorts = { recent: desc(leads.createdAt), value: desc(leads.estimatedValue), name: asc(leads.lastName) };

export default async function Leads({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requireActor();
  const raw = await searchParams;
  const { q, stage, priority, sort, page } = filters.parse(raw);
  const db = database();
  const where = and(leadScope(actor), stage && eq(leads.stage, stage), priority && eq(leads.priority, priority),
    q ? sql`position(lower(${q}) in lower(concat_ws(' ', ${leads.firstName}, ${leads.lastName}, ${leads.company}, ${leads.email}))) > 0` : undefined);
  const [[{ total }], representatives] = await Promise.all([
    db.select({ total: count() }).from(leads).where(where),
    actor.role === 'administrator' ? db.select({ id: users.id, displayName: users.displayName }).from(users)
      .where(eq(users.role, 'representative')).orderBy(asc(users.displayName)) : undefined,
  ]);
  const last = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(page, last);
  const rows = await db.select({ lead: leads, rep: users.displayName }).from(leads)
    .leftJoin(users, eq(users.id, leads.assignedTo)).where(where).orderBy(sorts[sort], leads.id)
    .limit(pageSize).offset((current - 1) * pageSize);
  const url = (target: number) => '/leads?' + new URLSearchParams({ q, stage: stage ?? '', priority: priority ?? '', sort, page: String(target) });
  return <div className="grid gap-6">
    <header><p className="eyebrow">Sales workspace</p><h1 className="text-3xl font-semibold">Leads</h1></header>
    <div className="flex flex-wrap items-start gap-3">
      <details className="max-w-3xl"><summary className="primary cursor-pointer">Add lead</summary><div className="mt-3"><LeadForm representatives={representatives} /></div></details>
      <a className="secondary" href="/api/leads/export" download>Export CSV</a>
      {actor.role === 'administrator' && <CsvImport />}
    </div>
    <form className="panel grid gap-3 p-4 sm:grid-cols-[2fr_1fr_1fr_1fr_auto] sm:items-end">
      <label>Search<input name="q" placeholder="Name, company or email" defaultValue={q} maxLength={100} /></label>
      <label>Stage<select name="stage" defaultValue={stage ?? ''}><option value="">All stages</option>{Object.entries(stageLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label>Priority<select name="priority" defaultValue={priority ?? ''}><option value="">All priorities</option>{priorities.enumValues.map(key => <option key={key}>{key}</option>)}</select></label>
      <label>Sort<select name="sort" defaultValue={sort}><option value="recent">Newest</option><option value="value">Deal value</option><option value="name">Name</option></select></label>
      <button className="secondary">Apply</button>
    </form>
    <section className="panel overflow-auto">
      {rows.length ? <table className="w-full whitespace-nowrap text-left text-sm">
        <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300"><tr>{['Lead', 'Stage', 'Priority', 'Owner', 'Estimated value'].map(label => <th key={label} scope="col" className="p-4">{label}</th>)}</tr></thead>
        <tbody>{rows.map(({ lead, rep }) => <tr key={lead.id} className="border-t border-slate-200 dark:border-slate-800">
          <td className="p-4"><Link className="font-semibold text-indigo-600 hover:underline dark:text-indigo-300" href={`/leads/${lead.id}`}>{lead.firstName} {lead.lastName}</Link><p className="eyebrow">{lead.company ?? lead.email}</p></td>
          <td className="p-4">{stageLabels[lead.stage]}</td><td className="p-4 capitalize">{lead.priority}</td><td className="p-4">{rep ?? 'Unassigned'}</td><td className="p-4">€{lead.estimatedValue}</td>
        </tr>)}</tbody>
      </table> : <p className="p-8">No leads match your filters.</p>}
    </section>
    <nav aria-label="Pagination" className="flex items-center gap-3">
      {current > 1 && <Link className="secondary" href={url(current - 1)}>Previous</Link>}
      <p className="eyebrow">Page {current} of {last} · {total} leads</p>
      {current < last && <Link className="secondary" href={url(current + 1)}>Next</Link>}
    </nav>
  </div>;
}
