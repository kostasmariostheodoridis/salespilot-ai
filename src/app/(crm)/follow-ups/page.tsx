import Link from 'next/link';
import { requireActor } from '@/lib/auth';
import { inbox, reporting } from '@/lib/reporting';
import { FollowUpForm, RunRules, TaskActions } from './forms';

export default async function FollowUps() {
  const actor = await requireActor();
  const [[leads, tasks], notices] = await Promise.all([reporting(actor), inbox(actor)]);
  const now = new Date();
  return <div className="grid gap-6">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="eyebrow">Sales workspace</p><h1 className="text-3xl font-semibold">Follow-ups</h1></div>{actor.role === 'administrator' && <RunRules />}</header>
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="panel grid gap-3 p-5"><h2 className="font-semibold">New task</h2>{leads.length ? <FollowUpForm leads={leads.map(lead => ({ id: lead.id, name: `${lead.firstName} ${lead.lastName}` }))} /> : <p className="eyebrow">Add a lead to create a task.</p>}</section>
      <section className="panel grid content-start gap-3 p-5"><h2 className="font-semibold">Notifications</h2>
        {notices.length ? notices.map(item => <p key={item.id} className="text-sm">{item.kind} · {item.title}</p>) : <p className="eyebrow">No notifications.</p>}
      </section>
    </div>
    <section className="panel divide-y divide-slate-200 dark:divide-slate-800">
      <h2 className="p-5 font-semibold">Task history</h2>
      {tasks.length ? tasks.map(({ task, lead }) => <article key={task.id} className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div><h3 className="font-medium">{task.title}</h3>
          <p className="eyebrow"><Link href={`/leads/${task.leadId}`} className="hover:underline">{lead ?? 'Lead'}</Link> · Due {task.dueAt.toISOString().slice(0, 10)} UTC · <span className="capitalize">{task.status === 'pending' && task.dueAt < now ? 'overdue' : task.status}</span> · {task.priority}</p>
          {task.completedAt && <p className="eyebrow">Completed {task.completedAt.toISOString().slice(0, 10)} UTC</p>}
        </div>{task.status === 'pending' && <TaskActions id={task.id} />}
      </article>) : <p className="p-5">No follow-ups yet.</p>}
    </section>
  </div>;
}
