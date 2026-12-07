'use server';

import { and, eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { automationRules, followUps, leadActivities, leads, priorities, notifications } from '@/db/schema';
import { database } from '@/db/server';
import { leadScope } from '@/lib/access';
import { requireActor } from '@/lib/auth';
import { rulesCatalog, runAutomation } from '@/lib/automation';
import { leadId, leadWhere } from '@/lib/leads';

const input = z.object({
  lead: leadId, title: z.string().trim().min(1).max(160), date: z.iso.date(), priority: z.enum(priorities.enumValues),
});

export async function createFollowUp(_: string, form: FormData) {
  const actor = await requireActor();
  const task = input.safeParse(Object.fromEntries(form));
  if (!task.success) return 'Check the title, due date, and priority.';
  const data = task.data;
  const saved = await database().transaction(async tx => {
    const [lead] = await tx.select({ id: leads.id, assignedTo: leads.assignedTo }).from(leads)
      .where(leadWhere(actor, data.lead)).for('update');
    if (!lead) return false;
    const [created] = await tx.insert(followUps).values({
      leadId: lead.id, assignedTo: lead.assignedTo, title: data.title, priority: data.priority,
      dueAt: new Date(`${data.date}T12:00:00.000Z`),
    }).returning();
    await tx.insert(leadActivities).values({ leadId: lead.id, actorId: actor.id, kind: 'Follow-up created' });
    if (lead.assignedTo) await tx.insert(notifications).values({
      userId: lead.assignedTo, followUpId: created.id, kind: 'Follow-up assigned',
    }).onConflictDoNothing();
    return true;
  });
  if (!saved) return 'This lead is unavailable.';
  revalidatePath('/', 'layout');
  return 'Follow-up created.';
}

export async function changeFollowUp(id: string, next: 'completed' | 'cancelled') {
  const actor = await requireActor();
  if (!leadId.safeParse(id).success || !['completed', 'cancelled'].includes(next)) return 'Invalid follow-up.';
  const changed = await database().transaction(async tx => {
    const [task] = await tx.select({ leadId: leads.id }).from(followUps)
      .innerJoin(leads, eq(leads.id, followUps.leadId))
      .where(and(eq(followUps.id, id), leadScope(actor), actor.role === 'administrator' ? undefined : eq(followUps.assignedTo, actor.id)))
      .for('update', { of: [leads, followUps] });
    if (!task) return false;
    const rows = await tx.update(followUps).set({ status: next, completedAt: next === 'completed' ? new Date() : null })
      .where(and(eq(followUps.id, id), eq(followUps.status, 'pending'))).returning();
    if (!rows.length) return false;
    await tx.insert(leadActivities).values({ leadId: task.leadId, actorId: actor.id, kind: `Follow-up ${next}` });
    return true;
  });
  if (!changed) return 'This pending follow-up is unavailable.';
  revalidatePath('/', 'layout');
  return '';
}

export async function runRules() {
  const actor = await requireActor();
  if (actor.role !== 'administrator') return 'Administrator access required.';
  const result = await runAutomation(database());
  revalidatePath('/', 'layout');
  return `Created ${result.created} follow-ups and ${result.notified} notifications.`;
}

export async function updateRule(_: string, form: FormData) {
  const actor = await requireActor();
  if (actor.role !== 'administrator') return 'Administrator access required.';
  const key = form.get('key');
  const days = z.coerce.number().int().min(1).max(365).safeParse(form.get('days'));
  if (typeof key !== 'string' || !Object.hasOwn(rulesCatalog, key) || !days.success) return 'Enter a threshold from 1 to 365 days.';
  const rule = { key, enabled: form.get('enabled') === 'on', thresholdDays: days.data };
  await database().insert(automationRules).values(rule).onConflictDoUpdate({ target: automationRules.key, set: rule });
  revalidatePath('/', 'layout');
  return 'Rule saved.';
}
