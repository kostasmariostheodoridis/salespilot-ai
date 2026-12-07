import { eq } from 'drizzle-orm';
import { leads, users } from '@/db/schema';

export type Actor = Pick<typeof users.$inferSelect, 'id' | 'displayName' | 'role'>;

export function leadScope(actor: Actor) {
  return actor.role === 'administrator' ? undefined : eq(leads.assignedTo, actor.id);
}
