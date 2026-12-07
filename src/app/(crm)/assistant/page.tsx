import { asc } from 'drizzle-orm';
import { database } from '@/db/server';
import { leads } from '@/db/schema';
import { leadScope } from '@/lib/access';
import { requireActor } from '@/lib/auth';
import { chatHistory, latestScore, visibleDrafts } from '@/lib/ai/service';
import { AssistantWidget, ChatWidget, CopyText, ScoreWidget } from './widgets';

export default async function Assistant({ searchParams }: { searchParams: Promise<{ lead?: string }> }) {
  const actor = await requireActor();
  const query = await searchParams;
  const options = await database().select({
    id: leads.id, first: leads.firstName, last: leads.lastName, company: leads.company,
  }).from(leads).where(leadScope(actor)).orderBy(asc(leads.lastName));
  const selected = options.find(lead => lead.id === query.lead) ?? (query.lead ? undefined : options[0]);
  const [score, drafts, chat] = selected ? await Promise.all([latestScore(actor, selected.id), visibleDrafts(actor, selected.id), chatHistory(actor, selected.id)]) : [null, [], []];
  return <div className="grid gap-6">
    <header><p className="eyebrow">Sales workspace</p><h1 className="text-3xl font-semibold">AI Assistant</h1></header>
    {options.length ? <form className="panel flex flex-wrap items-end gap-3 p-5">
      <label className="min-w-0 grow">Lead<select name="lead" defaultValue={selected?.id}>
        {options.map(lead => <option value={lead.id} key={lead.id}>{lead.first} {lead.last} · {lead.company ?? 'Individual'}</option>)}
      </select></label><button className="secondary">Open lead workspace</button>
    </form> : <p>No leads available.</p>}
    {selected && <>
      <div className="grid gap-4 xl:grid-cols-2"><AssistantWidget key={selected.id} id={selected.id} /><ScoreWidget key={`score-${selected.id}`} id={selected.id} latest={score} /></div>
      <ChatWidget key={`chat-${selected.id}`} id={selected.id} messages={chat.reverse().map(({ message }) => message)} />
      <section className="panel grid gap-4 p-5"><h2 className="font-semibold">Saved drafts</h2>
        {!drafts.length && <p className="eyebrow">No saved drafts for this lead.</p>}
        {drafts.map(({ draft }) => <article key={draft.id} className="grid gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
          <p className="eyebrow">{draft.provider === 'mock' ? 'Simulated AI response' : 'OpenAI response'} · {draft.createdAt.toISOString().slice(0, 10)}</p>
          {draft.subject && <h3 className="font-semibold">{draft.subject}</h3>}<p className="whitespace-pre-wrap text-sm">{draft.body}</p><CopyText value={draft.body} />
        </article>)}
      </section>
    </>}
  </div>;
}
