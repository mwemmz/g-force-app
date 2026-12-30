'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { Phone } from '@/components/icons';
import { dial } from '@/lib/dial';
import { fmtDateTime } from '@/lib/api';
import { etaText } from '@/lib/eta';
import type { Line, Pin } from '@/components/SiteMap';

const SiteMap = dynamic(() => import('@/components/SiteMap'), { ssr: false, loading: () => <div className="h-full w-full bg-card" /> });

type Point = { lat: number; lng: number };
export type Tracking = {
  alert: { status: string; hasLocation: boolean } | null;
  guards: {
    name: string; phone: string; reason: 'alert' | 'booking'; site: string | null; destination: Point | null;
    position: (Point & { at: string; live: boolean }) | null; hidden: 'not_started' | 'other_call' | 'no_signal' | null;
    route: { points: [number, number][]; distanceM: number; durationS: number; approximate: boolean; source?: 'google' } | null;
  }[];
};
const WHY = {
  not_started: 'Live position shows once the booking starts.',
  other_call: 'Live position is not available while this guard is on another call. Phone them or the control room.',
  no_signal: 'Location unavailable: the guard\u2019s phone is not sending it. Phone the guard or the control room.',
} as const;

export default function LiveTracking({ data, error }: { data: Tracking | null; error: string | null }) {
  if (!data?.guards.length) return error ? <p role="alert" className="gf-panel p-4 text-sm text-danger">Could not load your guard\u2019s position. {error}</p> : null;
  const pins: Pin[] = [];
  const lines: Line[] = [];
  data.guards.forEach((g, i) => {
    if (g.destination && !pins.some((p) => p.lat === g.destination!.lat && p.lng === g.destination!.lng)) pins.push({ id: `d${i}`, ...g.destination, label: g.reason === 'alert' ? 'You' : g.site ?? 'Your site', kind: g.reason === 'alert' ? 'alert' : 'site' });
    if (g.position) pins.push({ id: `g${i}`, lat: g.position.lat, lng: g.position.lng, label: g.name, kind: 'guard' });
    if (g.route) lines.push({ points: g.route.points, dashed: g.route.approximate, google: g.route.source === 'google' });
  });
  return (
    <section aria-label="Where your guard is" className="gf-panel overflow-hidden !p-0">
      {data.guards.some((g) => g.position)
        ? <div className="relative h-72 md:h-96"><SiteMap label="Map of your guard and your location" pins={pins} lines={lines} className="absolute inset-0" /></div>
        : <p className="border-b border-border p-4 text-sm font-bold text-foreground">No live map right now.</p>}
      {error && <p role="alert" className="px-4 pt-3 text-xs font-bold text-danger">Connection lost. The positions shown may be old.</p>}
      <ul className="divide-y divide-foreground/10" aria-live="polite">
        {data.guards.map((g) => (
          <li key={g.name + g.phone} className="flex items-start justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="text-base font-extrabold text-foreground">{g.name}</p>
              <p className="text-xs text-muted-foreground">{g.reason === 'alert' ? 'Sent to your emergency' : `Booked for ${g.site}`} · {g.phone}</p>
              {g.hidden ? <p className="mt-1 text-sm text-foreground">{WHY[g.hidden]}</p>
                : !g.position!.live ? <p className="mt-1 text-sm text-foreground">Last seen {fmtDateTime(g.position!.at)}. No arrival time until the signal returns.</p>
                : !g.destination ? <p className="mt-1 text-sm text-foreground">{g.reason === 'alert' ? 'Your location was not sent, so there is no route or arrival time.' : 'This booking has no map pin, so there is no route or arrival time.'}</p>
                : g.route && <p className="mt-1 text-sm font-bold text-foreground">{etaText(g.route)}</p>}
            </div>
            <a href={`tel:${g.phone}`} onClick={(e) => dial(e, g.phone)} aria-label={`Phone ${g.name}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-foreground text-card"><Phone size={17} aria-hidden /></a>
          </li>
        ))}
      </ul>
    </section>
  );
}
