'use client';

import React from 'react';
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
  guard: { name: string; phone: string; position: (Point & { at: string; live: boolean }) | null; route: { points: [number, number][]; distanceM: number; durationS: number; approximate: boolean } | null } | null;
  available: { id: string; name: string; position: Point | null; source: 'live' | 'checkin' | null; at: string | null; distanceM: number | null }[];
};

export default function AlertMap({ alertId, canDispatch, onDispatch }: { alertId: string; canDispatch: boolean; onDispatch: (guardId: string) => void }) {
  const { data, error } = usePoll<Data>(`/tracking/alert/${alertId}`, 5000);
  if (!data) return <p className="mt-2 text-xs text-muted-foreground">{error ?? 'Loading the map...'}</p>;
  const { alert, guard, available } = data;
  const pins: Pin[] = [];
  if (alert.location) pins.push({ id: 'alert', ...alert.location, label: 'Emergency', kind: 'alert' });
  if (guard?.position) pins.push({ id: 'guard', lat: guard.position.lat, lng: guard.position.lng, label: guard.name, kind: 'guard' });
  if (!guard) available.slice(0, 8).forEach((g) => { if (g.position) pins.push({ id: g.id, lat: g.position.lat, lng: g.position.lng, label: g.name, kind: 'spare' }); });
  const lines: Line[] = guard?.route ? [{ points: guard.route.points, dashed: guard.route.approximate }] : [];
  return (
    <div className="mt-2 space-y-2">
      {error && <p role="alert" className="text-xs font-bold text-danger">Connection lost. The positions shown may be old.</p>}
      {!alert.location && <p className="rounded-lg border border-border bg-muted px-3 py-2 text-xs font-bold text-foreground">The client&rsquo;s location is not available. {alert.address ? `Address on file: ${alert.address}.` : ''} Call them to confirm where they are.</p>}
      {pins.length > 0 && <div className="relative h-64 overflow-hidden rounded-lg border border-border"><SiteMap label="Map of the emergency and guards" pins={pins} lines={lines} className="absolute inset-0" /></div>}
      {guard ? (
        <p className="text-xs text-foreground"><strong>{guard.name}</strong> ({guard.phone}): {!guard.position ? 'location unavailable. Phone the guard.' : !guard.position.live ? `last seen ${fmtDateTime(guard.position.at)}.` : guard.route ? etaText(guard.route) : 'position shown; no route without the client\u2019s location.'}</p>
      ) : (
        <div>
          <p className="text-xs font-bold text-foreground">Available guards ({available.length})</p>
          {available.length === 0 && <p className="text-xs text-muted-foreground">No guard is free.</p>}
          <ul className="max-h-44 divide-y divide-border overflow-y-auto">
            {available.map((g) => (
              <li key={g.id} className="flex items-center justify-between gap-3 py-1.5 text-xs">
                <span className="min-w-0"><span className="font-semibold text-foreground">{g.name}</span> <span className="text-muted-foreground">{g.source === null ? 'location unavailable' : `${g.distanceM === null ? '' : `${distanceText(g.distanceM)} away, `}${g.source === 'live' ? 'live' : `checked in ${fmtDateTime(g.at)}`}`}</span></span>
                {canDispatch && <button className={btnGhost} onClick={() => onDispatch(g.id)}>Dispatch</button>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
