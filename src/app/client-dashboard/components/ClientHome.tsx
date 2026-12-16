'use client';

import React from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowRight, CalendarCheck, CheckCircle2, Hourglass, ShieldCheck } from 'lucide-react';
import { usePoll } from '@/lib/usePoll';
import { GuardCard, findActive, type Booking } from './ClientGuardStatus';
import ClientSOSButton from './ClientSOSButton';

export const BUCKETS = {
  active: ['in_progress', 'assigned'],
  waiting: ['requested', 'confirmed'],
  past: ['done', 'cancelled'],
} as const;

export default function ClientHome() {
  const { data, loading } = usePoll<Booking[]>('/bookings?limit=50&offset=0', 10000);
  const n = (list: readonly string[]) => (data ?? []).filter((b) => list.includes(b.status)).length;
  const tiles = [
    { label: 'Active', value: n(BUCKETS.active), icon: ShieldCheck },
    { label: 'Waiting', value: n(BUCKETS.waiting), icon: Hourglass },
    { label: 'Completed', value: (data ?? []).filter((b) => b.status === 'done').length, icon: CheckCircle2 },
  ];
  return (
    <>
      {/* Swipe sideways: the guard card, then a shortcut to the emergency button. */}
      <div className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
        <GuardCard booking={findActive(data)} loading={loading} className="w-[86%] shrink-0 snap-center" />
        <section className="flex w-[70%] shrink-0 snap-center flex-col justify-between rounded-[28px] border border-border bg-card p-5" aria-label="Emergency shortcut">
          <div><p className="text-xs text-muted-foreground">Need help now?</p><h2 className="mt-1 text-xl font-bold leading-tight text-foreground">Emergency</h2><p className="mt-3 text-sm text-muted-foreground">One press tells the control room.</p></div>
          <Link href="#emergency-sos" className="mt-5 inline-flex min-h-11 items-center gap-2 self-start rounded-full bg-danger-solid px-5 text-sm font-semibold text-white transition-transform duration-150 ease-strong active:scale-[0.97]"><AlertTriangle size={15} aria-hidden />Go to alert</Link>
        </section>
      </div>

      <section aria-label="My activity">
        <div className="mb-3 flex items-center justify-between"><h2 className="text-base font-semibold text-foreground">My Activity</h2><Link href="/client-dashboard/bookings" className="text-xs font-semibold text-primary">View all</Link></div>
        <div className="grid grid-cols-3 divide-x divide-border rounded-3xl border border-border bg-card py-4">
          {tiles.map(({ label, value, icon: Icon }) => (
            <div key={label} className="flex flex-col items-center gap-1">
              <Icon size={18} className="text-primary" aria-hidden />
              <p className="text-xl font-bold tabular-nums text-foreground">{loading ? '-' : value}</p>
              <p className="text-2xs text-muted-foreground">{label}</p>
            </div>
          ))}
        </div>
        <Link href="/client-dashboard/bookings" className="mt-3 flex min-h-12 items-center justify-between rounded-2xl border border-border bg-card px-4 text-sm font-semibold text-foreground transition-transform duration-150 ease-strong active:scale-[0.97]"><span className="flex items-center gap-2"><CalendarCheck size={16} className="text-primary" aria-hidden />Book a guard or service</span><ArrowRight size={16} className="text-primary" aria-hidden /></Link>
      </section>

      <div id="emergency-sos" className="scroll-mt-6"><ClientSOSButton /></div>
    </>
  );
}
