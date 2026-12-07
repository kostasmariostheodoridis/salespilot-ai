'use client';

import { useActionState } from 'react';
import { changeFollowUp, createFollowUp, runRules, updateRule } from './actions';

export function FollowUpForm({ leads, suggested }: {
  leads: { id: string; name: string }[];
  suggested?: { title: string; date: string };
}) {
  const [notice, action, pending] = useActionState(createFollowUp, '');
  return <form action={action} className="grid gap-3">
    {leads.length === 1 ? <input type="hidden" name="lead" value={leads[0].id} /> :
      <label>Lead<select name="lead" required>{leads.map(lead => <option key={lead.id} value={lead.id}>{lead.name}</option>)}</select></label>}
    <label>Task title<input name="title" defaultValue={suggested?.title} required maxLength={160} /></label>
    <div className="grid gap-3 sm:grid-cols-2"><label>Due date (UTC)<input type="date" name="date" defaultValue={suggested?.date} required /></label>
      <label>Priority<select name="priority" defaultValue="medium"><option>low</option><option>medium</option><option>high</option><option>hot</option></select></label></div>
    <div><button className="primary" disabled={pending || !leads.length}>Create follow-up</button></div>
    {notice && <output>{notice}</output>}
  </form>;
}

export function TaskActions({ id }: { id: string }) {
  const [notice, action, pending] = useActionState(async (_: string, form: FormData) =>
    changeFollowUp(id, form.get('next') === 'completed' ? 'completed' : 'cancelled'), '');
  return <form action={action} className="flex flex-wrap gap-2">
    <button className="secondary" name="next" value="completed" disabled={pending}>Complete</button>
    <button className="secondary" name="next" value="cancelled" disabled={pending}>Cancel</button>
    {notice && <output>{notice}</output>}
  </form>;
}

export function RunRules() {
  const [notice, action, pending] = useActionState(runRules, '');
  return <form action={action} className="grid gap-2"><div><button className="secondary" disabled={pending}>Run automation</button></div>{notice && <output>{notice}</output>}</form>;
}

export function RuleForm({ rule, label }: { rule: { key: string; enabled: boolean; thresholdDays: number }; label: string }) {
  const [notice, action, pending] = useActionState(updateRule, '');
  return <form action={action} className="panel grid gap-3 p-5">
    <h2 className="font-semibold">{label}</h2><input name="key" type="hidden" value={rule.key} />
    <label>Threshold in days<input type="number" name="days" min={1} max={365} defaultValue={rule.thresholdDays} required /></label>
    <label className="flex items-center gap-2"><input className="w-auto" name="enabled" type="checkbox" defaultChecked={rule.enabled} />Enabled</label>
    <div><button className="secondary" disabled={pending}>Save rule</button></div>{notice && <output>{notice}</output>}
  </form>;
}
