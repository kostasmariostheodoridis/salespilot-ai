import 'server-only';
import { randomBytes } from 'node:crypto';
import { and, eq, gt, lt } from 'drizzle-orm';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { database } from '@/db/server';
import { sessions, users } from '@/db/schema';

import { digest, takeLimit } from './rate-limit';

const cookieName = 'salespilot-session';
const lifetime = 8 * 60 * 60;
export function consumeLimit(key: string, maximum: number, windowSeconds: number) {
  return takeLimit(database(), key, maximum, windowSeconds, key === 'login:organization');
}

export const currentActor = cache(async () => {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const [actor] = await database().select({
    id: users.id, displayName: users.displayName, role: users.role,
  }).from(sessions).innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, digest(token)), gt(sessions.expiresAt, new Date())));
  return actor ?? null;
});

export async function requireActor() {
  const actor = await currentActor();
  if (!actor) redirect('/login');
  return actor;
}

export async function beginSession(userId: string) {
  const jar = await cookies();
  const token = randomBytes(32).toString('hex');
  const previous = jar.get(cookieName)?.value;
  const now = new Date();
  await database().transaction(async (tx) => {
    if (previous) await tx.delete(sessions).where(eq(sessions.tokenHash, digest(previous)));
    await tx.delete(sessions).where(lt(sessions.expiresAt, now));
    await tx.insert(sessions).values({ tokenHash: digest(token), userId, expiresAt: new Date(+now + lifetime * 1000) });
  });
  jar.set(cookieName, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: lifetime });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (token) await database().delete(sessions).where(eq(sessions.tokenHash, digest(token)));
  jar.delete(cookieName);
}
