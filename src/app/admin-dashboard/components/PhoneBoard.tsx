'use client';

import React from 'react';
import Link from 'next/link';
import { fmtDuration } from '@/lib/api';
import { CalendarCheck, Shield, ShieldAlert } from '@/components/icons';

type K = { openAlerts: number; unacknowledged: number; pendingBookings: number; activeBookings: number; activeGuards: number; avgAckSeconds24h: number; onCallSupervisors: number };

/** The control room on a phone: one line for the state of things, then only what needs doing, then three numbers. */
export default function PhoneBoard({ k, waiting, canManageStaff }: { k: K; waiting: number | null; canManageStaff: boolean }) {
  const hot = k.openAlerts > 0;
  const todo = [
    ...(k.pendingBookings > 0 ? [{ href: '/admin-dashboard?tab=bookings', icon: CalendarCheck, text: `${k.pendingBookings} booking${k.pendingBookings === 1 ? '' : 's'} to confirm`, action: 'Open' }] : []),
    ...(k.onCallSupervisors === 0 ? [{ href: canManageStaff ? '/admin-dashboard?tab=users' : null, icon: ShieldAlert, text: 'No supervisor is on call', action: 'Set' }] : []),
  ];
  const stats: [string, React.ReactNode, string][] = [
    ['Active jobs', k.activeBookings, '/admin-dashboard?tab=bookings'],
    ['Guards', k.activeGuards, '/admin-dashboard?tab=guards'],
    ['Response', k.avgAckSeconds24h ? fmtDuration(k.avgAckSeconds24h) : '-', '/history-audit'],
  ];
  return (
    <div className="space-y-3 md:hidden">
      <div role="status" className={`flex items-center gap-3 rounded-2xl border p-4 ${hot ? 'border-danger/50 bg-danger/15' : 'border-border bg-card'}`}>
        <span className={`h-3 w-3 shrink-0 rounded-full ${hot ? 'bg-danger-solid motion-safe:animate-pulse' : 'bg-positive'}`} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-lg font-extrabold leading-tight text-foreground">{hot ? `${k.openAlerts} open emergenc${k.openAlerts === 1 ? 'y' : 'ies'}` : 'All clear'}</p>
          <p className="text-xs text-muted-foreground">{hot ? (waiting !== null ? `${k.unacknowledged} not yet acknowledged` : 'All are being handled') : 'No open emergencies'}</p>
        </div>
        {waiting !== null && <span className="font-display text-2xl font-extrabold tabular-nums text-danger">{String(Math.floor(waiting / 60)).padStart(2, '0')}:{String(waiting % 60).padStart(2, '0')}</span>}
      </div>
      {!hot && todo.length > 0 && (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-card" aria-label="Needs you">
          {todo.map((t) => {
            const Icon = t.icon;
            const row = <><Icon size={22} className="shrink-0 text-gold" aria-hidden /><span className="flex-1 text-sm font-bold text-foreground">{t.text}</span>{t.href && <span className="rounded-lg bg-primary px-3 py-1.5 text-xs font-extrabold text-primary-foreground">{t.action}</span>}</>;
            return <li key={t.text}>{t.href ? <Link href={t.href} className="flex min-h-14 items-center gap-3 px-4">{row}</Link> : <div className="flex min-h-14 items-center gap-3 px-4">{row}</div>}</li>;
          })}
        </ul>
      )}
      {!hot && (
        <div className="grid grid-cols-3 gap-2">
          {stats.map(([label, value, href]) => (
            <Link key={label} href={href} className="rounded-2xl border border-border bg-card px-3 py-3">
              <span className="block font-display text-2xl font-extrabold tabular-nums text-foreground">{value}</span>
              <span className="block text-2xs text-muted-foreground">{label}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
