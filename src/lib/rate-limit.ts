import { createHash } from 'node:crypto';
import { lt, sql } from 'drizzle-orm';
import type { connectDatabase } from '../db/client';
import { requestLimits } from '../db/schema';

type DB = ReturnType<typeof connectDatabase>['db'];

export const digest = (value: string) => createHash('sha256').update(value).digest('hex');

export async function takeLimit(db: DB, key: string, maximum: number, windowSeconds: number, prune = false) {
  const id = digest(key);
  const expiresAt = new Date(Date.now() + windowSeconds * 1000);
  const [row] = await db.insert(requestLimits).values({ key: id, count: 1, expiresAt })
    .onConflictDoUpdate({
      target: requestLimits.key,
      set: {
        count: sql`CASE WHEN ${requestLimits.expiresAt} <= now() THEN 1 ELSE least(${requestLimits.count}, ${maximum}) + 1 END`,
        expiresAt: sql`CASE WHEN ${requestLimits.expiresAt} <= now() THEN excluded.expires_at ELSE ${requestLimits.expiresAt} END`,
      },
    }).returning({ count: requestLimits.count });
  if (prune && row.count === 1) await db.delete(requestLimits).where(lt(requestLimits.expiresAt, new Date()));
  return row.count <= maximum;
}
