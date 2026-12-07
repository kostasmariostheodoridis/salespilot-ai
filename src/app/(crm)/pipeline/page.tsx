import { desc } from 'drizzle-orm';
import { leads } from '@/db/schema';
import { database } from '@/db/server';
import { leadScope } from '@/lib/access';
import { requireActor } from '@/lib/auth';
import { Board } from './board';

export default async function Pipeline() {
  const actor = await requireActor();
  const rows = await database().select().from(leads).where(leadScope(actor)).orderBy(desc(leads.updatedAt));
  return <div className="grid gap-3">
    <header><p className="eyebrow">Sales workspace</p><h1 className="text-3xl font-semibold">Sales Pipeline</h1></header>
    <p className="eyebrow">Drag a lead to another stage or use its stage selector.</p>
    <Board cards={rows.map(lead => ({
      id: lead.id, name: `${lead.firstName} ${lead.lastName}`, company: lead.company,
      stage: lead.stage, value: lead.stage === 'won' ? lead.wonValue ?? '0' : lead.estimatedValue, priority: lead.priority,
    }))} />
  </div>;
}
