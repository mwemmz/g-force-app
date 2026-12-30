'use client';

import React, { useState } from 'react';
import { api, errorText, fmtDateTime, fmtDuration } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import Pill from '@/components/ui/Pill';
import SituationBoard from './SituationBoard';
import Link from 'next/link';
import AlertMap from './AlertMap';
import BookingRow, { type Booking, type Guard } from './BookingRow';
import { ListPanel, ListRow, type BarTone } from '@/components/ui/ListPanel';
import { requestCall } from '@/components/CallDock';
import { ErrorNote, btnDanger, btnGhost, inputCls } from '@/components/ui/Field';

type Alert = {
  id: string; type: string; status: string; addressText: string | null; lat: number | null; lng: number | null; triggeredAt: string; acknowledgedAt: string | null;
  escalatedAt: string | null; guard: { id: string; name: string; phone: string } | null; client: { id: string; name: string; type: string | null; company: string | null; phone: string | null };
};
type Overview = {
  kpis: { openAlerts: number; unacknowledged: number; escalatedOpen: number; pendingBookings: number; activeBookings: number; activeGuards: number; avgAckSeconds24h: number; onCallSupervisors: number };
  activity: { id: number; at: string; action: string; entity: string; actorName: string | null; actorRole: string | null }[];
  alerts: Alert[];
};

const TYPE_LABEL: Record<string, string> = { panic: 'Panic', intruder: 'Intruder', fire: 'Fire', medical: 'Medical', other: 'Other', backup: 'Guard needs backup' };
const ACTION_TEXT: Record<string, string> = {
  'alert.triggered': 'Emergency raised', 'alert.located': 'Location received', 'alert.arrived': 'Guard arrived', 'alert.acknowledge': 'Emergency acknowledged', 'alert.dispatch': 'Guard dispatched', 'alert.resolve': 'Emergency resolved',
  'alert.false_alarm': 'Marked false alarm', 'alert.escalated': 'Escalated to on-call supervisor', 'booking.created': 'Booking requested', 'booking.confirm': 'Booking confirmed',
  'booking.assign': 'Guard assigned to booking', 'booking.start': 'Booking started', 'booking.complete': 'Booking completed', 'booking.cancel': 'Booking cancelled',
  'guard.created': 'Guard added', 'guard.updated': 'Guard updated',
  'guard.onboarded': 'Guard registered', 'guard.file_viewed': 'Guard file opened', 'guard.id_viewed': 'Guard ID opened', 'guard.documents_deleted': 'Guard documents deleted',
};

const ALERT_TONE: Record<string, BarTone> = { triggered: 'bad', acknowledged: 'warn', dispatched: 'info', resolved: 'good', false_alarm: 'mute' };
const OPEN = ['triggered', 'acknowledged', 'dispatched'];
const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 1 ? 'just now' : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago`;
};

export default function OpsBoard({ canCancel, canManageStaff = false }: { canCancel: boolean; canManageStaff?: boolean }) {
  const ov = usePoll<Overview>('/ops/overview', 4000);
  const bk = usePoll<Booking[]>('/bookings?limit=50&offset=0', 8000);
  const gd = usePoll<Guard[]>('/guards', 30000);
  const recent = usePoll<Alert[]>('/alerts?limit=20&offset=0', 8000);
  const [err, setErr] = useState<string | null>(null);
  const [pick, setPick] = useState<Record<string, string>>({});
  const [maps, setMaps] = useState<Record<string, boolean>>({});
  const guards = (gd.data ?? []).filter((g) => g.status === 'active');
  const k = ov.data?.kpis;

  const act = async (path: string, body: object) => {
    setErr(null);
    try { await api(path, { body }); await Promise.all([ov.reload(), bk.reload()]); } catch (e) { setErr(errorText(e)); ov.reload(); bk.reload(); }
  };

  // Unanswered first, longest wait at the top: those are the ones that need a person now.
  const open = [...(ov.data?.alerts ?? [])].sort((a, b) => Number(b.status === 'triggered') - Number(a.status === 'triggered') || a.triggeredAt.localeCompare(b.triggeredAt));
  const closed = (recent.data ?? []).filter((a) => !OPEN.includes(a.status)).slice(0, Math.max(0, 5 - open.length));
  const bookings = bk.data ?? [];
  const live = bookings.filter((b) => ['requested', 'confirmed', 'assigned', 'in_progress'].includes(b.status));
  const running = live.filter((b) => b.status === 'in_progress');
  const cover = { onDuty: new Set(running.flatMap((b) => (b.guard ? [b.guard.id] : []))).size, running: running.length, open: live.length };

  const alertRow = (a: Alert) => {
    const isOpen = OPEN.includes(a.status);
    // The map is open by itself on the most urgent emergency; the others open with a tap.
    const showMap = isOpen && (maps[a.id] ?? open[0]?.id === a.id);
    return (
      <ListRow key={a.id} tone={ALERT_TONE[a.status] ?? 'mute'} highlight={a.status === 'triggered'} aside={
        <>
          {isOpen && <button className={btnGhost} aria-expanded={showMap} onClick={() => setMaps({ ...maps, [a.id]: !showMap })}>{showMap ? 'Hide map' : 'Map and route'}</button>}
          {isOpen && <button className={btnGhost} onClick={() => requestCall({ clientId: a.client.id, alertId: a.id })}>Call in app</button>}
          {a.status === 'triggered' && <button className={btnDanger} onClick={() => act(`/alerts/${a.id}/transition`, { action: 'acknowledge' })}>Acknowledge</button>}
          {a.status === 'acknowledged' && (
            <>
              <select aria-label="Guard to dispatch" className={`${inputCls} !w-40 !py-1.5 text-xs`} value={pick[a.id] ?? ''} onChange={(e) => setPick({ ...pick, [a.id]: e.target.value })}>
                <option value="">Choose guard</option>{guards.map((g) => <option key={g.id} value={g.id}>{g.fullName} ({g.role})</option>)}
              </select>
              <button className={btnGhost} disabled={!pick[a.id]} onClick={() => act(`/alerts/${a.id}/transition`, { action: 'dispatch', guardId: pick[a.id] })}>Dispatch</button>
            </>
          )}
          {(a.status === 'acknowledged' || a.status === 'dispatched') && (
            <>
              <button className={btnGhost} onClick={() => act(`/alerts/${a.id}/transition`, { action: 'resolve' })}>Resolve</button>
              <button className={btnGhost} onClick={() => act(`/alerts/${a.id}/transition`, { action: 'false_alarm' })}>False alarm</button>
            </>
          )}
          <time className="min-w-16 text-right text-xs text-muted-foreground" dateTime={a.triggeredAt} title={fmtDateTime(a.triggeredAt)}>{ago(a.triggeredAt)}</time>
        </>
      }>
        <p className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold text-foreground">{TYPE_LABEL[a.type] ?? a.type}</span><Pill status={a.status} />
          {a.escalatedAt && isOpen && <Pill tone="warn">Escalated by SMS</Pill>}
        </p>
        <p className="text-xs text-muted-foreground">
          {a.client.company ? `${a.client.company} (${a.client.name})` : a.client.name} · {a.addressText ?? 'No address on file'}
          {isOpen && a.lat != null && a.lng != null && <> · <a className="underline" target="_blank" rel="noopener noreferrer" href={`https://www.openstreetmap.org/?mlat=${a.lat}&mlon=${a.lng}#map=17/${a.lat}/${a.lng}`}>Open map</a></>}
          {isOpen && a.client.phone && <> · <a className="underline" href={`tel:${a.client.phone}`}>{a.client.phone}</a></>}
          {a.guard && <> · Guard: {a.guard.name}</>}
        </p>
        {showMap && <AlertMap alertId={a.id} canDispatch={a.status === 'triggered' || a.status === 'acknowledged'} onDispatch={(guardId) => act(`/alerts/${a.id}/transition`, { action: 'dispatch', guardId })} />}
      </ListRow>
    );
  };

  return (
    <div className="space-y-3 md:space-y-5">
      {k && <SituationBoard k={k} cover={cover} canManageStaff={canManageStaff} oldestUnansweredAt={open.filter((a) => a.status === 'triggered').map((a) => a.triggeredAt).sort()[0] ?? null} />}
      <ErrorNote text={err ?? ov.error} />

      {open.length > 0 && <Link href="/admin-dashboard?tab=map" className={`${btnGhost} mx-3 inline-block md:mx-6`}>Open the live map and route</Link>}
      {/* Phones show this only when something is open, so the screen stays short. */}
      <ListPanel title={open.length ? 'Emergencies' : 'Latest emergencies'} label="Emergencies" href="/history-audit" className={open.length ? '' : 'hidden md:block'}
        empty={!ov.data ? 'Loading...' : !open.length && !closed.length ? 'No emergencies yet.' : null}>
        {open.map(alertRow)}
        {closed.map(alertRow)}
      </ListPanel>

      <div className="grid grid-cols-1 items-start gap-5 min-[1400px]:grid-cols-3">
        <ListPanel title="Bookings" href="/admin-dashboard?tab=bookings" className="hidden md:block min-[1400px]:col-span-2" empty={!bk.data ? 'Loading...' : !bookings.length ? 'No bookings yet.' : null}>
          {[...live, ...bookings.filter((b) => !live.includes(b))].slice(0, 8).map((b) => (
            <BookingRow key={b.id} b={b} guards={guards} picked={pick[b.id] ?? ''} onPick={(v) => setPick({ ...pick, [b.id]: v })} onAct={(body) => act(`/bookings/${b.id}/transition`, body)} canCancel={canCancel} />
          ))}
        </ListPanel>

        <ListPanel title="Recent activity" empty={!ov.data ? 'Loading...' : !ov.data.activity.length ? 'Nothing yet.' : null}>
          {ov.data?.activity.map((a, n) => (
            <li key={a.id} className={`px-4 py-2.5 text-xs md:px-5 ${n > 4 ? 'hidden md:list-item' : ''}`}>
              <p className="font-bold text-foreground">{ACTION_TEXT[a.action] ?? a.action}</p>
              <p className="text-muted-foreground">{fmtDateTime(a.at)}{a.actorName ? ` · ${a.actorName}` : ''}</p>
            </li>
          ))}
        </ListPanel>
      </div>
    </div>
  );
}
