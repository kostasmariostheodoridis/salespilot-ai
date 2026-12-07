import { describe, expect, it } from 'vitest';
import { csvFields, exportCsv, importCsv } from '../src/lib/csv';
import { summarize } from '../src/lib/metrics';
import { hashPassword, verifyPassword } from '../src/lib/password';

describe('CRM business services', () => {
  it('salts scrypt hashes and rejects missing or invalid credentials', async () => {
    const password = 'example offline test password';
    const hash = await hashPassword(password);
    expect(await hashPassword(password)).not.toBe(hash);
    expect(await verifyPassword(password, hash)).toBe(true);
    expect(await verifyPassword('incorrect', hash)).toBe(false);
    expect(await verifyPassword(password)).toBe(false);
    expect(await verifyPassword(password, 'malformed')).toBe(false);
  });

  it('keeps projected value separate from recorded revenue and calculates overdue rates', () => {
    const createdAt = new Date('2026-12-01T00:00:00Z');
    const now = new Date('2026-12-07T00:00:00Z');
    const deal = { stage: 'new', priority: 'hot', estimatedValue: '50.23', wonValue: null, createdAt, closedAt: null, source: 'Referral', owner: null, lostReason: null };
    expect(summarize([deal, { ...deal, stage: 'won', wonValue: '30.45', closedAt: now }],
      [{ status: 'pending', dueAt: createdAt }, { status: 'completed', dueAt: createdAt }], now))
      .toMatchObject({ total: 2, new: 1, estimated: 50.23, revenue: 30.45, overdue: 1, conversion: 50, completion: 50, conversionDays: 6 });
  });

  it('parses quoted CSV, validates rows, and neutralizes spreadsheet formulas', () => {
    const row = {
      firstName: 'Test', lastName: 'Buyer', email: 'Buyer@example.test', phone: '+123456789',
      company: 'Evermere, "Test"', source: 'Referral', priority: 'high', estimatedValue: '42.25',
      energyProvider: null, contractExpiresOn: '2026-12-15', monthlyEnergyCost: null, contactAllowed: true,
    };
    expect(importCsv(exportCsv([row]))[0]).toMatchObject({ email: 'buyer@example.test', company: row.company, contactAllowed: true });
    expect(exportCsv([{ ...row, company: '  =2+2' }])).toContain('"\'  =2+2"');
    expect(exportCsv([row])).toContain('"\'+123456789"');
    expect(() => importCsv(`${csvFields.join(',')}\ninvalid`)).toThrow();
    expect(() => importCsv(exportCsv([{ ...row, email: 'invalid' }]))).toThrow(/Invalid lead fields/);
  });
});
