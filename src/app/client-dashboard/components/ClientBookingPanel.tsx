'use client';

import PhotoPanel from '@/components/PhotoPanel';
import RatePrompt from '@/components/RatePrompt';
import { dial } from '@/lib/dial';
import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import { IMG } from '@/lib/imagery';
import Link from 'next/link';
import { AlertTriangle, CalendarPlus, Phone, Shield } from '@/components/icons';
import { api, errorText, kwacha } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import { SERVICES, serviceLabel } from '@/lib/services';
import { bookingWhen } from '@/lib/bookingText';
import { isoDay, shortDate } from '@/lib/clientData';
import { statusLabel } from '@/components/ui/Pill';
import { ErrorNote, Field, inputCls } from '@/components/ui/Field';

const SiteMap = dynamic(() => import('@/components/SiteMap'), { ssr: false, loading: () => <div className="h-full w-full bg-card" /> });

type Booking = { id: string; status: string; services: string[]; siteName: string; siteAddress: string; startDate: string; endDate: string; guardsRequested: number; startTime: string | null; durationHours: number | null; guard: { name: string; phone: string } | null; guards: { id: string; name: string }[] };
const BUCKETS = { all: null, active: ['in_progress', 'assigned'], waiting: ['requested', 'confirmed'], past: ['done', 'cancelled'] } as const;
const VIEWS = [['all', 'All'], ['active', 'Active'], ['waiting', 'Waiting'], ['past', 'Past']] as const;
const PHOTOS = [IMG.bookings, IMG.guard, IMG.guards, IMG.profile, IMG.signIn] as const;
const photoFor = (id: string) => PHOTOS[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % PHOTOS.length];
const today = () => new Date().toISOString().slice(0, 10);
const pill = 'inline-flex h-12 items-center justify-center rounded-lg text-sm font-extrabold transition-transform duration-150 ease-strong active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50';

// Elapsed share of the booking period, 0 to 1, from the dates it already has.
const progress = (s: string, e: string) => { const t = isoDay(new Date()); if (t < s) return 0; if (t > e) return 1; const a = +new Date(s), b = +new Date(e), n = +new Date(t); return b === a ? 1 : (n - a) / (b - a); };

export default function ClientBookingPanel() {
  const { data, error, reload } = usePoll<Booking[]>('/bookings?limit=50&offset=0', 10000);
  const [sel, setSel] = useState<string[]>([]);
  const [f, setF] = useState({ siteName: '', siteAddress: '', startDate: today(), endDate: '', guardsRequested: 1, notes: '', startTime: '18:00', length: 12, unit: 'hours' });
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<'all' | 'active' | 'waiting' | 'past'>('all');
  const all = data ?? [];
  const shown = all.filter((b) => { const g = BUCKETS[view]; return !g || (g as readonly string[]).includes(b.status); });
  const active = all.filter((b) => ['in_progress', 'assigned'].includes(b.status) && b.guard);
  const open = all.filter((b) => ['requested', 'confirmed', 'assigned', 'in_progress'].includes(b.status)).length;
  const est = sel.reduce((n, id) => n + (SERVICES.find((s) => s.id === id)?.priceK ?? 0), 0) * f.guardsRequested;
  const guardOnly = sel.includes('guard');
  const toggle = (id: string, on: boolean) => setSel(!on ? sel.filter((x) => x !== id) : id === 'guard' ? ['guard'] : [...sel.filter((x) => x !== 'guard'), id]);
  const hours = f.length * (f.unit === 'days' ? 24 : 1);
  const callGuard = active[0]?.guard?.phone;

  function here() {
    if (!navigator.geolocation) { setErr('This device cannot share its location. Tap the map instead.'); return; }
    navigator.geolocation.getCurrentPosition((p) => setPin({ lat: p.coords.latitude, lng: p.coords.longitude }), () => setErr('We could not get your location. Tap the map instead.'), { timeout: 8000 });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(null); setDone(false); setBusy(true);
    try {
      const at = pin ? { siteLat: +pin.lat.toFixed(6), siteLng: +pin.lng.toFixed(6) } : {};
      const base = { services: sel, siteAddress: f.siteAddress.trim(), startDate: f.startDate, guardsRequested: f.guardsRequested, notes: f.notes || undefined, ...at };
      if (guardOnly) {
        if (base.siteAddress.length < 5) { setErr('Enter the location where you need the guards.'); return; }
        if (!(hours >= 1 && hours <= 720)) { setErr('Enter a duration between 1 hour and 30 days.'); return; }
        await api('/bookings', { body: { ...base, siteName: base.siteAddress.slice(0, 120), startTime: f.startTime, durationHours: hours } });
      } else {
        await api('/bookings', { body: { ...base, siteName: f.siteName, endDate: f.endDate } });
      }
      setSel([]); setPin(null); setF({ ...f, siteName: '', siteAddress: '', notes: '' }); setDone(true); reload();
    } catch (e2) { setErr(errorText(e2)); } finally { setBusy(false); }
  }
  async function cancel(id: string) {
    if (!confirm('Cancel this request?')) return;
    try { await api(`/bookings/${id}/transition`, { body: { action: 'cancel' } }); reload(); } catch (e) { setErr(errorText(e)); }
  }
  const tile = 'flex flex-col items-center gap-2 rounded-xl py-3 text-xs font-bold text-foreground transition-transform duration-150 ease-strong active:scale-[0.96]';

  return (
    <div className="space-y-6">
      <PhotoPanel label="Overview" src={IMG.bookings.src} position={IMG.bookings.position} className="flex min-h-[340px] flex-col justify-end p-5 lg:min-h-[420px] lg:p-10">
        <div className="max-w-2xl">
          <p className="flex items-center gap-2 text-xs font-bold text-foreground/80"><span className={`h-2 w-2 rounded-full ${active.length ? 'bg-primary' : 'bg-foreground/40'}`} aria-hidden />{open} open request{open === 1 ? '' : 's'}</p>
          <h1 className="mt-2 font-display text-4xl font-extrabold leading-[1.02] tracking-tight text-foreground lg:text-6xl">{active.length ? `${active.length} guard${active.length === 1 ? '' : 's'} on duty` : 'No guard on site'}</h1>
          <p className="mt-2 max-w-md text-sm text-foreground/70">Request cover, follow each booking and reach your guard from here.</p>
        </div>
        <div className="mt-6 grid max-w-xl grid-cols-3 gap-2 rounded-xl border border-foreground/10 bg-black/35 p-2 backdrop-blur-md">
          <Link href="/client-dashboard/sos" className={tile}><span className="grid h-11 w-11 place-items-center rounded-lg bg-danger-solid"><AlertTriangle size={19} aria-hidden /></span>Emergency</Link>
          <a href="#request" className={tile}><span className="grid h-11 w-11 place-items-center rounded-lg bg-primary text-primary-foreground"><CalendarPlus size={19} aria-hidden /></span>Request</a>
          {callGuard ? <a href={`tel:${callGuard}`} onClick={(e) => dial(e, String(callGuard))} className={tile}><span className="grid h-11 w-11 place-items-center rounded-lg bg-foreground/10 text-foreground"><Phone size={19} aria-hidden /></span>Call guard</a>
            : <Link href="/client-dashboard/assigned-guard" className={tile}><span className="grid h-11 w-11 place-items-center rounded-lg bg-foreground/10 text-foreground"><Shield size={19} aria-hidden /></span>My guard</Link>}
        </div>
      </PhotoPanel>
      <RatePrompt />

      <section aria-label="Your bookings">
        <div className="mb-3 space-y-3 px-1">
          <h2 className="text-lg font-extrabold text-foreground">Your bookings</h2>
          <div className="flex gap-2" role="tablist" aria-label="Show bookings">
            {VIEWS.map(([id, label]) => <button key={id} role="tab" aria-selected={view === id} onClick={() => setView(id)} className={`min-h-10 rounded-lg px-4 text-xs font-bold transition-[background-color,color,transform] duration-150 ease-strong active:scale-[0.96] ${view === id ? 'bg-primary text-primary-foreground' : 'border border-foreground/20 bg-black/30 text-foreground'}`}>{label}</button>)}
          </div>
        </div>
        <ErrorNote text={error} />
        {data && shown.length === 0 && <p className="gf-panel p-5 text-sm text-muted-foreground">Nothing here yet.</p>}
        <ul className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
          {shown.map((b) => {
            const live = ['in_progress', 'assigned'].includes(b.status);
            const ink = 'text-foreground';
            return (
              <li key={b.id} className={`gf-panel overflow-hidden !p-0 ${ink} ${live ? '!border-primary/60' : ''}`}>
                <div className="gf-keepdark relative h-36 lg:h-44">
                  <Image src={photoFor(b.id).src} alt="" fill sizes="(min-width: 1024px) 33vw, 100vw" className="object-cover" style={{ objectPosition: photoFor(b.id).position }} />
                  <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-background via-background/20 to-transparent" />
                  <span className={`absolute right-3 top-3 rounded-md px-2.5 py-1 text-2xs font-bold ${live ? 'bg-primary text-primary-foreground' : 'bg-black/55 text-foreground backdrop-blur'}`}>{statusLabel(b.status)}</span>
                  <div className="absolute inset-x-0 bottom-0 p-4"><p className="truncate font-display text-xl font-extrabold leading-tight">{b.siteName}</p><p className="truncate text-2xs text-foreground/75">{b.guardsRequested} guard{b.guardsRequested > 1 ? 's' : ''} · {b.services.map(serviceLabel).join(', ')}</p></div>
                </div>
                <div className="p-4 pt-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div><p className="text-2xs opacity-70">Period</p><p className="text-sm font-extrabold">{bookingWhen(b)}</p></div>
                    <div className="text-right"><p className="text-2xs opacity-70">Guard</p><p className="text-sm font-extrabold">{b.guards.length ? b.guards.map((g) => g.name).join(', ') : 'Not yet'}</p></div>
                  </div>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-foreground/10" role="img" aria-label={`${Math.round(progress(b.startDate, b.endDate) * 100)} percent of the booking period has passed`}><div className="h-full rounded-full bg-primary" style={{ width: `${Math.round(progress(b.startDate, b.endDate) * 100)}%` }} /></div>
                  {b.status === 'requested' && <button onClick={() => cancel(b.id)} className="mt-3 inline-flex min-h-10 items-center rounded-lg border border-foreground/25 px-4 text-xs font-bold text-foreground transition-transform duration-150 ease-strong active:scale-[0.96]">Cancel request</button>}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <div id="request" className="grid scroll-mt-6 gap-6 lg:grid-cols-5">
      <PhotoPanel label="Request cover" src={IMG.guards.src} position={IMG.guards.position} className="flex min-h-[260px] flex-col justify-end p-5 lg:sticky lg:top-6 lg:col-span-2 lg:h-[420px] lg:self-start lg:p-8">
        <h2 className="font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground lg:text-4xl">Need cover?</h2>
        <p className="mt-2 max-w-xs text-sm text-foreground/75">Pick Guard or other services, tell us where and when. The control room confirms and assigns your guards.</p>
      </PhotoPanel>
      <form onSubmit={submit} className="gf-panel space-y-4 p-5 lg:col-span-3 lg:p-6">
        <h2 className="text-lg font-extrabold text-foreground">Request a service</h2>
        <fieldset>
          <legend className="mb-2 text-xs font-bold text-foreground">Services <span className="font-normal text-muted-foreground">(Guard is booked on its own)</span></legend>
          <div className="grid gap-2">
            {SERVICES.map((s) => (
              <label key={s.id} className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border p-3 text-xs ${sel.includes(s.id) ? 'border-primary bg-primary/10' : 'border-foreground/15'}`}>
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#f4b400]" checked={sel.includes(s.id)} onChange={(e) => toggle(s.id, e.target.checked)} />
                <span><span className="block font-bold text-foreground">{s.label}</span><span className="text-muted-foreground">{s.desc}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-3">
          {guardOnly ? (
            <>
              <div>
                <span id="guards-n" className="mb-1.5 block text-xs font-bold text-foreground">Number of guards</span>
                <div role="group" aria-labelledby="guards-n" className="flex items-center gap-3">
                  <button type="button" aria-label="One guard fewer" disabled={f.guardsRequested <= 1} onClick={() => setF({ ...f, guardsRequested: f.guardsRequested - 1 })} className="h-12 w-12 rounded-lg border border-foreground/25 text-xl font-extrabold text-foreground disabled:opacity-40">−</button>
                  <output aria-live="polite" className="min-w-12 text-center text-2xl font-extrabold tabular-nums text-foreground">{f.guardsRequested}</output>
                  <button type="button" aria-label="One guard more" disabled={f.guardsRequested >= 50} onClick={() => setF({ ...f, guardsRequested: f.guardsRequested + 1 })} className="h-12 w-12 rounded-lg border border-foreground/25 text-xl font-extrabold text-foreground disabled:opacity-40">+</button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Date"><input className={inputCls} type="date" required min={today()} value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} /></Field>
                <Field label="Start time"><input className={inputCls} type="time" required value={f.startTime} onChange={(e) => setF({ ...f, startTime: e.target.value })} /></Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Duration"><input className={inputCls} type="number" inputMode="numeric" min={1} max={f.unit === 'days' ? 30 : 720} required value={f.length || ''} onChange={(e) => setF({ ...f, length: Math.floor(Number(e.target.value)) })} /></Field>
                <Field label="Hours or days"><select className={inputCls} value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })}><option value="hours">Hours</option><option value="days">Days</option></select></Field>
              </div>
              <Field label="Location"><input className={inputCls} required value={f.siteAddress} onChange={(e) => setF({ ...f, siteAddress: e.target.value })} maxLength={200} placeholder="Plot, street, area" /></Field>
            </>
          ) : (
            <>
              <Field label="Site name"><input className={inputCls} required value={f.siteName} onChange={(e) => setF({ ...f, siteName: e.target.value })} maxLength={120} /></Field>
              <Field label="Site address"><input className={inputCls} required value={f.siteAddress} onChange={(e) => setF({ ...f, siteAddress: e.target.value })} maxLength={200} /></Field>
            </>
          )}
          <div>
            <div className="mb-1.5 flex items-center justify-between"><span className="text-xs font-bold text-foreground">Site on the map <span className="font-normal text-muted-foreground">(optional)</span></span><button type="button" onClick={here} className="text-xs font-semibold text-gold underline underline-offset-4">Use my location</button></div>
            <div className="relative h-52 overflow-hidden rounded-xl border border-foreground/10"><SiteMap label="Tap the map to place your site" onPick={(lat, lng) => setPin({ lat, lng })} pins={pin ? [{ id: 'pick', lat: pin.lat, lng: pin.lng, label: 'Your site', kind: 'pick' }] : []} className="absolute inset-0" /></div>
            <p className="mt-1.5 text-2xs text-muted-foreground">{pin ? 'Pin placed. Tap again to move it.' : 'Tap where your site is. Only G-Force staff and you can see it.'}</p>
          </div>
          {!guardOnly && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Start date"><input className={inputCls} type="date" required min={today()} value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} /></Field>
                <Field label="End date"><input className={inputCls} type="date" required min={f.startDate} value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} /></Field>
              </div>
              <Field label="Guards needed"><input className={inputCls} type="number" min={1} max={50} required value={f.guardsRequested} onChange={(e) => setF({ ...f, guardsRequested: Number(e.target.value) })} /></Field>
            </>
          )}
        </div>
        <Field label="Notes (optional)"><textarea className={inputCls} rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} maxLength={500} /></Field>
        {est > 0 && <p className="text-xs text-muted-foreground">Rough estimate: about {kwacha(est)} per month (about ${Math.round(est / 20).toLocaleString('en-US')}). The final quote comes from G-Force after review.</p>}
        <ErrorNote text={err} />
        {done && <p role="status" className="rounded-xl border border-positive/30 bg-positive/10 px-3 py-2 text-xs text-positive">Request sent. The G-Force team will confirm it.</p>}
        <button className={`${pill} w-full bg-primary text-primary-foreground`} disabled={busy || sel.length === 0 || (!guardOnly && !f.endDate)}>{busy ? 'Sending...' : 'Send request'}</button>
      </form>
      </div>
    </div>
  );
}
