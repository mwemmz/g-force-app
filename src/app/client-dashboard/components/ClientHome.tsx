'use client';

import React from 'react';
import Link from 'next/link';
import { usePoll } from '@/lib/usePoll';
import { serviceLabel } from '@/lib/services';
import Pill from '@/components/ui/Pill';
import { GuardCard, findActive, type Booking } from './ClientGuardStatus';
import ClientSOSButton from './ClientSOSButton';

// Home: who is guarding you, the emergency button, and what is coming up. Nothing else.
export default function ClientHome() {
  const { data, loading } = usePoll<Booking[]>('/bookings?limit=50&offset=0', 10000);
  const upcoming = (data ?? []).filter((b) => ['requested', 'confirmed', 'assigned', 'in_progress'].includes(b.status)).slice(0, 4);
  return (
    <>
      <GuardCard booking={findActive(data)} loading={loading} />
      <div id="emergency-sos" className="scroll-mt-24"><ClientSOSButton /></div>
      <section aria-label="Your bookings" className="rounded-2xl border border-border bg-card p-5">
        <div className="mb-3 flex items-center justify-between"><h2 className="text-base font-bold text-foreground">Your bookings</h2><Link href="/client-dashboard/bookings" className="text-sm font-semibold text-foreground underline underline-offset-4">See all</Link></div>
        {data && upcoming.length === 0 && <p className="text-sm text-muted-foreground">You have no open bookings. <Link href="/client-dashboard/bookings" className="font-semibold text-foreground underline underline-offset-4">Request a service</Link></p>}
        <ul className="divide-y divide-border">
          {upcoming.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0"><p className="truncate text-sm font-semibold text-foreground">{b.siteName}</p><p className="truncate text-xs text-muted-foreground">{b.services.map(serviceLabel).join(', ')} · {b.startDate} to {b.endDate}</p></div>
              <Pill status={b.status} />
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
