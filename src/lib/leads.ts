import 'server-only';
import { and, eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { leads } from '@/db/schema';
import { database } from '@/db/server';
import { leadId } from './lead-validation';
import { leadScope, type Actor } from './access';

export { stageLabels } from './stages';

export { leadId, leadInput, money, stageInput } from './lead-validation';

export function leadWhere(actor: Actor, id: string) {
  return and(eq(leads.id, id), leadScope(actor));
}

export async function visibleLead(actor: Actor, id: string) {
  if (!leadId.safeParse(id).success) notFound();
  const [lead] = await database().select().from(leads).where(leadWhere(actor, id));
  if (!lead) notFound();
  return lead;
}
