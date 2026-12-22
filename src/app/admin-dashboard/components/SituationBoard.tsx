'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { fmtDuration } from '@/lib/api';
import PhoneBoard from './PhoneBoard';

// The escalation text goes out after this many seconds (same number the server uses).
const TARGET = 60;
type K = { openAlerts: number; unacknowledged: number; pendingBookings: number; activeBookings: number; activeGuards: number; avgAckSeconds24h: number; onCallSupervisors: number };

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

/** One status board in place of four boxes: how the emergency desk stands right now, how fast it answers, and whether cover is in place. */
export default function SituationBoard({ k, oldestUnansweredAt, canManageStaff }: { k: K; oldestUnansweredAt: string | null; canManageStaff: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!oldestUnansweredAt) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [oldestUnansweredAt]);

  const waiting = oldestUnansweredAt ? Math.max(0, Math.round((now - new Date(oldestUnansweredAt).getTime()) / 1000)) : null;
  const avg = k.avgAckSeconds24h || null;
  const ringPct = avg ? Math.min(1, avg / TARGET) : 0;
  const ringColor = !avg ? '#64748b' : avg <= 30 ? '#2fbf71' : avg <= TARGET ? '#f4b400' : '#e5251d';
  const R = 38, C = 2 * Math.PI * R;
  const hot = k.openAlerts > 0;

  const rows = [
    { ok: k.onCallSupervisors > 0, label: 'Escalation cover', text: k.onCallSupervisors > 0 ? `${k.onCallSupervisors} supervisor${k.onCallSupervisors === 1 ? '' : 's'} on call` : 'No supervisor on call, so SMS escalation has no one to reach', fix: canManageStaff ? { href: '/admin-dashboard?tab=users', label: 'Set on call' } : null },
    { ok: k.activeGuards > 0, label: 'Guards', text: `${k.activeGuards} active on the roster` },
    { ok: k.pendingBookings === 0, label: 'Bookings', text: k.pendingBookings === 0 ? `Nothing to confirm · ${k.activeBookings} active` : `${k.pendingBookings} waiting to be confirmed · ${k.activeBookings} active` },
  ];

  return (
    <>
    <PhoneBoard k={k} waiting={waiting} canManageStaff={canManageStaff} />
    <section aria-label="Situation" className="hidden md:grid overflow-hidden rounded-xl border border-white/10 bg-[#0a1322]/80 lg:grid-cols-12">
      <div className={`relative p-5 lg:col-span-5 ${hot ? 'bg-[#e5251d]/10' : ''}`}>
        <p className={`flex items-center gap-2 text-xs font-bold ${hot ? 'text-[#ff6b63]' : 'text-[#2fbf71]'}`}>
          <span className={`h-2.5 w-2.5 rounded-full ${hot ? 'bg-[#e5251d] motion-safe:animate-pulse' : 'bg-[#2fbf71]'}`} aria-hidden />
          {hot ? 'Emergency desk' : 'All clear'}
        </p>
        <p className="mt-2 font-display text-5xl font-extrabold leading-none tracking-tight text-white lg:text-6xl">
          {hot ? k.openAlerts : 'No'}<span className="ml-2 text-xl font-bold text-white/70 lg:text-2xl">{hot ? `open emergenc${k.openAlerts === 1 ? 'y' : 'ies'}` : 'open emergencies'}</span>
        </p>
        {waiting !== null ? (
          <div className="mt-4" role="status">
            <p className="flex items-baseline justify-between text-sm text-white/85"><span>{k.unacknowledged} not yet acknowledged</span><span className={`font-display text-2xl font-extrabold tabular-nums ${waiting >= TARGET ? 'text-[#ff6b63]' : 'text-white'}`}>{mmss(waiting)}</span></p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className={`h-full rounded-full ${waiting >= TARGET ? 'bg-[#e5251d]' : 'bg-[#f4b400]'}`} style={{ width: `${Math.min(100, (waiting / TARGET) * 100)}%`, transition: 'width 1s linear' }} /></div>
            <p className="mt-1.5 text-2xs text-white/60">{waiting >= TARGET ? (k.onCallSupervisors > 0 ? 'Past 60 seconds: the on-call supervisor is sent a text' : 'Past 60 seconds and no supervisor is on call to text') : `On-call supervisor is texted if nobody acknowledges within ${TARGET} seconds`}</p>
          </div>
        ) : <p className="mt-4 text-sm text-white/70">{hot ? 'All open emergencies are being handled.' : 'Nothing is waiting for the control room.'}</p>}
      </div>

      <div className="flex items-center gap-4 border-t border-white/10 p-5 lg:col-span-3 lg:border-l lg:border-t-0">
        <svg viewBox="0 0 100 100" className="h-24 w-24 shrink-0 -rotate-90" role="img" aria-label={avg ? `Average first response ${fmtDuration(avg)} against a ${TARGET} second target` : 'No response time yet'}>
          <circle cx="50" cy="50" r={R} fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="9" />
          <circle cx="50" cy="50" r={R} fill="none" stroke={ringColor} strokeWidth="9" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - (avg ? Math.max(ringPct, 0.03) : 0))} />
        </svg>
        <div>
          <p className="font-display text-3xl font-extrabold tabular-nums text-white">{avg ? fmtDuration(avg) : 'None yet'}</p>
          <p className="text-xs text-white/70">first response, last 24 hours</p>
          <p className="mt-1 text-2xs text-white/50">Target under {TARGET}s</p>
        </div>
      </div>

      <ul className="divide-y divide-white/10 border-t border-white/10 lg:col-span-4 lg:border-l lg:border-t-0">
        {rows.map((r) => (
          <li key={r.label} className="flex items-start gap-3 px-5 py-3.5">
            <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${r.ok ? 'bg-[#2fbf71]' : 'bg-[#f4b400]'}`} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-2xs font-bold text-white/60">{r.label}</p>
              <p className="text-sm text-white">{r.text}</p>
              {'fix' in r && r.fix && <Link href={r.fix.href} className="mt-1 inline-block text-xs font-bold text-[#f4b400] underline">{r.fix.label}</Link>}
            </div>
          </li>
        ))}
      </ul>
    </section>
    </>
  );
}
