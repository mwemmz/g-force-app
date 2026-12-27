'use client';

import React, { useState } from 'react';
import { api, errorText } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import { ErrorNote } from '@/components/ui/Field';
import { ListPanel } from '@/components/ui/ListPanel';
import BookingRow, { type Booking, type Guard } from './BookingRow';

const FILTERS: [string, string][] = [['', 'All'], ['requested', 'Requested'], ['confirmed', 'Confirmed'], ['assigned', 'Assigned'], ['in_progress', 'In progress'], ['done', 'Done'], ['cancelled', 'Cancelled']];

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
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter bookings">
        {FILTERS.map(([v, l]) => <button key={v} role="tab" aria-selected={status === v} onClick={() => setStatus(v)} className={`min-h-9 rounded-full border px-3.5 text-xs font-bold ${status === v ? 'border-transparent bg-primary text-primary-foreground' : 'border-border text-foreground hover:bg-muted'}`}>{l}</button>)}
      </div>
      <ErrorNote text={err ?? bk.error} />
      <ListPanel title="Bookings" empty={bk.data && !bk.data.length ? 'No bookings here.' : null}>
        {bk.data?.map((b) => <BookingRow key={b.id} b={b} guards={guards} picked={pick[b.id] ?? ''} onPick={(v) => setPick({ ...pick, [b.id]: v })} onAct={(body) => act(b.id, body)} canCancel={canCancel} />)}
      </ListPanel>
    </div>
  );
}
