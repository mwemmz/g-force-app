'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { fmtDuration } from '@/lib/api';
import StaffBand from '@/components/StaffBand';
import PhoneBoard from './PhoneBoard';

// The escalation text goes out after this many seconds (same number the server uses).
const TARGET = 60;
type K = { openAlerts: number; unacknowledged: number; pendingBookings: number; activeBookings: number; activeGuards: number; avgAckSeconds24h: number; onCallSupervisors: number };
export type Cover = { onDuty: number; running: number; open: number };

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const share = (part: number, whole: number) => (whole > 0 ? Math.min(1, part / whole) : 0);
const RED = '#ff6b63', GREEN = '#2fbf71', GOLD = '#f4b400', WHITE = '#e4e7ec';

function Card({ label, value, sub, pct, ringText, ringLabel, color, href }: { label: string; value: React.ReactNode; sub: string; pct: number; ringText: string; ringLabel: string; color: string; href: string }) {
  const R = 40, C = 2 * Math.PI * R;
  return (
    <li>
      <Link href={href} className="flex h-full items-start justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.06] p-4 hover:bg-white/10">
        <span className="min-w-0">
          <span className="block text-2xs font-bold uppercase tracking-wide text-white/70">{label}</span>
          <span className="mt-2 block font-display text-3xl font-extrabold tabular-nums text-white">{value}</span>
          <span className="mt-1 block text-xs text-white/65">{sub}</span>
        </span>
        <span aria-hidden className="flex shrink-0 flex-col items-center gap-1">
          <span className="relative grid h-16 w-16 place-items-center">
            <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
              <circle cx="50" cy="50" r={R} fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="9" />
              {pct > 0 && <circle cx="50" cy="50" r={R} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - Math.max(pct, 0.03))} />}
            </svg>
            <span className="text-xs font-extrabold tabular-nums text-white">{ringText}</span>
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wide text-white/55">{ringLabel}</span>
        </span>
      </Link>
    </li>
  );
}

/** The dashboard's opening band: five figures, each with a ring showing what it is a share of. */
export default function SituationBoard({ k, cover, oldestUnansweredAt, canManageStaff }: { k: K; cover: Cover; oldestUnansweredAt: string | null; canManageStaff: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!oldestUnansweredAt) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [oldestUnansweredAt]);

  const waiting = oldestUnansweredAt ? Math.max(0, Math.round((now - new Date(oldestUnansweredAt).getTime()) / 1000)) : null;
  const avg = k.avgAckSeconds24h || null;
  const pc = (n: number) => `${Math.round(n * 100)}%`;
  const unanswered = share(k.unacknowledged, k.openAlerts);
  const duty = share(cover.onDuty, k.activeGuards);
  const running = share(cover.running, cover.open);
  const pending = share(k.pendingBookings, cover.open);

  return (
    <>
      <PhoneBoard k={k} waiting={waiting} canManageStaff={canManageStaff} />
      <StaffBand title="Control room" sub="Live emergencies, cover and bookings. Refreshes by itself." className="hidden md:block">
        <ul className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-3 min-[1280px]:grid-cols-5">
          <Card label="Emergencies" value={k.openAlerts} href="/history-audit" color={RED} pct={unanswered} ringText={pc(unanswered)} ringLabel="Waiting"
            sub={waiting !== null ? `${k.unacknowledged} unanswered, oldest ${mmss(waiting)}` : k.openAlerts ? 'All being handled' : 'All clear'} />
          <Card label="First response" value={avg ? fmtDuration(avg) : '-'} href="/history-audit" color={!avg || avg <= 30 ? GREEN : avg <= TARGET ? GOLD : RED}
            pct={avg ? share(avg, TARGET) : 0} ringText={avg ? pc(avg / TARGET) : '-'} ringLabel="Of 60s" sub="Average, last 24 hours" />
          <Card label="Guards on duty" value={cover.onDuty} href="/admin-dashboard?tab=guards" color={GREEN} pct={duty} ringText={pc(duty)} ringLabel="On duty" sub={`of ${k.activeGuards} on the roster`} />
          <Card label="Jobs running" value={cover.running} href="/admin-dashboard?tab=bookings" color={WHITE} pct={running} ringText={pc(running)} ringLabel="Running" sub={`of ${cover.open} open bookings`} />
          <Card label="To confirm" value={k.pendingBookings} href="/admin-dashboard?tab=bookings" color={GOLD} pct={pending} ringText={pc(pending)} ringLabel="Of open" sub={k.pendingBookings ? 'Waiting for you' : 'Nothing waiting'} />
        </ul>
        {k.onCallSupervisors === 0 && (
          <p role="status" className="mt-3 rounded-lg border border-[#f4b400]/40 bg-[#f4b400]/10 px-4 py-2.5 text-sm text-white">
            No supervisor is on call, so an unanswered emergency has no one to text.{canManageStaff && <> <Link href="/admin-dashboard?tab=users" className="font-bold text-[#f4b400] underline">Set on call</Link></>}
          </p>
        )}
      </StaffBand>
    </>
  );
}
