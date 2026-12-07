import { cookies } from 'next/headers';
import { ThemeChoice } from './theme';
import { automationRules } from '@/db/schema';
import { database } from '@/db/server';
import { requireActor } from '@/lib/auth';
import { rulesCatalog } from '@/lib/automation';
import { RuleForm } from '../follow-ups/forms';

export default async function Settings() {
  const actor = await requireActor();
  const value = (await cookies()).get('salespilot-theme')?.value;
  const theme = value === 'light' || value === 'dark' ? value : 'system';
  const rules = actor.role === 'administrator' ? await database().select().from(automationRules) : [];
  return <div className="grid gap-6">
    <header><p className="eyebrow">Sales workspace</p><h1 className="text-3xl font-semibold">Settings</h1></header>
    <section className="panel p-5"><h2 className="font-semibold">Account</h2><p>{actor.displayName} · {actor.role === 'administrator' ? 'Administrator' : 'Sales Representative'}</p>
      <p className="eyebrow mt-2">AI mode: {(process.env.AI_PROVIDER ?? 'mock') === 'mock' ? 'Simulated AI' : process.env.AI_PROVIDER === 'openai' ? 'OpenAI' : 'Configuration error'}</p><div className="mt-4"><ThemeChoice initial={theme} /></div></section>
    {actor.role === 'administrator' && <section className="grid gap-4"><h2 className="font-semibold">Automation rules</h2>
      <p className="eyebrow">Run manually from Follow-ups or invoke the CLI from your scheduler.</p>
      <div className="grid gap-4 sm:grid-cols-2">{Object.entries(rulesCatalog).map(([key, label]) => <RuleForm key={key} label={label}
        rule={rules.find(rule => rule.key === key) ?? { key, enabled: false, thresholdDays: 1 }} />)}</div>
    </section>}
  </div>;
}
