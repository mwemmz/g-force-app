'use client';

import React from 'react';
import { dial } from '@/lib/dial';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import ThemeToggle from '@/components/ThemeToggle';
import { Bell, CalendarCheck, MapPin, Phone, Plus, ShieldAlert, Siren, Radio, CheckCircle2, ClipboardList } from '@/components/icons';
import { usePoll } from '@/lib/usePoll';
import { avg, firstResponse, fmtSec, initials, type Alert } from '@/lib/clientData';
import { findActive, type Booking } from './ClientGuardStatus';
import ClientSOSButton from './ClientSOSButton';
import FloatingSOS from './FloatingSOS';
import type { Pin } from '@/components/SiteMap';
import Image from 'next/image';
import { IMG } from '@/lib/imagery';

const SiteMap = dynamic(() => import('@/components/SiteMap'), { ssr: false, loading: () => <div className="h-full w-full bg-card" /> });

type Ev = { at: number; icon: React.ElementType; text: string; sub?: string; tone: 'red' | 'gold' | 'green' | 'plain' };
const TONE = { red: 'bg-danger-solid/20 text-danger', gold: 'bg-primary/15 text-gold', green: 'bg-positive/15 text-positive', plain: 'bg-foreground/10 text-foreground' };
const STATUS: Record<string, string> = { requested: 'was requested', confirmed: 'was confirmed', assigned: 'has a guard assigned', in_progress: 'started', done: 'finished', cancelled: 'was cancelled' };
const when = (t: number) => { const d = new Date(t); const same = d.toDateString() === new Date().toDateString(); return same ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); };

// Home: a map of your site and any alerts, who is guarding it, and a plain record of what has happened.
export default function ClientHome({ name }: { name: string }) {
  const b = usePoll<Booking[]>('/bookings?limit=50&offset=0', 10000);
  const a = usePoll<Alert[]>('/alerts?limit=100&offset=0', 10000);
  const bookings = b.data ?? [];
  const alerts = a.data ?? [];
  const open = bookings.filter((x) => ['requested', 'confirmed', 'assigned', 'in_progress'].includes(x.status));
  const active = findActive(bookings);
  const guard = active?.guard;
  const onDuty = bookings.filter((x) => ['in_progress', 'assigned'].includes(x.status)).length;
  const month = alerts.filter((x) => Date.now() - new Date(x.triggeredAt).getTime() < 30 * 864e5);
  const resp = avg(alerts.map(firstResponse).filter((v): v is number => v !== null));
  const first = name.split(' ')[0];

  const pins: Pin[] = [
    ...month.filter((x) => x.lat != null && x.lng != null).map((x): Pin => ({ id: 'a' + x.id, lat: x.lat!, lng: x.lng!, label: `${x.type} alert, ${when(new Date(x.triggeredAt).getTime())}`, kind: 'alert' })),
    ...open.filter((x) => x.siteLat != null && x.siteLng != null).map((x): Pin => ({ id: 's' + x.id, lat: x.siteLat!, lng: x.siteLng!, label: x.siteName, kind: 'site' })),
  ];

  const events: Ev[] = [];
  alerts.forEach((x) => {
    const t = new Date(x.triggeredAt).getTime();
    events.push({ at: t, icon: Siren, tone: 'red', text: `${x.type[0].toUpperCase() + x.type.slice(1)} alert sent` });
    if (x.acknowledgedAt) events.push({ at: new Date(x.acknowledgedAt).getTime(), icon: Radio, tone: 'gold', text: 'Control room answered', sub: `${fmtSec(firstResponse(x))} after you pressed the button` });
    if (x.resolvedAt) events.push({ at: new Date(x.resolvedAt).getTime(), icon: CheckCircle2, tone: 'green', text: 'Alert closed', sub: x.guard ? `Handled by ${x.guard.name}` : undefined });
  });
  bookings.forEach((x) => { if (x.updatedAt) events.push({ at: new Date(x.updatedAt).getTime(), icon: CalendarCheck, tone: 'plain', text: `${x.siteName} ${STATUS[x.status] ?? x.status}`, sub: x.guard ? `Guard: ${x.guard.name}` : undefined }); });
  events.sort((p, q) => q.at - p.at);

  return (
    <div>
      <FloatingSOS />
      <section aria-label="Map of your site" className="relative isolate h-[62vh] min-h-[420px] overflow-hidden border-b border-foreground/10 md:h-[calc(100dvh-3.5rem)]">
        <Image src={IMG.mapBackdrop.src} alt="" fill priority sizes="100vw" className="gf-hero-img object-cover" style={{ objectPosition: IMG.mapBackdrop.position }} />
        <SiteMap pins={pins} label="Map showing your site and recent alerts" className="absolute inset-0" />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-background/90 to-transparent" />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-background/95 to-transparent" />

        <div className="absolute inset-x-3 top-3 z-[500] flex items-start justify-between gap-3 lg:inset-x-5 lg:top-5">
          <div className="min-w-0">
            <p className="text-xs text-foreground/70">Hello, {first}</p>
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-foreground lg:text-4xl">{b.loading ? '...' : onDuty > 0 ? `${onDuty} guard${onDuty === 1 ? '' : 's'} on duty` : 'No guard on site'}</h1>
            {pins.length === 0 && !b.loading && <p className="mt-1 max-w-xs text-xs text-foreground/70">Drop a pin when you book a guard and your site shows here.</p>}
          </div>
          <div className="flex shrink-0 gap-2"><ThemeToggle className="grid h-11 w-11 place-items-center rounded-lg border border-foreground/20 bg-card/80 text-foreground backdrop-blur" /><Link href="/client-dashboard/alerts" aria-label="Alerts" className="grid h-11 w-11 place-items-center rounded-lg border border-foreground/20 bg-card/80 text-foreground backdrop-blur"><Bell size={19} aria-hidden /></Link></div>
        </div>

        <div className="absolute inset-x-3 bottom-3 z-[500] lg:inset-x-5 lg:bottom-5 lg:max-w-xl">
          <div className="rounded-xl border border-foreground/15 bg-card/90 p-3 backdrop-blur">
            {guard ? (
              <div className="flex items-center gap-3">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-primary text-sm font-extrabold text-primary-foreground">{initials(guard.name)}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-extrabold text-foreground">{guard.name}</p>
                  <p className="flex items-center gap-1 truncate text-2xs text-foreground/70"><MapPin size={11} aria-hidden />{active!.siteName}{active!.siteAddress ? `, ${active!.siteAddress}` : ''}</p>
                </div>
                <a href={`tel:${guard.phone}`} onClick={(e) => dial(e, String(guard.phone))} aria-label={`Call ${guard.name}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-foreground/20 text-foreground"><Phone size={18} aria-hidden /></a>
                <Link href="/client-dashboard/assigned-guard" className="hidden h-11 items-center rounded-lg border border-foreground/20 px-3 text-xs font-bold text-foreground sm:flex">Profile</Link>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-foreground/80">No guard is assigned to a site right now.</p>
                <Link href="/client-dashboard/bookings#request" className="inline-flex h-11 shrink-0 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-extrabold text-primary-foreground"><Plus size={16} aria-hidden />Book guard</Link>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto w-full max-w-md space-y-5 px-4 pt-5 md:max-w-[1400px] md:px-8">
      <dl className="grid grid-cols-3 divide-x divide-foreground/10 rounded-xl border border-foreground/10 bg-card/60 text-center">
        {[['Open bookings', String(open.length)], ['Alerts, 30 days', String(month.length)], ['Average response', fmtSec(resp)]].map(([k, v]) => (
          <div key={k} className="px-2 py-3"><dd className="font-display text-2xl font-extrabold text-foreground">{v}</dd><dt className="text-2xs text-foreground/60">{k}</dt></div>
        ))}
      </dl>

      <div className="space-y-5 lg:grid lg:grid-cols-3 lg:items-start lg:gap-6 lg:space-y-0">
        <section aria-label="Activity" className="gf-panel p-4 lg:col-span-2 lg:p-6">
          <div className="mb-1 flex items-center justify-between"><h2 className="text-lg font-extrabold text-foreground">Activity</h2><Link href="/client-dashboard/alerts" className="text-xs font-semibold text-muted-foreground underline underline-offset-4">All alerts</Link></div>
          {events.length === 0 ? (
            <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><ClipboardList size={16} aria-hidden />Nothing yet. Bookings and alerts will appear here as they happen.</p>
          ) : (
            <ol className="divide-y divide-foreground/10">
              {events.slice(0, 8).map((e, i) => { const Icon = e.icon; return (
                <li key={i} className="flex items-start gap-3 py-3">
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${TONE[e.tone]}`}><Icon size={16} aria-hidden /></span>
                  <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-foreground">{e.text}</p>{e.sub && <p className="text-2xs text-muted-foreground">{e.sub}</p>}</div>
                  <time className="shrink-0 text-2xs text-muted-foreground">{when(e.at)}</time>
                </li>); })}
            </ol>
          )}
        </section>
        <div id="emergency-sos" className="scroll-mt-6"><ClientSOSButton /></div>
      </div>
      </div>
    </div>
  );
}
