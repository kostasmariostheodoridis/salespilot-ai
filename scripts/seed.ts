import { loadEnvConfig } from '@next/env';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { z } from 'zod';
import { connectDatabase } from '../src/db/client';
import { aiAnalyses, automationRules, followUps, leadActivities, leadNotes, leads, priorities, stages, users } from '../src/db/schema';
import { hashPassword } from '../src/lib/password';

const directory = resolve(process.env.DEMO_CREDENTIAL_DIR ?? '.local');
const accountNames = ['Avery Veylan', 'Mira Solmere', 'Rowan Caelwick', 'Tessa Brindleford'];
const accounts = ['admin', 'mira', 'rowan', 'tessa'];
const path = resolve(directory, 'demo-credentials.json');
const credentials = z.array(z.object({ email: z.email(), password: z.string().regex(/^[A-Za-z0-9_-]{32}$/) })).length(4);
const firstNames = ['Elowen', 'Darien', 'Vessa', 'Nolin', 'Isla', 'Auren', 'Kaia', 'Maren', 'Sorrel', 'Evren'];
const surnames = ['Alderwick', 'Oakenmere', 'Valecroft', 'Thistledale', 'Ashbourne', 'Brambleton'];
const sectors = ['Bakery', 'Print Studio', 'Fabrication', 'Garden Centre', 'Cold Storage', 'Hospitality'];
const sources = ['Referral', 'Website', 'Trade event', 'Partner', 'Outbound'];
const fixtureId = (group: number, index: number) => `59c8ed${String(group).padStart(2, '0')}-432e-4607-928b-${String(index).padStart(12, '0')}`;

async function init() {
  loadEnvConfig(process.cwd());
  const { db, pool } = connectDatabase(process.env.DATABASE_URL);
  try {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    try {
      await writeFile(path, JSON.stringify(accounts.map(name => ({
        email: `${name}@salespilot.example.test`, password: randomBytes(24).toString('base64url'),
      })), null, 2) + '\n', { mode: 0o600, flag: 'wx' });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    }
    const logins = credentials.parse(JSON.parse(await readFile(path, 'utf8')));
    const demoUsers = await Promise.all(logins.map(async (login, index) => {
      if (login.email !== `${accounts[index]}@salespilot.example.test`) throw new Error('Unexpected demo account in credentials file.');
      return {
        id: fixtureId(1, index), email: login.email, passwordHash: await hashPassword(login.password),
        displayName: accountNames[index], role: index === 0 ? 'administrator' as const : 'representative' as const,
      };
    }));
    const now = new Date();
    const day = (offset: number) => new Date(+now + offset * 86_400_000);
    await db.transaction(async (tx) => {
      await tx.insert(users).values(demoUsers).onConflictDoNothing({ target: users.id });
      await tx.insert(automationRules).values([
        { key: 'stale_contact', thresholdDays: 10 }, { key: 'proposal_follow_up', thresholdDays: 4 },
        { key: 'contract_expiry', thresholdDays: 30 }, { key: 'overdue_task', thresholdDays: 1 },
      ]).onConflictDoNothing();
      for (let i = 0; i < 60; i++) {
        const stage = stages.enumValues[i % stages.enumValues.length];
        const assignedTo = demoUsers[1 + i % 3].id;
        const id = fixtureId(2, i);
        const createdAt = day(-5 - (i * 3) % 120);
        const [created] = await tx.insert(leads).values({
          id, firstName: firstNames[i % 10], lastName: surnames[Math.floor(i / 10)], assignedTo, stage,
          company: `${surnames[Math.floor(i / 10)]} ${sectors[i % sectors.length]} ${firstNames[i % 10]}`,
          email: `buyer-${i + 1}@evermere.example.test`, source: sources[i % sources.length],
          estimatedValue: String(800 + (i * 331) % 11000), priority: priorities.enumValues[(i * 3) % 4],
          wonValue: stage === 'won' ? String(750 + (i * 317) % 10000) : null,
          lostReason: stage === 'lost' ? ['Renewed with incumbent', 'Budget deferred', 'Timing mismatch'][i % 3] : null,
          closedAt: stage === 'won' || stage === 'lost' ? day(-i % 4) : null,
          contactAllowed: i % 8 !== 0, lastContactedAt: stage === 'new' ? null : day(-i % 14),
          contractExpiresOn: day(i * 3 - 10).toISOString().slice(0, 10),
          energyProvider: i % 3 === 0 ? null : 'Northglade Energy',
          monthlyEnergyCost: i % 5 ? String(250 + i * 41) : null,
          createdAt,
        }).onConflictDoNothing({ target: leads.id }).returning({ id: leads.id });
        if (!created) continue;
        await tx.insert(leadNotes).values({
          leadId: id, authorId: assignedTo,
          body: ['Operations requested a review of renewal timings and contract flexibility.', 'Buyer wants to compare terms with an incumbent renewal. Confirm decision date.', 'Finance asked for a callback after the next utility statement.', 'Confirm procurement owner before preparing an offer.'][i % 4],
          createdAt,
        });
        await tx.insert(leadActivities).values({ leadId: id, actorId: assignedTo, kind: 'Lead created', createdAt });
        if (stage !== 'new') await tx.insert(leadActivities).values({
          leadId: id, actorId: assignedTo, kind: 'Stage changed', details: { from: 'new', to: stage }, createdAt: new Date(+createdAt + 3_600_000),
        });
        if (i % 2 === 0) await tx.insert(followUps).values({
          leadId: id, assignedTo, title: 'Review renewal timeline', dueAt: day(i % 12 - 5),
          status: i % 6 === 0 ? 'completed' : 'pending', completedAt: i % 6 === 0 ? day(-1) : null,
        });
        if (i % 5 === 0) await tx.insert(aiAnalyses).values({
          leadId: id, requestedBy: assignedTo, provider: 'mock', score: 55 + i % 30, priority: 'medium',
          result: { score: 55 + i % 30, priority: 'medium', summary: 'Review the renewal timing and purchasing process.',
            positiveSignals: ['Renewal opportunity'], missingInformation: ['Decision timeline'],
            potentialObjections: ['Incumbent agreement'], nextAction: 'Confirm the contract renewal date.',
            followUpDate: day(5).toISOString().slice(0, 10) },
        });
      }
    });
    console.log(`Demo initialized. Read local sign-in details in ${path}.`);
  } finally {
    await pool.end();
  }
}

init().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Demo initialization failed.');
  process.exitCode = 1;
});
