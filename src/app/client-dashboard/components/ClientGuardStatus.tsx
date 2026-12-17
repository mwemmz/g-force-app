'use client';

import React from 'react';
import Link from 'next/link';
import { Phone, Shield, ShieldOff } from 'lucide-react';
import { usePoll } from '@/lib/usePoll';
import { serviceLabel } from '@/lib/services';
import { shortDate } from '@/lib/clientData';
import { statusLabel } from '@/components/ui/Pill';

export type Booking = { id: string; status: string; services: string[]; siteName: string; startDate: string; endDate: string; guardsRequested?: number; guard: { name: string; phone: string } | null };

export const findActive = (data: Booking[] | null | undefined) => data?.find((b) => ['in_progress', 'assigned'].includes(b.status) && b.guard);

// Who is guarding the site right now: the first thing a client wants to know.
export function GuardCard({ booking, loading }: { booking?: Booking; loading?: boolean }) {
  const g = booking?.guard;
  if (loading) return <section aria-label="Assigned guard" className="gf-panel p-6"><p className="text-sm text-muted-foreground">Checking...</p></section>;
  if (!g || !booking) {
    return (
      <section aria-label="Assigned guard" className="gf-panel p-6 md:mx-auto md:max-w-2xl md:p-10">
        <span className="grid h-12 w-12 place-items-center rounded-full bg-white/10 text-muted-foreground"><ShieldOff size={22} aria-hidden /></span>
        <h1 className="mt-4 text-2xl font-extrabold text-white">No guard assigned yet</h1>
        <p className="mt-1 text-sm text-muted-foreground">When G-Force assigns a guard to your booking, their name and phone number will appear here.</p>
        <Link href="/client-dashboard/bookings#request" className="mt-5 inline-flex h-12 items-center rounded-full bg-white px-6 text-sm font-extrabold text-[#0a1322] transition-transform duration-150 ease-strong active:scale-[0.97]">Request a guard</Link>
      </section>
    );
  }
  return (
    <section aria-label="Assigned guard" className="rounded-3xl bg-[#f4b400] p-6 text-[#05080f] md:mx-auto md:max-w-2xl md:p-10">
      <div className="flex items-center justify-between">
        <span className="grid h-12 w-12 place-items-center rounded-full bg-[#0a1322] text-[#f4b400]"><Shield size={22} aria-hidden /></span>
        <span className="rounded-full bg-[#0a1322] px-3 py-1 text-2xs font-bold text-white">{statusLabel(booking.status)}</span>
      </div>
      <p className="mt-5 text-sm font-bold">Guard assigned</p>
      <h1 className="text-3xl font-extrabold leading-tight">{g.name}</h1>
      <p className="mt-1 text-sm font-semibold">{booking.siteName}</p>
      <p className="text-xs text-black/70">{booking.services.map(serviceLabel).join(', ')} · {shortDate(booking.startDate)} to {shortDate(booking.endDate)}</p>
      <a href={`tel:${g.phone}`} className="mt-5 flex h-14 items-center justify-center gap-2 rounded-full bg-[#0a1322] text-base font-extrabold text-white transition-transform duration-150 ease-strong active:scale-[0.97]"><Phone size={18} aria-hidden />Call {g.name.split(' ')[0]}</a>
      <p className="mt-2 text-center text-xs text-black/70">{g.phone}</p>
    </section>
  );
}

export default function ClientGuardStatus() {
  const { data, loading } = usePoll<Booking[]>('/bookings?limit=50&offset=0', 10000);
  return <GuardCard booking={findActive(data)} loading={loading} />;
}
