import type { ReactNode } from 'react';
import Link from 'next/link';
import { LayoutDashboard, Users, Columns3, Sparkles, CalendarClock, ChartNoAxesCombined, ScrollText, Settings2, Zap, LogOut } from 'lucide-react';
import { requireActor } from '@/lib/auth';
import { logout } from '../login/actions';

const navigation = [
  { href: '/', label: 'Overview', Icon: LayoutDashboard },
  { href: '/leads', label: 'Leads', Icon: Users },
  { href: '/pipeline', label: 'Sales Pipeline', Icon: Columns3 },
  { href: '/assistant', label: 'AI Assistant', Icon: Sparkles },
  { href: '/follow-ups', label: 'Follow-ups', Icon: CalendarClock },
  { href: '/analytics', label: 'Analytics', Icon: ChartNoAxesCombined },
  { href: '/activity', label: 'Activity Log', Icon: ScrollText },
  { href: '/settings', label: 'Settings', Icon: Settings2 },
];

export default async function CrmLayout({ children }: { children: ReactNode }) {
  const actor = await requireActor();
  return <div className="min-h-screen md:grid md:grid-cols-[228px_minmax(0,1fr)]">
    <aside className="bg-[#11152a] text-slate-200 md:sticky md:top-0 md:flex md:h-screen md:flex-col">
      <Link href="/" className="flex items-center gap-3 px-5 py-5 text-lg font-semibold text-white"><Zap className="rounded-lg bg-indigo-500 p-1.5" size={30} /> SalesPilot AI</Link>
      <nav aria-label="Main navigation" className="flex flex-wrap gap-1 px-3 md:flex-col">
        {navigation.map(({ href, label, Icon }) => <Link className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm hover:bg-white/10" key={href} href={href}><Icon size={17} />{label}</Link>)}
      </nav>
      <div className="mt-auto flex items-center justify-between gap-3 p-5 text-sm">
        <div><p className="font-medium">{actor.displayName}</p><p className="text-xs text-slate-400">{actor.role === 'administrator' ? 'Administrator' : 'Sales Representative'}</p></div>
        <form action={logout}><button aria-label="Sign out" title="Sign out"><LogOut size={18} /></button></form>
      </div>
    </aside>
    <main className="mx-auto w-full max-w-[1600px] min-w-0 px-4 py-8 sm:px-8">{children}</main>
  </div>;
}
