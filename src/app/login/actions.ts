'use server';

import { sql } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { database } from '@/db/server';
import { users } from '@/db/schema';
import { beginSession, consumeLimit, endSession } from '@/lib/auth';
import { verifyPassword } from '@/lib/password';

const credentials = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  password: z.string().min(1).max(128),
});

export async function login(_: string, form: FormData) {
  if (!await consumeLimit('login:organization', 120, 60)) return 'Too many attempts. Try again shortly.';
  const input = credentials.safeParse({ email: form.get('email'), password: form.get('password') });
  if (!input.success) return 'Enter a valid email and password.';
  const { email, password } = input.data;
  if (!await consumeLimit(`login:account:${email}`, 10, 900)) return 'Too many attempts. Try again later.';
  const [user] = await database().select({ id: users.id, hash: users.passwordHash })
    .from(users).where(sql`lower(${users.email}) = ${email}`);
  if (!await verifyPassword(password, user?.hash) || !user) return 'Email or password is incorrect.';
  await beginSession(user.id);
  redirect('/');
}

export async function logout() {
  await endSession();
  redirect('/login');
}
