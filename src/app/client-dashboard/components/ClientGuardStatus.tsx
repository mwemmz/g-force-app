'use client';

import React from 'react';
import Link from 'next/link';
import { Phone, Shield, ShieldOff } from 'lucide-react';
import { usePoll } from '@/lib/usePoll';
import { serviceLabel } from '@/lib/services';
import Pill from '@/components/ui/Pill';

export type Booking = { id: string; status: string; services: string[]; siteName: string; startDate: string; endDate: string; guardsRequested?: number; guard: { name: string; phone: string } | null };

export const findActive = (data: Booking[] | null | undefined) => data?.find((b) => ['in_progress', 'assigned'].includes(b.status) && b.guard);

// Who is guarding the site right now: the first thing a client wants to know.
export function GuardCard({ booking, loading }: { booking?: Booking; loading?: boolean }) {
  const g = booking?.guard;
  return (
    <section aria-label="Assigned guard" className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-start gap-4">
        <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${g ? 'bg-positive/15 text-positive' : 'bg-muted text-muted-foreground'}`}>{g ? <Shield size={22} aria-hidden /> : <ShieldOff size={22} aria-hidden />}</span>
        <div className="min-w-0 flex-1">
          {loading ? <p className="text-sm text-muted-foreground">Checking...</p> : g && booking ? (
            <>
              <p className="text-xs font-semibold uppercase tracking-wider text-positive">Guard assigned</p>
              <h2 className="text-lg font-bold text-foreground">{g.name}</h2>
              <p className="text-sm text-muted-foreground">{booking.siteName} · {booking.services.map(serviceLabel).join(', ')}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2"><Pill status={booking.status} /><span className="text-xs text-muted-foreground">{booking.startDate} to {booking.endDate}</span></div>
              <a href={`tel:${g.phone}`} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground transition-[transform,opacity] duration-150 ease-strong hover:opacity-90 active:scale-[0.97]"><Phone size={15} aria-hidden />Call {g.name.split(" ")[0]}</a><p className="mt-1 text-xs text-muted-foreground">{g.phone}</p>
            </>
          ) : (
            <>
              <h2 className="text-lg font-bold text-foreground">No guard assigned yet</h2>
              <p className="text-sm text-muted-foreground">When G-Force assigns a guard to your booking, their name and phone number will appear here.</p>
              <Link href="/client-dashboard/bookings" className="mt-3 inline-flex min-h-11 items-center rounded-xl border border-border px-4 text-sm font-bold text-foreground transition-[transform,background-color] duration-150 ease-strong hover:bg-muted active:scale-[0.97]">Request a guard</Link>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

export default function ClientGuardStatus() {
  const { data, loading } = usePoll<Booking[]>('/bookings?limit=50&offset=0', 10000);
  return <GuardCard booking={findActive(data)} loading={loading} />;
}
