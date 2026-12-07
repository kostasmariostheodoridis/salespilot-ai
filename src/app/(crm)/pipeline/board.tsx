'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { stageLabels } from '@/lib/stages';
import { moveLead } from '../leads/actions';

type Stage = keyof typeof stageLabels;
type Card = { id: string; name: string; company: string | null; stage: Stage; priority: string; value: string };

export function Board({ cards }: { cards: Card[] }) {
  const [pending, start] = useTransition();
  const [notice, setNotice] = useState('');
  const [closing, setClosing] = useState<{ id: string; stage: 'won' | 'lost' } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);

  function save(id: string, stage: Stage, value?: string, reason?: string) {
    setNotice('');
    start(async () => {
      try {
        const error = await moveLead(id, stage, value, reason);
        setNotice(error || 'Lead moved.');
        if (!error) setClosing(null);
      } catch {
        setNotice('Could not move the lead. Try again.');
      }
    });
  }

  function request(id: string, stage: Stage) {
    if (pending || cards.find(card => card.id === id)?.stage === stage) return;
    if (stage === 'won' || stage === 'lost') setClosing({ id, stage });
    else save(id, stage);
  }

  return <>
    <output className="min-h-6 text-sm">{notice}</output>
    {closing && <form className="panel mb-4 flex flex-wrap items-end gap-3 p-4" onSubmit={(event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      save(closing.id, closing.stage, closing.stage === 'won' ? String(form.get('value')) : undefined,
        closing.stage === 'lost' ? String(form.get('reason') ?? '') : undefined);
    }}>
      {closing.stage === 'won' ? <label>Confirmed deal value (EUR)<input type="number" name="value" min="0" step="0.01" required /></label>
        : <label>Reason for loss<input name="reason" maxLength={240} /></label>}
      <button className="primary" disabled={pending}>Confirm {stageLabels[closing.stage]}</button>
      <button className="secondary" type="button" onClick={() => setClosing(null)} disabled={pending}>Cancel</button>
    </form>}
    <div className="flex items-start gap-3 overflow-x-auto pb-5" aria-label="Sales pipeline">
      {(Object.keys(stageLabels) as Stage[]).map(stage => {
        const column = cards.filter(card => card.stage === stage);
        return <section className="w-[226px] shrink-0 rounded-2xl bg-slate-100 p-3 dark:bg-slate-900/70" key={stage}
          onDragOver={event => { if (dragging) event.preventDefault(); }}
          onDrop={event => { event.preventDefault(); if (dragging) request(dragging, stage); setDragging(null); }}>
          <h2 className="mb-3 flex justify-between text-sm font-semibold">{stageLabels[stage]}<span className="eyebrow">{column.length}</span></h2>
          <div className="space-y-2">
            {column.map(card => <div key={card.id} draggable={!pending} onDragEnd={() => setDragging(null)}
              onDragStart={event => { event.dataTransfer.setData('text/plain', card.id); setDragging(card.id); }}
              className="panel space-y-2 p-3">
              <Link className="text-sm font-semibold hover:underline" href={`/leads/${card.id}`}>{card.name}</Link>
              <p className="eyebrow truncate">{card.company ?? 'Individual'}</p>
              <div className="flex justify-between text-xs"><span className="capitalize">{card.priority}</span><span>€{card.value}</span></div>
              <label className="text-xs">Move stage<select value={card.stage} disabled={pending} onChange={event => request(card.id, event.currentTarget.value as Stage)}>
                {Object.entries(stageLabels).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
              </select></label>
            </div>)}
            {!column.length && <p className="eyebrow py-6 text-center">No leads</p>}
          </div>
        </section>;
      })}
    </div>
  </>;
}
