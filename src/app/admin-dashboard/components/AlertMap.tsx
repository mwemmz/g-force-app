'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { usePoll } from '@/lib/usePoll';
import { fmtDateTime } from '@/lib/api';
import { distanceText, etaText } from '@/lib/eta';
import { btnGhost } from '@/components/ui/Field';
import type { Line, Pin } from '@/components/SiteMap';

const SiteMap = dynamic(() => import('@/components/SiteMap'), { ssr: false, loading: () => <div className="h-full w-full bg-muted" /> });

type Point = { lat: number; lng: number };
type Data = {
  alert: { status: string; address: string | null; location: Point | null };
  guard: { name: string; phone: string; position: (Point & { at: string; live: boolean }) | null } | null;
  origin: { kind: 'assigned' | 'chosen' | 'nearest' | 'base'; name: string; position: Point } | null;
  route: { points: [number, number][]; distanceM: number; durationS: number; approximate: boolean; source?: 'google' } | null;
  arrived: boolean;
  available: { id: string; name: string; position: Point | null; source: 'live' | 'checkin' | null; at: string | null; distanceM: number | null }[];
};

const directions = (to: Point, from?: Point) => `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${to.lat},${to.lng}${from ? `&origin=${from.lat},${from.lng}` : ''}`;

export default function AlertMap({ alertId, canDispatch, onDispatch, tall = false }: { alertId: string; canDispatch: boolean; onDispatch: (guardId: string) => void; tall?: boolean }) {
  const [from, setFrom] = useState<string | null>(null);
  const { data, error } = usePoll<Data>(`/tracking/alert/${alertId}${from ? `?from=${from}` : ''}`, 5000);
  if (!data) return <p className="mt-2 text-xs text-muted-foreground">{error ?? 'Loading the map...'}</p>;
  const { alert, guard, origin, route, available } = data;

  const pins: Pin[] = [];
  if (alert.location) pins.push({ id: 'alert', ...alert.location, label: 'Emergency', kind: 'alert' });
  if (origin) pins.push({ id: `from-${origin.kind}-${origin.name}`, ...origin.position, label: origin.name, kind: origin.kind === 'base' ? 'site' : 'guard' });
  if (!guard) available.slice(0, 8).forEach((g) => { if (g.position && g.name !== origin?.name) pins.push({ id: g.id, lat: g.position.lat, lng: g.position.lng, label: g.name, kind: 'spare' }); });
  const lines: Line[] = route ? [{ points: route.points, dashed: route.approximate, google: route.source === 'google' }] : [];

  const fromText = !origin ? null
    : origin.kind === 'assigned' ? `Route for ${origin.name}${guard?.position?.live ? '' : ' (from their last known position)'}`
    : origin.kind === 'base' ? 'Route from the control room (no guard position known)'
    : `Route from ${origin.name}, ${origin.kind === 'nearest' ? 'the nearest free guard' : 'your choice'}`;

  return (
    <div className="mt-2 space-y-2">
      {error && <p role="alert" className="text-xs font-bold text-danger">Connection lost. The positions shown may be old.</p>}
      {!alert.location && <p className="rounded-lg border border-border bg-muted px-3 py-2 text-xs font-bold text-foreground">The client&rsquo;s location is not available, so there is no route. {alert.address ? `Address on file: ${alert.address}.` : ''} Call them to confirm where they are. It appears on the map if their phone sends it.</p>}
      <div className={`relative overflow-hidden rounded-lg border border-border ${tall ? 'h-[55dvh] min-h-72' : 'h-64'}`}><SiteMap label="Map of the emergency, the route to it and guards" pins={pins} lines={lines} className="absolute inset-0" /></div>
      {route && fromText && (
        <p className="rounded-lg border border-border bg-muted px-3 py-2 text-sm text-foreground"><strong>{fromText}.</strong> {etaText(route)}.{' '}
          {alert.location && <a className="font-bold underline" target="_blank" rel="noopener noreferrer" href={directions(alert.location, origin?.position)}>Open turn-by-turn directions</a>}
        </p>
      )}
      {!route && alert.location && <p className="text-xs text-foreground">No guard or control room position to route from. <a className="font-bold underline" target="_blank" rel="noopener noreferrer" href={directions(alert.location)}>Open directions</a></p>}
      {data.arrived && <p className="text-sm font-bold text-foreground">The guard says they have arrived.</p>}
      {guard ? (
        <p className="text-xs text-foreground"><strong>{guard.name}</strong> ({guard.phone}): {!guard.position ? 'live location unavailable. Phone the guard.' : !guard.position.live ? `last seen ${fmtDateTime(guard.position.at)}.` : `sharing their location (${fmtDateTime(guard.position.at)}).`}</p>
      ) : (
        <div>
          <p className="text-xs font-bold text-foreground">Available guards ({available.length})</p>
          {available.length === 0 && <p className="text-xs text-muted-foreground">No guard is free.</p>}
          <ul className="max-h-44 divide-y divide-border overflow-y-auto">
            {available.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-xs">
                <span className="min-w-0"><span className="font-semibold text-foreground">{g.name}</span> <span className="text-muted-foreground">{g.source === null ? 'location unavailable' : `${g.distanceM === null ? '' : `${distanceText(g.distanceM)} away, `}${g.source === 'live' ? 'live' : `checked in ${fmtDateTime(g.at)}`}`}</span></span>
                <span className="flex gap-2">
                  {g.position && alert.location && g.name !== origin?.name && <button className={btnGhost} onClick={() => setFrom(g.id)}>Show route</button>}
                  {canDispatch && <button className={btnGhost} onClick={() => onDispatch(g.id)}>Dispatch</button>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
