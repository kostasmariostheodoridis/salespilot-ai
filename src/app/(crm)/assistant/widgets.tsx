'use client';

import { useActionState, useState } from 'react';
import { assistantTasks, type Score } from '@/lib/ai/contracts';
import { FollowUpForm } from '../follow-ups/forms';
import { analyze, ask, generate } from './actions';

type Analysis = { data: Score; provider: 'mock' | 'openai'; time: string };
export const providerLabel = (provider: string) => provider === 'mock' ? 'Simulated AI response' : 'OpenAI response';

export function ScoreWidget({ id, latest }: { id: string; latest: Analysis | null }) {
  const [state, action, pending] = useActionState(analyze.bind(null, id), {});
  const result = state.result ?? latest;
  return <section className="panel grid content-start gap-3 p-5">
    <h2 className="font-semibold">Lead scoring</h2>
    <p className="eyebrow">Commercial priority estimate</p>
    {result && <div className="grid gap-3 text-sm">
      <p className="eyebrow">{providerLabel(result.provider)} · {result.time.slice(0, 10)}</p>
      <p className="text-xl font-semibold capitalize">{result.data.score}/100 · {result.data.priority}</p>
      <p>{result.data.summary}</p>
      <div><h3 className="font-semibold">Positive signals</h3><p>{result.data.positiveSignals.join(' · ') || 'None recorded'}</p></div>
      <div><h3 className="font-semibold">Missing information</h3><p>{result.data.missingInformation.join(' · ') || 'None identified'}</p></div>
      <div><h3 className="font-semibold">Potential objections</h3><p>{result.data.potentialObjections.join(' · ') || 'None identified'}</p></div>
      <div><h3 className="font-semibold">Next action</h3><p>{result.data.nextAction}</p></div>
      {result.data.followUpDate && <p>Suggested follow-up: {result.data.followUpDate}</p>}
    </div>}
    {state.error && <p className="text-rose-500" role="alert">{state.error}</p>}
    <form action={action}><button className="primary" disabled={pending}>{pending ? 'Analyzing…' : result ? 'Re-run analysis' : 'Analyze lead'}</button></form>
  </section>;
}

export function CopyText({ value }: { value: string }) {
  const [status, setStatus] = useState('');
  return <div className="flex items-center gap-2"><button className="secondary" onClick={async () => {
    try { await navigator.clipboard.writeText(value); setStatus('Copied.'); }
    catch { setStatus('Clipboard unavailable. Select the text to copy it.'); }
  }}>Copy text</button><output className="eyebrow">{status}</output></div>;
}

export function AssistantWidget({ id }: { id: string }) {
  const [state, action, pending] = useActionState(generate.bind(null, id), {});
  const result = state.result;
  return <section className="panel grid gap-4 p-5">
    <h2 className="font-semibold">Generate assistance</h2>
    <form action={action} className="grid gap-3">
      <label>Task<select name="task">{Object.entries(assistantTasks).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label className="flex items-center gap-2"><input className="w-auto" type="checkbox" name="save" />Save as a draft</label>
      <div><button className="primary" disabled={pending}>{pending ? 'Generating…' : 'Generate'}</button></div>
    </form>
    {state.error && <p className="text-rose-500" role="alert">{state.error}</p>}
    {result && <article className="grid gap-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-800">
      <p className="eyebrow">{providerLabel(result.provider)}{result.saved && ' · Draft saved'}</p>
      {!result.contactAllowed && <p className="text-sm font-medium">Contact permission is missing.</p>}
      {result.draft.subject && <h3 className="font-semibold">{result.draft.subject}</h3>}
      <p className="whitespace-pre-wrap break-words text-sm">{result.draft.body}</p>
      {result.draft.followUpDate && <details><summary className="cursor-pointer text-sm">Create suggested follow-up · {result.draft.followUpDate}</summary><div className="mt-3"><FollowUpForm leads={[{ id, name: 'Selected lead' }]} suggested={{ title: 'Review AI follow-up suggestion', date: result.draft.followUpDate }} /></div></details>}
      <CopyText value={[result.draft.subject, result.draft.body].filter(Boolean).join('\n\n')} />
    </article>}
  </section>;
}

export function ChatWidget({ id, messages }: { id: string; messages: {
  id: string; role: 'user' | 'assistant'; body: string; provider: 'mock' | 'openai' | null;
}[] }) {
  const [notice, action, pending] = useActionState(ask.bind(null, id), '');
  return <section className="panel grid gap-4 p-5"><h2 className="font-semibold">Ask about this lead</h2>
    <div aria-live="polite" className="grid max-h-96 gap-3 overflow-y-auto">
      {!messages.length && <p className="eyebrow">Ask about notes, objections or follow-up timing.</p>}
      {messages.map(item => <article key={item.id} className={item.role === 'user'
        ? 'ml-8 rounded-xl bg-indigo-50 p-3 dark:bg-indigo-950' : 'mr-8 rounded-xl bg-slate-100 p-3 dark:bg-slate-800'}>
        <p className="eyebrow">{item.role === 'user' ? 'You' : providerLabel(item.provider ?? '')}</p>
        <p className="whitespace-pre-wrap break-words text-sm">{item.body}</p>
      </article>)}
    </div>
    <form action={action} className="grid gap-3"><label>Your question<textarea name="question" maxLength={500} required rows={2} /></label>
      <div><button className="primary" disabled={pending}>{pending ? 'Preparing answer…' : 'Ask assistant'}</button></div>
      {notice && <p role="alert" className="text-rose-500">{notice}</p>}
    </form>
  </section>;
}
