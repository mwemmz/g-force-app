'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, Phone, Shield } from 'lucide-react';
import { usePoll } from '@/lib/usePoll';
import { serviceLabel } from '@/lib/services';

export type Booking = { id: string; status: string; services: string[]; siteName: string; startDate: string; endDate: string; guard: { name: string; phone: string } | null };

export const findActive = (data: Booking[] | null | undefined) => data?.find((b) => ['in_progress', 'assigned'].includes(b.status) && b.guard);

// The big lime card for the guard who is looking after the client's site.
export function GuardCard({ booking, loading, className = '' }: { booking?: Booking; loading?: boolean; className?: string }) {
  const g = booking?.guard;
  return (
    <section aria-label="Assigned guard" className={`rounded-[28px] bg-gradient-to-br from-[#d8f63a] to-[#b9e015] p-5 text-[#0b0c0c] shadow-[0_10px_30px_rgba(205,242,31,0.15)] ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium opacity-70">Assigned guard</p>
          <h2 className="mt-1 text-2xl font-bold leading-tight">{loading ? 'Loading...' : g ? g.name : 'No guard yet'}</h2>
        </div>
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/50"><Shield size={20} aria-hidden /></span>
      </div>
      <div className="mt-5 min-h-[3.5rem] space-y-1 text-sm">
        {g && booking ? (
          <><p className="font-medium">{booking.siteName}</p><p className="opacity-70">{booking.services.map(serviceLabel).join(', ')} · until {booking.endDate}</p></>
        ) : !loading && <p className="opacity-70">Their name and number show here once G-Force assigns one to your booking.</p>}
      </div>
      {g ? (
        <a href={`tel:${g.phone}`} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#0b0c0c] px-5 text-sm font-semibold text-white transition-transform duration-150 ease-strong active:scale-[0.97]"><Phone size={15} aria-hidden />Call guard <ArrowRight size={15} aria-hidden /></a>
      ) : (
        <Link href="/client-dashboard/bookings" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#0b0c0c] px-5 text-sm font-semibold text-white transition-transform duration-150 ease-strong active:scale-[0.97]">Book a service <ArrowRight size={15} aria-hidden /></Link>
      )}
    </section>
  );
}

// The assigned-guard screen.
export default function ClientGuardStatus() {
  const { data, loading } = usePoll<Booking[]>('/bookings?limit=50&offset=0', 10000);
  const active = findActive(data);
  return (
    <div className="space-y-5">
      <GuardCard booking={active} loading={loading} />
      {active?.guard && (
        <dl className="grid grid-cols-2 gap-3">
          {[['Site', active.siteName], ['Status', active.status === 'in_progress' ? 'On duty' : 'Assigned'], ['From', active.startDate], ['Until', active.endDate]].map(([k, v]) => (
            <div key={k} className="rounded-2xl border border-border bg-card p-4"><dt className="text-xs text-muted-foreground">{k}</dt><dd className="mt-1 text-sm font-semibold text-foreground">{v}</dd></div>
          ))}
        </dl>
      )}
    </div>
  );
}
