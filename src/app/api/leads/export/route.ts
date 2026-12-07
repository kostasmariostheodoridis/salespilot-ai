import { leads } from '@/db/schema';
import { database } from '@/db/server';
import { leadScope } from '@/lib/access';
import { currentActor } from '@/lib/auth';
import { exportCsv } from '@/lib/csv';

export async function GET() {
  const actor = await currentActor();
  if (!actor) return new Response('Unauthorized', { status: 401 });
  const rows = await database().select().from(leads).where(leadScope(actor)).orderBy(leads.id);
  return new Response(exportCsv(rows), { headers: {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="salespilot-leads.csv"',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  } });
}
