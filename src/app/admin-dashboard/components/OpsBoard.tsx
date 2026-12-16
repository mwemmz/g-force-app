'use client';

import React, { useState } from 'react';
import { AlertTriangle, CalendarClock, Clock, ShieldCheck, Siren } from 'lucide-react';
import { api, errorText, fmtDateTime, fmtDuration } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import { serviceLabel } from '@/lib/services';
import Pill from '@/components/ui/Pill';
import { ErrorNote, btnDanger, btnGhost, inputCls } from '@/components/ui/Field';

type Guard = { id: string; fullName: string; role: string; site: string | null; status: string };
type Alert = {
  id: string; type: string; status: string; addressText: string | null; lat: number | null; lng: number | null; triggeredAt: string; acknowledgedAt: string | null;
  escalatedAt: string | null; guard: { id: string; name: string; phone: string } | null; client: { name: string; type: string | null; company: string | null; phone: string | null };
};
type Booking = {
  id: string; status: string; services: string[]; siteName: string; siteAddress: string; startDate: string; endDate: string; guardsRequested: number;
  client: { name: string; type: string | null; company: string | null }; guard: { id: string; name: string } | null;
};
type Overview = {
  kpis: { openAlerts: number; unacknowledged: number; escalatedOpen: number; pendingBookings: number; activeBookings: number; activeGuards: number; avgAckSeconds24h: number; onCallSupervisors: number };
  activity: { id: number; at: string; action: string; entity: string; actorName: string | null; actorRole: string | null }[];
  alerts: Alert[];
};

const TYPE_LABEL: Record<string, string> = { panic: 'Panic', intruder: 'Intruder', fire: 'Fire', medical: 'Medical', other: 'Other' };
const ACTION_TEXT: Record<string, string> = {
  'alert.triggered': 'Emergency raised', 'alert.acknowledge': 'Emergency acknowledged', 'alert.dispatch': 'Guard dispatched', 'alert.resolve': 'Emergency resolved',
  'alert.false_alarm': 'Marked false alarm', 'alert.escalated': 'Escalated to on-call supervisor', 'booking.created': 'Booking requested', 'booking.confirm': 'Booking confirmed',
  'booking.assign': 'Guard assigned to booking', 'booking.start': 'Booking started', 'booking.complete': 'Booking completed', 'booking.cancel': 'Booking cancelled',
  'guard.created': 'Guard added', 'guard.updated': 'Guard updated',
};

export default function OpsBoard({ canCancel }: { canCancel: boolean }) {
  const ov = usePoll<Overview>('/ops/overview', 4000);
  const bk = usePoll<Booking[]>('/bookings?limit=50&offset=0', 8000);
  const gd = usePoll<Guard[]>('/guards', 30000);
  const [err, setErr] = useState<string | null>(null);
  const [pick, setPick] = useState<Record<string, string>>({});
  const guards = (gd.data ?? []).filter((g) => g.status === 'active');
  const k = ov.data?.kpis;

  const act = async (path: string, body: object) => {
    setErr(null);
    try { await api(path, { body }); await Promise.all([ov.reload(), bk.reload()]); } catch (e) { setErr(errorText(e)); ov.reload(); bk.reload(); }
  };

  const kpi: [string, string | number, React.ElementType, boolean?][] = k ? [
    ['Open emergencies', k.openAlerts, Siren, k.openAlerts > 0], ['Not yet acknowledged', k.unacknowledged, AlertTriangle, k.unacknowledged > 0],
    ['Bookings to confirm', k.pendingBookings, CalendarClock], ['Active bookings', k.activeBookings, ShieldCheck],
    ['Average first response (24h)', fmtDuration(k.avgAckSeconds24h || null), Clock], ['On-call supervisors', k.onCallSupervisors, ShieldCheck, k.onCallSupervisors === 0],
  ] : [];

  return (
    <div className="max-w-screen-2xl mx-auto space-y-6">
      <div>
        <span className="flex items-center gap-1.5 text-xs text-danger font-bold uppercase tracking-wider"><span className="w-2.5 h-2.5 rounded-full bg-danger-solid motion-safe:animate-pulse" />Control room</span>
        <h1 className="text-2xl font-extrabold text-foreground tracking-tight">Operations</h1>
      </div>
      <ErrorNote text={err ?? ov.error} />
      {k && k.onCallSupervisors === 0 && <p className="rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">No supervisor is marked on call, so unanswered emergencies cannot be escalated by SMS. An admin can set this under Staff accounts.</p>}

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        {kpi.map(([label, v, Icon, hot]) => (
          <div key={label} className={`rounded-2xl border p-4 ${hot ? 'border-danger/40 bg-danger/10' : 'border-border bg-card'}`}>
            <div className="flex items-start justify-between">
              <Icon size={16} className={hot ? 'text-danger' : 'text-primary'} />
              {label.startsWith('Average') && k && k.avgAckSeconds24h > 0 && (
                <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden className="-rotate-90">
                  <circle cx="14" cy="14" r="11" fill="none" stroke="currentColor" strokeWidth="3" className="text-border" />
                  <circle cx="14" cy="14" r="11" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className={k.avgAckSeconds24h > 60 ? 'text-danger' : 'text-primary'}
                    strokeDasharray={`${Math.min(1, k.avgAckSeconds24h / 60) * 69.1} 69.1`} />
                </svg>
              )}
            </div>
            <p className="mt-3 text-4xl font-extrabold leading-none tracking-tight tabular-nums text-foreground">{v}</p>
            <p className="mt-1.5 text-2xs text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>

      <section className="rounded-2xl border border-border bg-card p-4" aria-label="Emergencies">
        <h2 className="mb-3 text-sm font-extrabold text-foreground">Emergencies</h2>
        {ov.data && ov.data.alerts.length === 0 && <p className="text-sm text-muted-foreground">No open emergencies.</p>}
        <ul className="space-y-3">
          {ov.data?.alerts.map((a) => (
            <li key={a.id} className={`rounded-xl border p-3 ${a.status === 'triggered' ? 'border-danger/50 bg-danger/10' : 'border-border bg-muted/40'}`}>
              <div className="flex flex-wrap items-center gap-2">
                <Pill tone="bad">{TYPE_LABEL[a.type] ?? a.type}</Pill><Pill status={a.status} />
                {a.escalatedAt && <Pill tone="warn">Escalated by SMS</Pill>}
                <span className="ml-auto text-2xs text-muted-foreground">{fmtDateTime(a.triggeredAt)}</span>
              </div>
              <p className="mt-2 text-sm font-bold text-foreground">{a.client.company ? `${a.client.company} (${a.client.name})` : a.client.name}</p>
              <p className="text-xs text-muted-foreground">
                {a.addressText ?? 'No address on file'}
                {a.lat != null && a.lng != null && <> · <a className="underline" target="_blank" rel="noopener noreferrer" href={`https://www.openstreetmap.org/?mlat=${a.lat}&mlon=${a.lng}#map=17/${a.lat}/${a.lng}`}>Open map</a></>}
                {a.client.phone && <> · <a className="underline" href={`tel:${a.client.phone}`}>{a.client.phone}</a></>}
              </p>
              {a.guard && <p className="text-xs text-muted-foreground">Guard: {a.guard.name}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {a.status === 'triggered' && <button className={btnDanger} onClick={() => act(`/alerts/${a.id}/transition`, { action: 'acknowledge' })}>Acknowledge</button>}
                {(a.status === 'acknowledged' || a.status === 'dispatched') && (
                  <>
                    {a.status === 'acknowledged' && (
                      <>
                        <select aria-label="Guard to dispatch" className={`${inputCls} !w-auto !py-1.5 text-xs`} value={pick[a.id] ?? ''} onChange={(e) => setPick({ ...pick, [a.id]: e.target.value })}>
                          <option value="">Choose guard</option>{guards.map((g) => <option key={g.id} value={g.id}>{g.fullName} ({g.role})</option>)}
                        </select>
                        <button className={btnGhost} disabled={!pick[a.id]} onClick={() => act(`/alerts/${a.id}/transition`, { action: 'dispatch', guardId: pick[a.id] })}>Dispatch</button>
                      </>
                    )}
                    <button className={btnGhost} onClick={() => act(`/alerts/${a.id}/transition`, { action: 'resolve' })}>Resolve</button>
                    <button className={btnGhost} onClick={() => act(`/alerts/${a.id}/transition`, { action: 'false_alarm' })}>False alarm</button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <section className="xl:col-span-2 rounded-2xl border border-border bg-card p-4 overflow-x-auto" aria-label="Bookings">
          <h2 className="mb-3 text-sm font-extrabold text-foreground">Bookings</h2>
          {bk.data && bk.data.length === 0 && <p className="text-sm text-muted-foreground">No bookings yet.</p>}
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="text-muted-foreground"><tr><th className="py-2 pr-3">Client and site</th><th className="pr-3">Services</th><th className="pr-3">Dates</th><th className="pr-3">Status</th><th>Action</th></tr></thead>
            <tbody>
              {bk.data?.map((b) => (
                <tr key={b.id} className="border-t border-border align-top">
                  <td className="py-2 pr-3"><p className="font-bold text-foreground">{b.client.company ?? b.client.name}</p><p className="text-muted-foreground">{b.siteName}</p></td>
                  <td className="pr-3 text-muted-foreground">{b.services.map(serviceLabel).join(', ')}<br />{b.guardsRequested} guard{b.guardsRequested > 1 ? 's' : ''}</td>
                  <td className="pr-3 text-muted-foreground whitespace-nowrap">{b.startDate}<br />to {b.endDate}</td>
                  <td className="pr-3"><Pill status={b.status} />{b.guard && <p className="mt-1 text-muted-foreground">{b.guard.name}</p>}</td>
                  <td>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {b.status === 'requested' && <button className={btnGhost} onClick={() => act(`/bookings/${b.id}/transition`, { action: 'confirm' })}>Confirm</button>}
                      {b.status === 'confirmed' && (
                        <>
                          <select aria-label="Guard to assign" className={`${inputCls} !w-auto !py-1 text-xs`} value={pick[b.id] ?? ''} onChange={(e) => setPick({ ...pick, [b.id]: e.target.value })}>
                            <option value="">Guard</option>{guards.map((g) => <option key={g.id} value={g.id}>{g.fullName}</option>)}
                          </select>
                          <button className={btnGhost} disabled={!pick[b.id]} onClick={() => act(`/bookings/${b.id}/transition`, { action: 'assign', guardId: pick[b.id] })}>Assign</button>
                        </>
                      )}
                      {b.status === 'assigned' && <button className={btnGhost} onClick={() => act(`/bookings/${b.id}/transition`, { action: 'start' })}>Start</button>}
                      {b.status === 'in_progress' && <button className={btnGhost} onClick={() => act(`/bookings/${b.id}/transition`, { action: 'complete' })}>Complete</button>}
                      {canCancel && ['requested', 'confirmed', 'assigned'].includes(b.status) && <button className={btnGhost} onClick={() => { if (confirm('Cancel this booking?')) act(`/bookings/${b.id}/transition`, { action: 'cancel' }); }}>Cancel</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="rounded-2xl border border-border bg-card p-4" aria-label="Recent activity">
          <h2 className="mb-3 text-sm font-extrabold text-foreground">Recent activity</h2>
          <ul className="space-y-3">
            {ov.data?.activity.map((a) => (
              <li key={a.id} className="text-xs">
                <p className="font-bold text-foreground">{ACTION_TEXT[a.action] ?? a.action}</p>
                <p className="text-muted-foreground">{fmtDateTime(a.at)}{a.actorName ? ` · ${a.actorName}` : ''}</p>
              </li>
            ))}
            {ov.data && ov.data.activity.length === 0 && <li className="text-sm text-muted-foreground">Nothing yet.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}
