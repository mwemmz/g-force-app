'use client';

import React from 'react';
import { fmtDate } from '@/lib/api';
import { serviceLabel } from '@/lib/services';
import Pill from '@/components/ui/Pill';
import { ListRow, type BarTone } from '@/components/ui/ListPanel';
import { btnGhost, inputCls } from '@/components/ui/Field';

export type Guard = { id: string; fullName: string; role: string; status: string };
export type Booking = {
  id: string; status: string; services: string[]; siteName: string; siteAddress: string; startDate: string; endDate: string; guardsRequested: number;
  client: { name: string; type: string | null; company: string | null }; guard: { id: string; name: string } | null;
};
const TONE: Record<string, BarTone> = { requested: 'warn', confirmed: 'info', assigned: 'info', in_progress: 'good', done: 'mute', cancelled: 'mute' };

export default function BookingRow({ b, guards, picked, onPick, onAct, canCancel }: { b: Booking; guards: Guard[]; picked: string; onPick: (guardId: string) => void; onAct: (body: object) => void; canCancel: boolean }) {
  const actions = (
    <>
      {b.status === 'requested' && <button className={btnGhost} onClick={() => onAct({ action: 'confirm' })}>Confirm</button>}
      {b.status === 'confirmed' && (<>
        <select aria-label={`Guard to assign to ${b.siteName}`} className={`${inputCls} !w-40 !py-1 text-xs`} value={picked} onChange={(e) => onPick(e.target.value)}><option value="">Choose guard</option>{guards.map((g) => <option key={g.id} value={g.id}>{g.fullName}</option>)}</select>
        <button className={btnGhost} disabled={!picked} onClick={() => onAct({ action: 'assign', guardId: picked })}>Assign</button></>)}
      {b.status === 'assigned' && <button className={btnGhost} onClick={() => onAct({ action: 'start' })}>Start</button>}
      {b.status === 'in_progress' && <button className={btnGhost} onClick={() => onAct({ action: 'complete' })}>Complete</button>}
      {canCancel && ['requested', 'confirmed', 'assigned'].includes(b.status) && <button className={btnGhost} onClick={() => { if (confirm('Cancel this booking?')) onAct({ action: 'cancel' }); }}>Cancel</button>}
    </>
  );
  return (
    <ListRow tone={TONE[b.status] ?? 'mute'} aside={actions}>
      <p className="flex flex-wrap items-center gap-2"><span className="text-sm font-bold text-foreground">{b.siteName}</span><Pill status={b.status} /></p>
      <p className="text-xs text-muted-foreground">{b.client.company ? `${b.client.company} (${b.client.name})` : b.client.name} · {b.siteAddress}</p>
      <p className="text-xs text-muted-foreground">{b.services.map(serviceLabel).join(', ')} · {b.guardsRequested} guard{b.guardsRequested > 1 ? 's' : ''} · {fmtDate(b.startDate)} to {fmtDate(b.endDate)}{b.guard ? ` · Guard: ${b.guard.name}` : ''}</p>
    </ListRow>
  );
}
