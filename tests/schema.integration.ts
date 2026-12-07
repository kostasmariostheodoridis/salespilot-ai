import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { loadEnvConfig } from '@next/env';
import { eq, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { digest, takeLimit } from '../src/lib/rate-limit';
import { runAutomation } from '../src/lib/automation';
import { connectDatabase } from '../src/db/client';
import { automationRules, followUps, leads, notifications, requestLimits, users } from '../src/db/schema';

test('initial migration and CRM invariants on isolated PostgreSQL', async (t) => {
  loadEnvConfig(process.cwd());
  const name = `salespilot_test_${randomUUID().replaceAll('-', '')}`;
  const source = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  const admin = connectDatabase(source);
  const url = new URL(source!);
  url.pathname = name;
  try {
    await admin.pool.query(`CREATE DATABASE "${name}"`);
    const { db, pool } = connectDatabase(url.href);
    try {
      await migrate(db, { migrationsFolder: 'drizzle' });
      await migrate(db, { migrationsFolder: 'drizzle' });
      const lead = { firstName: 'Demo', lastName: 'Buyer', source: 'Referral', email: 'buyer@example.test' };

      await t.test('uses UTC and PostgreSQL 18', async () => {
        const { rows } = await db.execute(sql`
          SELECT current_setting('TimeZone') AS timezone,
                 current_setting('server_version_num')::int AS version
        `);
        assert.equal(rows[0].timezone, 'UTC');
        assert.equal(Math.floor(Number(rows[0].version) / 10000), 18);
      });

      await t.test('enforces relationships, case-insensitive uniqueness, and deal state', async () => {
        const [rep] = await db.insert(users).values({
          email: 'rep@example.test', displayName: 'Demo Rep', role: 'representative', passwordHash: 'unused-fixture',
        }).returning();
        const [created] = await db.insert(leads).values({ ...lead, assignedTo: rep.id }).returning();
        const rejectsCode = (code: string) => (error: unknown) =>
          error instanceof Error && (error.cause as { code?: string } | undefined)?.code === code;
        await assert.rejects(db.insert(leads).values({ ...lead, email: lead.email.toUpperCase() }), rejectsCode('23505'));
        await assert.rejects(db.insert(leads).values({
          ...lead, email: 'other@example.test', assignedTo: randomUUID(),
        }), rejectsCode('23503'));
        await assert.rejects(db.update(leads).set({ stage: 'won' }).where(eq(leads.id, created.id)), rejectsCode('23514'));
        await db.update(leads).set({ stage: 'won', closedAt: new Date(), wonValue: '230.50' }).where(eq(leads.id, created.id));
        const firstTask = await db.insert(followUps).values({
          leadId: created.id, title: 'Review', dueAt: new Date(), deduplicationKey: 'fixture',
        }).returning();
        const duplicate = await db.insert(followUps).values({
          leadId: created.id, title: 'Review', dueAt: new Date(), deduplicationKey: 'fixture',
        }).onConflictDoNothing().returning();
        assert.equal(firstTask.length, 1);
        assert.equal(duplicate.length, 0);
      });

      await t.test('deduplicates concurrent automation runs and creates actual notifications', async () => {
        const [rep] = await db.select().from(users);
        await db.insert(leads).values({
          ...lead, email: 'automation@example.test', assignedTo: rep.id, contactAllowed: true,
          createdAt: new Date('2026-10-01T00:00:00Z'),
        });
        await db.insert(automationRules).values({ key: 'stale_contact', thresholdDays: 10 });
        const now = new Date('2026-12-07T00:00:00Z');
        const result = await Promise.all([runAutomation(db, now), runAutomation(db, now)]);
        assert.equal(result.reduce((sum, item) => sum + item.created, 0), 1);
        assert.equal(result.reduce((sum, item) => sum + item.notified, 0), 1);
        assert.equal((await db.select().from(notifications)).length, 1);
      });

      await t.test('enforces atomic throttling and resets expired windows', async () => {
        const key = 'fixture-rate-limit';
        const allowed = await Promise.all(Array.from({ length: 10 }, () => takeLimit(db, key, 3, 60)));
        assert.equal(allowed.filter(Boolean).length, 3);
        await db.update(requestLimits).set({ expiresAt: new Date(0) }).where(eq(requestLimits.key, digest(key)));
        assert.equal(await takeLimit(db, key, 3, 60), true);
      });

      await t.test('rolls back a failed multi-step operation', async () => {
        const email = 'rollback@example.test';
        await assert.rejects(db.transaction(async (tx) => {
          await tx.insert(leads).values({ ...lead, email });
          throw new Error('rollback fixture');
        }), /rollback fixture/);
        assert.deepEqual(await db.select().from(leads).where(eq(leads.email, email)), []);
      });
    } finally {
      await pool.end();
      await admin.pool.query(`DROP DATABASE "${name}"`);
    }
  } finally {
    await admin.pool.end();
  }
});
