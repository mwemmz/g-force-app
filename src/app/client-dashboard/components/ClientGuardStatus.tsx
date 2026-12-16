'use client';

import React from 'react';
import { Phone, Shield } from 'lucide-react';
import { usePoll } from '@/lib/usePoll';
import { serviceLabel } from '@/lib/services';
import Pill from '@/components/ui/Pill';

type Booking = { id: string; status: string; services: string[]; siteName: string; startDate: string; endDate: string; guard: { name: string; phone: string } | null };

export default function ClientGuardStatus() {
  const { data, loading } = usePoll<Booking[]>('/bookings?limit=50&offset=0', 10000);
  const active = data?.find((b) => ['in_progress', 'assigned'].includes(b.status) && b.guard);
  const count = (f: (b: Booking) => boolean) => (data ?? []).filter(f).length;
  const tiles: [string, number][] = [['Active', count((b) => b.status === 'in_progress')], ['Waiting', count((b) => ['requested', 'confirmed', 'assigned'].includes(b.status))], ['Completed', count((b) => b.status === 'completed')]];
  return (
    <div className="space-y-4">
    <div className="grid grid-cols-3 gap-3" aria-label="Your bookings at a glance">
      {tiles.map(([label, n]) => (
        <div key={label} className="rounded-2xl border border-border bg-card p-4">
          <p className="text-3xl font-extrabold tabular-nums text-foreground">{loading ? '-' : n}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      ))}
    </div>
    <section className="rounded-2xl border border-border bg-card p-5" aria-label="Assigned guard">
      <h2 className="mb-3 text-lg font-bold text-foreground">Your assigned guard</h2>
      {loading && <p className="text-sm text-muted-foreground">Loading...</p>}
      {!loading && !active && <p className="text-sm text-muted-foreground">No guard is assigned yet. Once the G-Force team assigns one to your booking, their name and number will show here.</p>}
      {active?.guard && (
        <div className="flex items-start gap-4">
          <div className="grid h-12 w-12 place-items-center rounded-full bg-primary/15 text-primary"><Shield size={22} /></div>
          <div className="space-y-1">
            <p className="text-base font-bold text-foreground">{active.guard.name}</p>
            <p className="text-xs text-muted-foreground">{active.siteName} · {active.services.map(serviceLabel).join(', ')}</p>
            <div className="flex items-center gap-2"><Pill status={active.status} /><span className="text-xs text-muted-foreground">{active.startDate} to {active.endDate}</span></div>
            <a href={`tel:${active.guard.phone}`} className="inline-flex items-center gap-1.5 text-xs font-bold text-primary underline"><Phone size={13} />{active.guard.phone}</a>
          </div>
        </div>
      )}
    </section>
    </div>
  );
}
