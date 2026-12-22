'use client';

import React, { useState } from 'react';
import { api, errorText, fmtDate } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import { serviceLabel } from '@/lib/services';
import Pill from '@/components/ui/Pill';
import { ErrorNote, btnGhost, inputCls } from '@/components/ui/Field';

type Guard = { id: string; fullName: string; role: string; status: string };
type Booking = {
  id: string; status: string; services: string[]; siteName: string; siteAddress: string; startDate: string; endDate: string; guardsRequested: number;
  client: { name: string; type: string | null; company: string | null }; guard: { id: string; name: string } | null;
};
const FILTERS: [string, string][] = [['', 'All'], ['requested', 'New'], ['confirmed', 'Confirmed'], ['assigned', 'Assigned'], ['in_progress', 'On duty'], ['done', 'Finished'], ['cancelled', 'Cancelled']];

export default function BookingsPanel({ canCancel }: { canCancel: boolean }) {
  const [status, setStatus] = useState('');
  const bk = usePoll<Booking[]>(`/bookings?limit=100&offset=0${status ? `&status=${status}` : ''}`, 8000);
  const gd = usePoll<Guard[]>('/guards', 30000);
  const [pick, setPick] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const guards = (gd.data ?? []).filter((g) => g.status === 'active');
  const act = async (id: string, body: object) => { setErr(null); try { await api(`/bookings/${id}/transition`, { body }); } catch (e) { setErr(errorText(e)); } bk.reload(); };

  return (
    <div className="mx-auto max-w-screen-xl space-y-4">
      <div><h1 className="text-2xl font-extrabold tracking-tight text-foreground">Bookings</h1><p className="text-xs text-muted-foreground">Confirm requests, assign a guard, then start and finish the job.</p></div>
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter bookings">
        {FILTERS.map(([v, l]) => <button key={v} role="tab" aria-selected={status === v} onClick={() => setStatus(v)} className={`min-h-9 rounded-full border px-3.5 text-xs font-bold ${status === v ? 'border-transparent bg-primary text-primary-foreground' : 'border-border text-foreground hover:bg-muted'}`}>{l}</button>)}
      </div>
      <ErrorNote text={err ?? bk.error} />
      <ul className="space-y-3">
        {bk.data?.map((b) => (
          <li key={b.id} className="rounded-2xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center gap-2"><Pill status={b.status} /><span className="text-xs text-muted-foreground">{fmtDate(b.startDate)} to {fmtDate(b.endDate)} · {b.guardsRequested} guard{b.guardsRequested > 1 ? 's' : ''}</span></div>
            <p className="mt-1.5 text-sm font-bold text-foreground">{b.siteName}</p>
            <p className="text-xs text-muted-foreground">{b.siteAddress}</p>
            <p className="mt-1 text-xs text-foreground">{b.client.company ? `${b.client.company} (${b.client.name})` : b.client.name} · {b.services.map(serviceLabel).join(', ')}{b.guard ? ` · Guard: ${b.guard.name}` : ''}</p>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {b.status === 'requested' && <button className={btnGhost} onClick={() => act(b.id, { action: 'confirm' })}>Confirm</button>}
              {b.status === 'confirmed' && (<>
                <select aria-label="Guard to assign" className={`${inputCls} !w-auto !py-1 text-xs`} value={pick[b.id] ?? ''} onChange={(e) => setPick({ ...pick, [b.id]: e.target.value })}><option value="">Choose guard</option>{guards.map((g) => <option key={g.id} value={g.id}>{g.fullName}</option>)}</select>
                <button className={btnGhost} disabled={!pick[b.id]} onClick={() => act(b.id, { action: 'assign', guardId: pick[b.id] })}>Assign</button></>)}
              {b.status === 'assigned' && <button className={btnGhost} onClick={() => act(b.id, { action: 'start' })}>Start</button>}
              {b.status === 'in_progress' && <button className={btnGhost} onClick={() => act(b.id, { action: 'complete' })}>Finish</button>}
              {canCancel && ['requested', 'confirmed', 'assigned'].includes(b.status) && <button className={btnGhost} onClick={() => { if (confirm('Cancel this booking?')) act(b.id, { action: 'cancel' }); }}>Cancel</button>}
            </div>
          </li>
        ))}
        {bk.data && !bk.data.length && <li className="rounded-2xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">No bookings here.</li>}
      </ul>
    </div>
  );
}
