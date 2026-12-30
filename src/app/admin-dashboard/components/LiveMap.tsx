'use client';

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { api, errorText, fmtDateTime } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import Pill from '@/components/ui/Pill';
import { ErrorNote, btnDanger, btnGhost } from '@/components/ui/Field';
import type { Pin } from '@/components/SiteMap';
import AlertMap from './AlertMap';

const SiteMap = dynamic(() => import('@/components/SiteMap'), { ssr: false, loading: () => <div className="h-full w-full bg-muted" /> });

type Alert = { id: string; type: string; status: string; addressText: string | null; lat: number | null; lng: number | null; triggeredAt: string; client: { name: string; phone: string | null } };
type Fleet = { base: { lat: number; lng: number } | null; guards: { id: string; name: string; position: { lat: number; lng: number } | null; source: 'live' | 'checkin' | null; at: string | null; busy: boolean }[] };

/** The control room's map: every open emergency with its route, or where the guards are when all is quiet. */
export default function LiveMap() {
  const alerts = usePoll<Alert[]>('/alerts?status=open&limit=20&offset=0', 4000);
  const fleet = usePoll<Fleet>('/tracking/fleet', 8000);
  const [sel, setSel] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const seen = useRef(new Set<string>());

  const open = [...(alerts.data ?? [])].sort((a, b) => Number(b.status === 'triggered') - Number(a.status === 'triggered') || a.triggeredAt.localeCompare(b.triggeredAt));
  const current = open.find((a) => a.id === sel) ?? open[0] ?? null;

  // A new emergency takes over the map by itself.
  useEffect(() => {
    const fresh = (alerts.data ?? []).filter((a) => a.status === 'triggered' && !seen.current.has(a.id));
    (alerts.data ?? []).forEach((a) => seen.current.add(a.id));
    if (fresh.length) setSel(fresh[0].id);
  }, [alerts.data]);

  const act = async (id: string, body: object) => {
    setErr(null);
    try { await api(`/alerts/${id}/transition`, { body }); } catch (e) { setErr(errorText(e)); }
    await Promise.all([alerts.reload(), fleet.reload()]);
  };

  const pins: Pin[] = [];
  (fleet.data?.guards ?? []).forEach((g) => { if (g.position) pins.push({ id: g.id, ...g.position, label: `${g.name}${g.source === 'checkin' ? ' (last check-in)' : ''}`, kind: g.source === 'live' ? 'guard' : 'spare' }); });
  if (fleet.data?.base) pins.push({ id: 'base', ...fleet.data.base, label: 'Control room', kind: 'site' });
  const unplaced = (fleet.data?.guards ?? []).filter((g) => !g.position);

  return (
    <div className="space-y-3 px-3 pb-24 md:px-6 md:pb-6">
      <ErrorNote text={err ?? alerts.error ?? fleet.error} />
      {open.length > 1 && (
        <ul aria-label="Open emergencies" className="flex gap-2 overflow-x-auto pb-1">
          {open.map((a) => (
            <li key={a.id}><button onClick={() => setSel(a.id)} aria-pressed={current?.id === a.id} className={`${btnGhost} whitespace-nowrap ${current?.id === a.id ? '!border-[#f4b400]' : ''}`}>{a.client.name} · {a.type}{a.status === 'triggered' ? ' · new' : ''}</button></li>
          ))}
        </ul>
      )}
      {current ? (
        <section aria-label="Emergency on the map" className="rounded-xl border border-border bg-card p-3 md:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex flex-wrap items-center gap-2 text-sm text-foreground">
              <strong className="capitalize">{current.type}</strong><Pill status={current.status} /> {current.client.name} · {current.addressText ?? 'No address on file'} · {fmtDateTime(current.triggeredAt)}
              {current.client.phone && <a className="underline" href={`tel:${current.client.phone}`}>{current.client.phone}</a>}
            </p>
            <span className="flex gap-2">
              {current.status === 'triggered' && <button className={btnDanger} onClick={() => act(current.id, { action: 'acknowledge' })}>Acknowledge</button>}
              {current.status !== 'triggered' && <button className={btnGhost} onClick={() => act(current.id, { action: 'resolve' })}>Resolve</button>}
              {current.status !== 'triggered' && <button className={btnGhost} onClick={() => act(current.id, { action: 'false_alarm' })}>False alarm</button>}
            </span>
          </div>
          <AlertMap key={current.id} tall alertId={current.id} canDispatch={current.status !== 'dispatched'} onDispatch={async (guardId) => {
            if (current.status === 'triggered') await act(current.id, { action: 'acknowledge' });
            await act(current.id, { action: 'dispatch', guardId });
          }} />
        </section>
      ) : (
        <section aria-label="Guards on the map" className="space-y-2">
          <div className="relative h-[65dvh] min-h-80 overflow-hidden rounded-xl border border-border"><SiteMap label="Map of guards" pins={pins} className="absolute inset-0" /></div>
          <p className="text-xs text-muted-foreground">No open emergency. Blue pins are guards sharing their location now; grey pins are their last check-in.
            {unplaced.length > 0 && ` No position for: ${unplaced.map((g) => g.name).join(', ')}.`}</p>
        </section>
      )}
    </div>
  );
}
