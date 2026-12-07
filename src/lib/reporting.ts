import 'server-only';
import { and, desc, eq, getTableColumns, gte, lt, or } from 'drizzle-orm';
import { aiAnalyses, followUps, leadActivities, leads, users } from '@/db/schema';
import { database } from '@/db/server';
import { leadScope, type Actor } from './access';

export async function reporting(actor: Actor, start?: Date, end?: Date) {
  const db = database();
  const scope = leadScope(actor);
  const taskScope = actor.role === 'administrator' ? undefined : eq(followUps.assignedTo, actor.id);
  return Promise.all([
    db.select({ ...getTableColumns(leads), owner: users.displayName }).from(leads)
      .leftJoin(users, eq(users.id, leads.assignedTo))
      .where(and(scope, start ? gte(leads.createdAt, start) : undefined, end ? lt(leads.createdAt, end) : undefined)),
    db.select({ task: followUps, lead: leads.company }).from(followUps).innerJoin(leads, eq(leads.id, followUps.leadId))
      .where(and(scope, taskScope, start ? gte(followUps.dueAt, start) : undefined, end ? lt(followUps.dueAt, end) : undefined))
      .orderBy(followUps.dueAt),
    db.select({ event: leadActivities, company: leads.company, firstName: leads.firstName, lastName: leads.lastName })
      .from(leadActivities).innerJoin(leads, eq(leads.id, leadActivities.leadId)).where(scope).orderBy(desc(leadActivities.createdAt)).limit(50),
    db.select({ analysis: aiAnalyses, firstName: leads.firstName, lastName: leads.lastName }).from(aiAnalyses)
      .innerJoin(leads, eq(leads.id, aiAnalyses.leadId)).where(scope).orderBy(desc(aiAnalyses.createdAt)).limit(5),
    db.select({ date: leads.closedAt, value: leads.wonValue }).from(leads)
      .where(and(scope, eq(leads.stage, 'won'), start ? gte(leads.closedAt, start) : undefined, end ? lt(leads.closedAt, end) : undefined)),
  ]);
}

export async function inbox(actor: Actor) {
  const { notifications } = await import('@/db/schema');
  return database().select({ id: notifications.id, kind: notifications.kind, title: followUps.title })
    .from(notifications).innerJoin(followUps, eq(followUps.id, notifications.followUpId))
    .innerJoin(leads, eq(leads.id, followUps.leadId))
    .where(and(eq(notifications.userId, actor.id), leadScope(actor),
      or(eq(followUps.assignedTo, actor.id), actor.role === 'administrator' ? eq(notifications.userId, actor.id) : undefined)))
    .orderBy(desc(notifications.createdAt)).limit(10);
}
