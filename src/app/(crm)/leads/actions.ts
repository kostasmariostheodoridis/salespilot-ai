'use server';

import { and, eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { auditLogs, followUps, leadActivities, leadNotes, leads, users } from '@/db/schema';
import { database } from '@/db/server';
import { requireActor } from '@/lib/auth';
import { leadId, leadInput, leadWhere, money, stageInput } from '@/lib/leads';

const invalid = 'Check the form fields and try again.';
const denied = 'This lead is unavailable.';
const duplicate = (error: unknown) => (error as { cause?: { code?: string } })?.cause?.code === '23505';

export async function saveLead(id: string | null, _: string, form: FormData) {
  const actor = await requireActor();
  const input = leadInput.safeParse(Object.fromEntries(form));
  if (!input.success || (id && !leadId.safeParse(id).success)) return invalid;
  const { assignedTo, ...fields } = input.data;
  const db = database();
  let saved: string | undefined;
  try {
    saved = await db.transaction(async (tx) => {
      if (actor.role === 'administrator' && assignedTo) {
        const [rep] = await tx.select({ id: users.id }).from(users)
          .where(and(eq(users.id, assignedTo), eq(users.role, 'representative'))).for('share');
        if (!rep) return undefined;
      }
      const rows = id
        ? await tx.update(leads).set({
          ...fields, ...(actor.role === 'administrator' ? { assignedTo } : {}), updatedAt: new Date(),
        }).where(leadWhere(actor, id)).returning({ id: leads.id })
        : await tx.insert(leads).values({
          ...fields, assignedTo: actor.role === 'administrator' ? assignedTo : actor.id,
        }).returning({ id: leads.id });
      const lead = rows[0];
      if (!lead) return undefined;
      if (id && actor.role === 'administrator') {
        await tx.update(followUps).set({ assignedTo }).where(and(eq(followUps.leadId, id), eq(followUps.status, 'pending')));
      }
      await tx.insert(leadActivities).values({ leadId: lead.id, actorId: actor.id, kind: id ? 'Lead updated' : 'Lead created' });
      return lead.id;
    });
  } catch (error) {
    if (duplicate(error)) return 'This email cannot be used for a new or updated lead.';
    throw error;
  }
  if (!saved) return denied;
  revalidatePath('/', 'layout');
  redirect(`/leads/${saved}`);
}

export async function deleteLead(id: string) {
  const actor = await requireActor();
  if (!leadId.safeParse(id).success) return denied;
  const deleted = await database().transaction(async (tx) => {
    const [row] = await tx.delete(leads).where(leadWhere(actor, id)).returning({ id: leads.id });
    if (!row) return false;
    await tx.insert(auditLogs).values({ actorId: actor.id, action: 'Lead deleted', entityType: 'lead', entityId: id });
    return true;
  });
  if (!deleted) return denied;
  revalidatePath('/', 'layout');
  redirect('/leads');
}

export async function addNote(id: string, _: string, form: FormData) {
  const actor = await requireActor();
  const body = z.string().trim().min(1).max(4000).safeParse(form.get('body'));
  if (!body.success || !leadId.safeParse(id).success) return invalid;
  const saved = await database().transaction(async (tx) => {
    const [row] = await tx.select({ id: leads.id }).from(leads).where(leadWhere(actor, id)).for('update');
    if (!row) return false;
    await tx.insert(leadNotes).values({ leadId: id, authorId: actor.id, body: body.data });
    await tx.insert(leadActivities).values({ leadId: id, actorId: actor.id, kind: 'Note added' });
    return true;
  });
  revalidatePath(`/leads/${id}`);
  return saved ? 'Note saved.' : denied;
}

const transition = z.object({ id: leadId, stage: stageInput, value: money.optional(), reason: z.string().trim().max(240).optional() });

export async function moveLead(id: string, next: string, value?: string, reason?: string) {
  const actor = await requireActor();
  const input = transition.safeParse({ id, stage: next, value, reason });
  if (!input.success) return invalid;
  const { stage } = input.data;
  return database().transaction(async (tx) => {
    const [row] = await tx.select().from(leads).where(leadWhere(actor, id)).for('update');
    if (!row) return denied;
    if (row.stage === stage) return '';
    if (stage === 'won' && value === undefined) return 'Enter the confirmed deal value.';
    const now = new Date();
    await tx.update(leads).set({
      stage, updatedAt: now,
      closedAt: stage === 'won' || stage === 'lost' ? now : null,
      wonValue: stage === 'won' ? value : null,
      lostReason: stage === 'lost' ? input.data.reason || null : null,
      lastContactedAt: stage === 'contacted' ? now : row.lastContactedAt,
    }).where(eq(leads.id, id));
    await tx.insert(leadActivities).values({
      leadId: id, actorId: actor.id, kind: 'Stage changed', details: { from: row.stage, to: stage },
    });
    return '';
  }).then(error => {
    if (!error) revalidatePath('/', 'layout');
    return error;
  });
}

export async function uploadCsv(_: string, form: FormData) {
  const actor = await requireActor();
  if (actor.role !== 'administrator') return 'Administrator access required.';
  const file = form.get('file');
  if (!(file instanceof File) || !file.size || file.size > 256_000) return 'Choose a CSV file up to 256 KB.';
  const { importCsv } = await import('@/lib/csv');
  let rows: ReturnType<typeof importCsv>;
  try {
    rows = importCsv(await file.text());
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    return /^(Use the exact|Import at most|Invalid (lead fields|contact permission))/.test(message)
      ? message : 'The CSV file could not be parsed.';
  }
  if (!rows.length) return 'The CSV file contains no leads.';
  const created = await database().transaction(async tx => {
    const inserted = await tx.insert(leads).values(rows).onConflictDoNothing().returning({ id: leads.id });
    if (inserted.length) await tx.insert(leadActivities).values(inserted.map(lead => ({
      leadId: lead.id, actorId: actor.id, kind: 'Lead imported',
    })));
    return inserted.length;
  });
  revalidatePath('/', 'layout');
  return `Imported ${created} leads. Skipped ${rows.length - created} duplicates.`;
}

export async function manageNote(id: string, noteId: string, _: string, form: FormData) {
  const actor = await requireActor();
  if (!leadId.safeParse(id).success || !leadId.safeParse(noteId).success) return invalid;
  const mode = form.get('noteAction');
  const body = z.string().trim().min(1).max(4000).safeParse(form.get('body'));
  if (mode !== 'delete' && (mode !== 'save' || !body.success)) return invalid;
  const changed = await database().transaction(async tx => {
    const [lead] = await tx.select({ id: leads.id }).from(leads).where(leadWhere(actor, id)).for('update');
    if (!lead) return false;
    const where = and(eq(leadNotes.id, noteId), eq(leadNotes.leadId, id),
      actor.role === 'administrator' ? undefined : eq(leadNotes.authorId, actor.id));
    const rows = mode === 'delete' ? await tx.delete(leadNotes).where(where).returning()
      : await tx.update(leadNotes).set({ body: body.data! }).where(where).returning();
    if (!rows.length) return false;
    await tx.insert(leadActivities).values({ leadId: id, actorId: actor.id, kind: mode === 'delete' ? 'Note deleted' : 'Note updated' });
    return true;
  });
  revalidatePath(`/leads/${id}`);
  return changed ? mode === 'delete' ? 'Note deleted.' : 'Note saved.' : 'This note is unavailable.';
}
