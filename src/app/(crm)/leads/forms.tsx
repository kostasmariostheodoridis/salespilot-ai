'use client';

import { useActionState, useState } from 'react';
import type { leads } from '@/db/schema';
import { addNote, deleteLead, manageNote, saveLead, uploadCsv } from './actions';

type Lead = typeof leads.$inferSelect;
type Representative = { id: string; displayName: string };
const inputs = [
  ['firstName', 'First name', 'text', true], ['lastName', 'Last name', 'text', true],
  ['email', 'Email', 'email', true], ['phone', 'Phone', 'tel', false],
  ['company', 'Company', 'text', false], ['source', 'Lead source', 'text', true],
  ['estimatedValue', 'Estimated deal value (EUR)', 'number', true],
  ['energyProvider', 'Current energy provider', 'text', false],
  ['contractExpiresOn', 'Contract expiration', 'date', false],
  ['monthlyEnergyCost', 'Monthly energy cost (EUR)', 'number', false],
] as const;

export function LeadForm({ lead, representatives }: { lead?: Lead; representatives?: Representative[] }) {
  const [message, action, pending] = useActionState(saveLead.bind(null, lead?.id ?? null), '');
  return <form action={action} className="panel grid gap-4 p-5 sm:grid-cols-2">
    {inputs.map(([name, label, type, required]) => <label key={name}>{label}<input
      name={name} type={type} required={required} min={type === 'number' ? 0 : undefined}
      step={type === 'number' ? '0.01' : undefined}
      defaultValue={lead?.[name] ?? (name === 'estimatedValue' ? '0' : '')} /></label>)}
    <label>Priority<select name="priority" defaultValue={lead?.priority ?? 'medium'}>
      {['low', 'medium', 'high', 'hot'].map(value => <option key={value} value={value}>{value}</option>)}
    </select></label>
    {representatives ? <label>Assigned representative<select name="assignedTo" defaultValue={lead?.assignedTo ?? ''}>
      <option value="">Unassigned</option>{representatives.map(rep => <option key={rep.id} value={rep.id}>{rep.displayName}</option>)}
    </select></label> : <input name="assignedTo" value="" type="hidden" />}
    <label className="flex items-center gap-2"><input className="w-auto" name="contactAllowed" type="checkbox" defaultChecked={lead?.contactAllowed} /> Permission to contact</label>
    {message && <p className="text-rose-500 sm:col-span-2" role="alert">{message}</p>}
    <div className="sm:col-span-2"><button className="primary" disabled={pending}>{pending ? 'Saving…' : lead ? 'Save changes' : 'Create lead'}</button></div>
  </form>;
}

export function NoteForm({ id }: { id: string }) {
  const [message, action, pending] = useActionState(addNote.bind(null, id), '');
  return <form action={action} className="grid gap-3">
    <label>Add a note<textarea required name="body" maxLength={4000} rows={3} /></label>
    <div><button className="secondary" disabled={pending}>Save note</button></div>
    {message && <output>{message}</output>}
  </form>;
}

export function DeleteLead({ id }: { id: string }) {
  const [confirming, setConfirming] = useState(false);
  const [message, action, pending] = useActionState(deleteLead.bind(null, id), '');
  return confirming ? <form action={action} className="panel grid gap-3 p-4" role="alert">
    <p>Delete this lead and its associated notes, tasks, and AI records?</p>
    <div className="flex gap-2">
      <button className="secondary" type="button" onClick={() => setConfirming(false)}>Cancel</button>
      <button className="rounded-lg bg-rose-700 px-3 py-2 text-sm text-white" disabled={pending}>Confirm deletion</button>
    </div>{message && <p>{message}</p>}
  </form> : <button className="secondary text-rose-600" onClick={() => setConfirming(true)}>Delete lead</button>;
}

export function CsvImport() {
  const [notice, action, pending] = useActionState(uploadCsv, '');
  return <details><summary className="secondary cursor-pointer">Import CSV</summary>
    <form action={action} className="panel mt-3 grid gap-3 p-4">
      <p className="eyebrow">Use the exported columns. Imported leads start unassigned and in New.</p>
      <label>Lead CSV<input name="file" type="file" accept=".csv,text/csv" required /></label>
      <div><button className="primary" disabled={pending}>Upload CSV</button></div>
      {notice && <output>{notice}</output>}
    </form>
  </details>;
}

export function EditNote({ id, noteId, body }: { id: string; noteId: string; body: string }) {
  const [status, action, pending] = useActionState(manageNote.bind(null, id, noteId), '');
  const [confirm, setConfirm] = useState(false);
  return <details className="mt-2"><summary className="eyebrow cursor-pointer">Manage note</summary>
    <form action={action} className="mt-2 grid gap-2">
      <label>Edit note<textarea name="body" maxLength={4000} defaultValue={body} rows={3} /></label>
      <div className="flex flex-wrap gap-2">
        <button className="secondary" name="noteAction" value="save" disabled={pending}>Save edit</button>
        {confirm ? <button className="secondary text-rose-600" name="noteAction" value="delete" disabled={pending}>Confirm note deletion</button>
          : <button className="secondary" type="button" onClick={() => setConfirm(true)}>Delete note</button>}
      </div>
      {status && <output>{status}</output>}
    </form>
  </details>;
}
