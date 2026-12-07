type Deal = { stage: string; priority: string; estimatedValue: string; wonValue: string | null; createdAt: Date; closedAt: Date | null; source: string; owner: string | null; lostReason: string | null };
type Task = { status: string; dueAt: Date };

export function summarize(deals: Deal[], tasks: Task[], now: Date) {
  const count = (stage: string) => deals.filter(lead => lead.stage === stage).length;
  const won = deals.filter(lead => lead.stage === 'won');
  const pending = tasks.filter(task => task.status === 'pending');
  const percentage = (part: number, total: number) => total ? Math.round(part / total * 1000) / 10 : 0;
  return {
    total: deals.length, new: count('new'), qualified: count('qualified'),
    hot: deals.filter(lead => lead.priority === 'hot').length,
    pending: pending.length, overdue: pending.filter(task => task.dueAt < now).length,
    won: won.length, conversion: percentage(won.length, deals.length),
    estimated: deals.reduce((sum, lead) => ['won', 'lost'].includes(lead.stage) ? sum : sum + cents(lead.estimatedValue), 0) / 100,
    revenue: won.reduce((sum, lead) => sum + cents(lead.wonValue ?? '0'), 0) / 100,
    completion: percentage(tasks.filter(task => task.status === 'completed').length, tasks.length),
    conversionDays: won.length ? Math.round(won.reduce((sum, lead) =>
      sum + (lead.closedAt ? (+lead.closedAt - +lead.createdAt) / 86_400_000 : 0), 0) / won.length * 10) / 10 : 0,
  };
}

function cents(value: string) {
  const [whole, fraction = ''] = value.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

export function groupDeals(deals: Deal[], key: (lead: Deal) => string) {
  const groups = new Map<string, { name: string; leads: number; won: number; revenue: number }>();
  for (const lead of deals) {
    const name = key(lead);
    const row = groups.get(name) ?? { name, leads: 0, won: 0, revenue: 0 };
    row.leads++;
    if (lead.stage === 'won') {
      row.won++;
      row.revenue += cents(lead.wonValue ?? '0');
    }
    groups.set(name, row);
  }
  return [...groups.values()].map(row => ({ ...row, revenue: row.revenue / 100 }));
}

export const euro = (value: number) => new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 }).format(value);
