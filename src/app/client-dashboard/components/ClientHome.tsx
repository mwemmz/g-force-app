'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, Bell, CalendarCheck, Clock, Plus, Shield, ShieldAlert, Siren } from 'lucide-react';
import { usePoll } from '@/lib/usePoll';
import { avg, firstResponse, fmtSec, initials, isoDay, type Alert } from '@/lib/clientData';
import { WeekBars } from '@/components/charts';
import { findActive, type Booking } from './ClientGuardStatus';
import ClientSOSButton from './ClientSOSButton';

const DAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const COVER = ['in_progress', 'assigned'];

type Tone = 'white' | 'dark' | 'gold';
const TONE: Record<Tone, string> = {
  white: 'bg-white text-[#0a1322]',
  dark: 'bg-[#1a2b52] text-white',
  gold: 'bg-[#f4b400] text-[#05080f]',
};
function StatCard({ tone, icon: Icon, label, value, sub, href }: { tone: Tone; icon: React.ElementType; label: string; value: string; sub: string; href: string }) {
  const chip = tone === 'dark' ? 'bg-white text-[#0a1322]' : 'bg-[#0a1322] text-[#f4b400]';
  return (
    <Link href={href} className={`flex min-h-[132px] flex-col justify-between rounded-3xl p-4 transition-transform duration-150 ease-strong active:scale-[0.97] ${TONE[tone]}`}>
      <div className="flex items-center gap-2.5">
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${chip}`}><Icon size={17} aria-hidden /></span>
        <span className="min-w-0 text-sm font-bold leading-tight">{label}</span>
      </div>
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-display text-2xl font-extrabold leading-tight">{value}</p>
          <p className={`truncate text-2xs ${tone === 'dark' ? 'text-white/70' : 'text-black/60'}`}>{sub}</p>
        </div>
        <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${tone === 'dark' ? 'bg-white/10 text-white' : 'bg-black/10'}`}><ArrowUpRight size={14} aria-hidden /></span>
      </div>
    </Link>
  );
}

// Home: protection status and the week at a glance, the emergency button, and four plain summaries.
export default function ClientHome({ name }: { name: string }) {
  const b = usePoll<Booking[]>('/bookings?limit=50&offset=0', 10000);
  const a = usePoll<Alert[]>('/alerts?limit=100&offset=0', 10000);
  const bookings = b.data ?? [];
  const alerts = a.data ?? [];
  const now = new Date();
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(now); d.setDate(now.getDate() - (6 - i)); return d; });
  const cover = bookings.filter((x) => COVER.includes(x.status));
  const white = days.map((d) => cover.filter((x) => x.startDate <= isoDay(d) && isoDay(d) <= x.endDate).length);
  const gold = days.map((d) => alerts.filter((x) => isoDay(new Date(x.triggeredAt)) === isoDay(d)).length);
  const onDuty = white[6];
  const weekAlerts = gold.reduce((n, v) => n + v, 0);
  const month = alerts.filter((x) => Date.now() - new Date(x.triggeredAt).getTime() < 30 * 864e5);
  const resp = avg(alerts.map(firstResponse).filter((v): v is number => v !== null));
  const open = bookings.filter((x) => ['requested', 'confirmed', 'assigned', 'in_progress'].includes(x.status));
  const waiting = bookings.filter((x) => ['requested', 'confirmed'].includes(x.status)).length;
  const guard = findActive(bookings)?.guard;
  const first = name.split(' ')[0];

  return (
    <div className="space-y-6 lg:grid lg:grid-cols-3 lg:items-start lg:gap-6 lg:space-y-0">
      <section aria-label="Protection this week" className="gf-panel p-4 pb-5 lg:col-span-2 lg:p-6">
        <div className="flex items-center justify-between">
          <Link href="/client-dashboard/profile" aria-label="Your profile" className="grid h-11 w-11 place-items-center rounded-full bg-[#f4b400] text-sm font-extrabold text-[#05080f] transition-transform duration-150 ease-strong active:scale-[0.94]">{initials(name)}</Link>
          <Link href="/client-dashboard/alerts" aria-label="Alerts" className="grid h-11 w-11 place-items-center rounded-full bg-white text-[#0a1322] transition-transform duration-150 ease-strong active:scale-[0.94]"><Bell size={19} aria-hidden /></Link>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-[#0a1322]"><Shield size={20} aria-hidden /></span>
          <div className="min-w-0">
            <h1 className="text-[28px] font-extrabold leading-tight tracking-tight text-white">{b.loading ? '...' : `${onDuty} guard${onDuty === 1 ? '' : 's'} on duty`}</h1>
            <p className="flex items-center gap-1.5 text-2xs text-muted-foreground"><span className="grid h-4 w-4 place-items-center rounded-full bg-white/15"><Clock size={9} aria-hidden /></span>Hello, {first}. {weekAlerts} alert{weekAlerts === 1 ? '' : 's'} in the last 7 days</p>
          </div>
        </div>
        <div className="mt-5">
          <WeekBars labels={days.map((d) => DAY[d.getDay()])} white={white} gold={gold} todayIndex={6} summary={`Last 7 days. Guards on duty: ${white.join(', ')}. Alerts: ${gold.join(', ')}.`} />
          <p className="mt-3 flex items-center justify-center gap-4 text-2xs text-muted-foreground"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-white" />Guards on duty</span><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#f4b400]" />Alerts</span></p>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <a href="#emergency-sos" className="flex h-14 items-center gap-3 rounded-full bg-danger-solid pl-3 pr-4 text-sm font-extrabold text-white transition-transform duration-150 ease-strong active:scale-[0.97]"><span className="grid h-9 w-9 place-items-center rounded-full bg-black/25"><Siren size={18} aria-hidden /></span>Emergency</a>
          <Link href="/client-dashboard/bookings#request" className="flex h-14 items-center gap-3 rounded-full bg-white pl-3 pr-4 text-sm font-extrabold text-[#0a1322] transition-transform duration-150 ease-strong active:scale-[0.97]"><span className="grid h-9 w-9 place-items-center rounded-full bg-[#0a1322] text-[#f4b400]"><Plus size={18} aria-hidden /></span>Book guard</Link>
        </div>
      </section>

      <div id="emergency-sos" className="scroll-mt-6 lg:col-span-1"><ClientSOSButton /></div>

      <section aria-label="Your site" className="lg:col-span-3">
        <div className="mb-3 flex items-baseline justify-between px-1"><h2 className="text-lg font-extrabold text-white">Your site</h2><Link href="/client-dashboard/bookings" className="text-xs font-semibold text-muted-foreground underline underline-offset-4">View all</Link></div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-6">
          <StatCard tone="white" icon={Shield} label="Guard" value={guard ? guard.name.split(' ')[0] : 'None yet'} sub={guard ? 'On your site now' : 'Request one'} href="/client-dashboard/assigned-guard" />
          <StatCard tone="dark" icon={CalendarCheck} label="Bookings" value={String(open.length)} sub={`${waiting} waiting for G-Force`} href="/client-dashboard/bookings" />
          <StatCard tone="dark" icon={ShieldAlert} label="Alerts" value={String(month.length)} sub="in the last 30 days" href="/client-dashboard/alerts" />
          <StatCard tone="gold" icon={Clock} label="Response" value={fmtSec(resp)} sub="average first response" href="/client-dashboard/alerts" />
        </div>
      </section>
    </div>
  );
}
