import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import type { connectDatabase } from '../db/client';
import { automationRules, followUps, leadActivities, leads, notifications } from '../db/schema';

type DB = ReturnType<typeof connectDatabase>['db'];
const day = 86_400_000;

export const rulesCatalog = {
  stale_contact: 'Lead without recent contact',
  proposal_follow_up: 'Proposal without follow-up',
  contract_expiry: 'Approaching contract expiry',
  overdue_task: 'Overdue follow-up notification',
};

export async function runAutomation(db: DB, now = new Date()) {
  return db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(740613001)`);
    const rules = new Map((await tx.select().from(automationRules).where(eq(automationRules.enabled, true))).map(rule => [rule.key, rule.thresholdDays]));
    const work = await tx.select().from(leads)
      .where(and(inArray(leads.stage, ['new', 'contacted', 'qualified', 'proposal_sent', 'negotiation']),
        eq(leads.contactAllowed, true))).orderBy(leads.id).for('update');
    let created = 0;
    let notified = 0;
    const alert = async (userId: string, followUpId: string, kind: string) => {
      const rows = await tx.insert(notifications).values({ userId, followUpId, kind }).onConflictDoNothing().returning();
      notified += rows.length;
    };
    for (const lead of work) {
      if (!lead.assignedTo) continue;
      const assignedTo = lead.assignedTo;
      const add = async (title: string, trigger: string) => {
        const [task] = await tx.insert(followUps).values({
          leadId: lead.id, assignedTo, title, dueAt: new Date(+now + day),
          priority: lead.priority, deduplicationKey: `${lead.id}:${trigger}`,
        }).onConflictDoNothing().returning({ id: followUps.id });
        if (!task) return;
        created++;
        await tx.insert(leadActivities).values({ leadId: lead.id, kind: 'Automated follow-up created' });
        await alert(assignedTo, task.id, 'Follow-up assigned');
      };
      const lastContact = lead.lastContactedAt ?? lead.createdAt;
      if (rules.has('stale_contact') && +now - +lastContact >= rules.get('stale_contact')! * day) {
        await add('Review outreach gap', `stale:${+lastContact}`);
      }
      if (lead.stage === 'proposal_sent' && rules.has('proposal_follow_up')) {
        const [proposal] = await tx.select({ createdAt: leadActivities.createdAt }).from(leadActivities)
          .where(and(eq(leadActivities.leadId, lead.id), sql`${leadActivities.details}->>'to' = 'proposal_sent'`))
          .orderBy(desc(leadActivities.createdAt)).limit(1);
        const sentAt = proposal?.createdAt ?? lead.updatedAt;
        if (+now - +sentAt >= rules.get('proposal_follow_up')! * day) {
          const [existing] = await tx.select({ id: followUps.id }).from(followUps)
            .where(and(eq(followUps.leadId, lead.id), sql`${followUps.createdAt} >= ${sentAt.toISOString()} AND ${followUps.status} <> 'cancelled'`)).limit(1);
          if (!existing) await add('Follow up on the proposal', `proposal:${+sentAt}`);
        }
      }
      if (lead.contractExpiresOn && rules.has('contract_expiry')) {
        const remaining = Date.parse(lead.contractExpiresOn) - Date.parse(now.toISOString().slice(0, 10));
        if (remaining >= 0 && remaining <= rules.get('contract_expiry')! * day) await add('Review approaching renewal', `expiry:${lead.contractExpiresOn}`);
      }
    }
    const grace = rules.get('overdue_task');
    if (grace !== undefined) {
      const overdue = await tx.select({ id: followUps.id, assignedTo: followUps.assignedTo }).from(followUps)
        .innerJoin(leads, eq(leads.id, followUps.leadId)).where(and(eq(followUps.status, 'pending'),
          sql`${followUps.assignedTo} = ${leads.assignedTo} AND ${followUps.dueAt} <= ${new Date(+now - (grace - 1) * day).toISOString()}`));
      for (const task of overdue) if (task.assignedTo) await alert(task.assignedTo, task.id, 'Follow-up overdue');
    }
    return { created, notified };
  });
}
