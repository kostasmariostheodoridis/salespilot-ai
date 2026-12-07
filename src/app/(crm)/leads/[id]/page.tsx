import Link from 'next/link';
import { desc, eq } from 'drizzle-orm';
import { database } from '@/db/server';
import { leadActivities, leadNotes, leads, users } from '@/db/schema';
import { requireActor } from '@/lib/auth';
import { leadWhere, stageLabels, visibleLead } from '@/lib/leads';
import { latestScore } from '@/lib/ai/service';
import { ScoreWidget } from '../../assistant/widgets';
import { DeleteLead, EditNote, LeadForm, NoteForm } from '../forms';

export default async function LeadDetails({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor();
  const { id } = await params;
  const lead = await visibleLead(actor, id);
  const db = database();
  const [notes, timeline, representatives, analysis] = await Promise.all([
    db.select({ note: leadNotes }).from(leadNotes).innerJoin(leads, eq(leadNotes.leadId, leads.id)).where(leadWhere(actor, id)).orderBy(desc(leadNotes.createdAt)),
    db.select({ event: leadActivities }).from(leadActivities).innerJoin(leads, eq(leadActivities.leadId, leads.id)).where(leadWhere(actor, id)).orderBy(desc(leadActivities.createdAt)).limit(50),
    actor.role === 'administrator' ? db.select({ id: users.id, displayName: users.displayName }).from(users).where(eq(users.role, 'representative')) : undefined,
    latestScore(actor, id),
  ]);
  return <div className="grid gap-6">
    <header><Link className="eyebrow hover:underline" href="/leads">← Leads</Link><h1 className="mt-2 text-3xl font-semibold">{lead.firstName} {lead.lastName}</h1><p className="eyebrow">{lead.company} · {stageLabels[lead.stage]}</p></header>
    <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
      <LeadForm lead={lead} representatives={representatives} />
      <section className="panel grid content-start gap-4 p-5"><h2 className="text-lg font-semibold">Notes</h2><NoteForm id={id} />
        {notes.length ? notes.map(({ note }) => <article key={note.id} className="border-t border-slate-200 pt-3 dark:border-slate-700"><p className="whitespace-pre-wrap break-words">{note.body}</p><time className="eyebrow">{note.createdAt.toISOString().slice(0, 10)}</time>{(actor.role === 'administrator' || note.authorId === actor.id) && <EditNote id={id} noteId={note.id} body={note.body} />}</article>) : <p className="eyebrow">No notes yet.</p>}
      </section>
    </div>
    <ScoreWidget id={id} latest={analysis} />
    <section className="panel p-5"><h2 className="text-lg font-semibold">Activity timeline</h2>
      {timeline.length ? <ul className="mt-3 space-y-3">{timeline.map(({ event }) => <li key={event.id}><time className="eyebrow mr-3">{event.createdAt.toISOString().slice(0, 16).replace('T', ' ')} UTC</time>{event.kind}</li>)}</ul> : <p className="eyebrow mt-2">No activity yet.</p>}
    </section>
    <div><DeleteLead id={id} /></div>
  </div>;
}
