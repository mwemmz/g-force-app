'use client';

import PhotoPanel from '@/components/PhotoPanel';
import { dial } from '@/lib/dial';
import { IMG } from '@/lib/imagery';
import React from 'react';
import Link from 'next/link';
import { CalendarClock, MapPin, MessageSquare, Phone, ShieldCheck, ShieldOff, Siren } from '@/components/icons';
import { usePoll } from '@/lib/usePoll';
import LiveTracking, { type Tracking } from './LiveTracking';
import { serviceLabel } from '@/lib/services';
import { fmtSec, firstResponse, initials, isoDay, shortDate, typeLabel, type Alert } from '@/lib/clientData';

export type Booking = { id: string; status: string; services: string[]; siteName: string; siteAddress?: string; startDate: string; endDate: string; guardsRequested?: number; siteLat?: number | null; siteLng?: number | null; updatedAt?: string; createdAt?: string; guard: { name: string; phone: string } | null };

export const findActive = (data: Booking[] | null | undefined) => data?.find((b) => ['in_progress', 'assigned'].includes(b.status) && b.guard);

const day = (s: string) => Math.round(+new Date(`${s}T00:00:00`) / 864e5);
const pill = 'flex h-14 items-center justify-center gap-2 rounded-lg text-base font-extrabold transition-transform duration-150 ease-strong active:scale-[0.97]';

function Tile({ tone, label, value, sub }: { tone: 'white' | 'dark' | 'gold'; label: string; value: string; sub: string }) {
  const c = tone === 'gold' ? 'gf-panel text-gold' : 'gf-panel text-foreground';
  return <div className={`rounded-xl p-4 ${c}`}><p className="text-2xs font-bold opacity-70">{label}</p><p className="mt-3 font-display text-4xl font-extrabold leading-none">{value}</p><p className="mt-1 text-2xs opacity-70">{sub}</p></div>;
}

// Guard profile: who is on your site, how to reach them, how far into the booking you are, and what they have handled for you.
export default function ClientGuardStatus() {
  const b = usePoll<Booking[]>('/bookings?limit=50&offset=0', 10000);
  const a = usePoll<Alert[]>('/alerts?limit=100&offset=0', 10000);
  const t = usePoll<Tracking>('/tracking', 5000);
  const live = <LiveTracking data={t.data} error={t.error} />;
  if (b.loading) return <section aria-label="Assigned guard" className="gf-panel p-6"><p className="text-sm text-muted-foreground">Checking...</p></section>;

  const onDuty = (b.data ?? []).filter((x) => ['in_progress', 'assigned'].includes(x.status) && x.guard);
  const main = findActive(b.data);
  if (!main || !main.guard) {
    // A guard sent to an emergency shows here even without a booking.
    if (t.data?.guards.length) return live;
    return (
      <section aria-label="Assigned guard" className="gf-panel p-6 md:mx-auto md:max-w-2xl md:p-10">
        <span className="grid h-12 w-12 place-items-center rounded-full bg-foreground/10 text-muted-foreground"><ShieldOff size={22} aria-hidden /></span>
        <h1 className="mt-4 text-2xl font-extrabold text-foreground">No guard assigned yet</h1>
        <p className="mt-1 text-sm text-muted-foreground">When G-Force assigns a guard to your booking, their name and phone number will appear here.</p>
        <Link href="/client-dashboard/bookings#request" className="mt-5 inline-flex h-12 items-center rounded-lg bg-foreground px-6 text-sm font-extrabold text-card transition-transform duration-150 ease-strong active:scale-[0.97]">Request a guard</Link>
      </section>
    );
  }

  const g = main.guard;
  const first = g.name.split(' ')[0];
  const total = Math.max(1, day(main.endDate) - day(main.startDate) + 1);
  const today = day(isoDay(new Date()));
  const done = Math.min(total, Math.max(0, today - day(main.startDate) + 1));
  const left = Math.max(0, day(main.endDate) - today);
  const pct = Math.round((done / total) * 100);
  const handled = (a.data ?? []).filter((x) => x.guard?.name === g.name);
  const others = onDuty.filter((x) => x.id !== main.id);

  return (
    <div className="space-y-6">
    {live}
    <div className="space-y-6 lg:grid lg:grid-cols-5 lg:items-start lg:gap-6 lg:space-y-0">
      <PhotoPanel label="Assigned guard" src={IMG.guard.src} position={IMG.guard.position} className="p-5 lg:col-span-3 lg:p-8">
        <div className="flex items-center gap-4 lg:gap-6">
          <span className="grid h-20 w-20 shrink-0 place-items-center rounded-xl bg-primary text-2xl font-extrabold text-primary-foreground ring-4 ring-primary/25 lg:h-28 lg:w-28 lg:text-4xl">{initials(g.name)}</span>
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2 rounded-full bg-positive/15 px-3 py-1 text-2xs font-bold text-positive"><i className="h-2 w-2 rounded-full bg-positive" />{main.status === 'in_progress' ? 'On duty at your site' : 'Assigned to you'}</p>
            <h1 className="mt-2 text-2xl font-extrabold leading-tight text-foreground lg:text-4xl">{g.name}</h1>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground"><MapPin size={14} aria-hidden />{main.siteName}{main.siteAddress ? `, ${main.siteAddress}` : ''}</p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <a href={`tel:${g.phone}`} onClick={(e) => dial(e, String(g.phone))} className={`${pill} bg-primary text-primary-foreground`}><Phone size={18} aria-hidden />Call {first}</a>
          <a href={`sms:${g.phone}`} className={`${pill} border border-foreground/25 bg-black/30 text-foreground`}><MessageSquare size={18} aria-hidden />Message</a>
        </div>
        <p className="mt-2 text-center text-xs text-muted-foreground">{g.phone}</p>

        <div className="mt-6 rounded-xl bg-foreground/[0.07] p-4 lg:p-5">
          <div className="flex items-center justify-between gap-3 text-sm"><span className="flex items-center gap-2 font-bold text-foreground"><CalendarClock size={16} aria-hidden />Shift period</span><span className="text-muted-foreground">{shortDate(main.startDate)} to {shortDate(main.endDate)}</span></div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-foreground/10" role="img" aria-label={`${pct} percent of the booking period has passed`}><div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} /></div>
          <div className="mt-3 flex flex-wrap gap-2">{main.services.map((s) => <span key={s} className="rounded-full bg-foreground/10 px-3 py-1 text-2xs font-bold text-foreground">{serviceLabel(s)}</span>)}</div>
        </div>
      </PhotoPanel>

      <div className="space-y-6 lg:col-span-2">
        <div className="grid grid-cols-3 gap-3">
          <Tile tone="white" label="Day" value={`${done}`} sub={`of ${total}`} />
          <Tile tone="dark" label="Days left" value={`${left}`} sub="in this booking" />
          <Tile tone="gold" label="Handled" value={`${handled.length}`} sub={`alert${handled.length === 1 ? '' : 's'} by ${first}`} />
        </div>

        <section aria-label={`Alerts handled by ${first}`} className="gf-panel p-5">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-foreground"><ShieldCheck size={17} className="text-gold" aria-hidden />Handled by {first}</h2>
          {handled.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No alerts yet. {first} has not been sent to an emergency for you.</p> : (
            <ul className="mt-2 divide-y divide-foreground/10">
              {handled.slice(0, 5).map((x) => <li key={x.id} className="flex items-center justify-between gap-3 py-3"><div className="flex min-w-0 items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-danger-solid/20 text-danger"><Siren size={16} aria-hidden /></span><div className="min-w-0"><p className="text-sm font-semibold text-foreground">{typeLabel(x.type)}</p><p className="text-2xs text-muted-foreground">{shortDate(x.triggeredAt)}</p></div></div><span className="shrink-0 text-sm font-bold text-foreground">{fmtSec(firstResponse(x))}<span className="block text-right text-2xs font-normal text-muted-foreground">first response</span></span></li>)}
            </ul>
          )}
        </section>

        {others.length > 0 && (
          <section aria-label="Other guards on duty" className="gf-panel p-5">
            <h2 className="text-base font-extrabold text-foreground">Also on duty</h2>
            <ul className="mt-2 divide-y divide-foreground/10">
              {others.map((x) => <li key={x.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate text-sm font-semibold text-foreground">{x.guard!.name}</p><p className="truncate text-2xs text-muted-foreground">{x.siteName}</p></div><a href={`tel:${x.guard!.phone}`} onClick={(e) => dial(e, String(x.guard!.phone))} aria-label={`Call ${x.guard!.name}`} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-foreground text-card"><Phone size={16} aria-hidden /></a></li>)}
            </ul>
          </section>
        )}
      </div>
    </div>
    </div>
  );
}
