'use client';

import React, { useState } from 'react';
import { api, errorText, kwacha } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import { SERVICES, serviceLabel } from '@/lib/services';
import Pill from '@/components/ui/Pill';
import { ErrorNote, Field, btnGhost, btnPrimary, inputCls } from '@/components/ui/Field';

type Booking = { id: string; status: string; services: string[]; siteName: string; siteAddress: string; startDate: string; endDate: string; guardsRequested: number; guard: { name: string; phone: string } | null };
const today = () => new Date().toISOString().slice(0, 10);

export default function ClientBookingPanel() {
  const { data, error, reload } = usePoll<Booking[]>('/bookings?limit=50&offset=0', 10000);
  const [sel, setSel] = useState<string[]>([]);
  const [f, setF] = useState({ siteName: '', siteAddress: '', startDate: today(), endDate: '', guardsRequested: 1, notes: '' });
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const est = sel.reduce((n, id) => n + (SERVICES.find((s) => s.id === id)?.priceK ?? 0), 0) * f.guardsRequested;

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(null); setDone(false); setBusy(true);
    try {
      await api('/bookings', { body: { ...f, services: sel, notes: f.notes || undefined } });
      setSel([]); setF({ ...f, siteName: '', siteAddress: '', notes: '' }); setDone(true); reload();
    } catch (e2) { setErr(errorText(e2)); } finally { setBusy(false); }
  }
  async function cancel(id: string) {
    if (!confirm('Cancel this request?')) return;
    try { await api(`/bookings/${id}/transition`, { body: { action: 'cancel' } }); reload(); } catch (e) { setErr(errorText(e)); }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="rounded-2xl border border-border bg-card p-5 space-y-4">
        <h2 className="text-lg font-bold text-foreground">Request a service</h2>
        <fieldset>
          <legend className="mb-2 text-xs font-bold text-foreground">Services</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {SERVICES.map((s) => (
              <label key={s.id} className={`flex cursor-pointer items-start gap-2 rounded-xl border p-3 text-xs ${sel.includes(s.id) ? 'border-primary bg-primary/10' : 'border-border'}`}>
                <input type="checkbox" className="mt-0.5" checked={sel.includes(s.id)} onChange={(e) => setSel(e.target.checked ? [...sel, s.id] : sel.filter((x) => x !== s.id))} />
                <span><span className="block font-bold text-foreground">{s.label}</span><span className="text-muted-foreground">{s.desc}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Site name"><input className={inputCls} required value={f.siteName} onChange={(e) => setF({ ...f, siteName: e.target.value })} maxLength={120} /></Field>
          <Field label="Site address"><input className={inputCls} required value={f.siteAddress} onChange={(e) => setF({ ...f, siteAddress: e.target.value })} maxLength={200} /></Field>
          <Field label="Start date"><input className={inputCls} type="date" required min={today()} value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} /></Field>
          <Field label="End date"><input className={inputCls} type="date" required min={f.startDate} value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} /></Field>
          <Field label="Guards needed"><input className={inputCls} type="number" min={1} max={50} required value={f.guardsRequested} onChange={(e) => setF({ ...f, guardsRequested: Number(e.target.value) })} /></Field>
        </div>
        <Field label="Notes (optional)"><textarea className={inputCls} rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} maxLength={500} /></Field>
        {est > 0 && <p className="text-xs text-muted-foreground">Rough estimate: about {kwacha(est)} per month (about ${Math.round(est / 20).toLocaleString('en-US')}). The final quote comes from G-Force after review.</p>}
        <ErrorNote text={err} />
        {done && <p role="status" className="rounded-xl border border-positive/30 bg-positive/10 px-3 py-2 text-xs text-positive">Request sent. The G-Force team will confirm it.</p>}
        <button className={btnPrimary} disabled={busy || sel.length === 0 || !f.endDate}>{busy ? 'Sending...' : 'Send request'}</button>
      </form>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="mb-3 text-lg font-bold text-foreground">Your bookings</h2>
        <ErrorNote text={error} />
        {data && data.length === 0 && <p className="text-sm text-muted-foreground">No bookings yet.</p>}
        <ul className="space-y-3">
          {data?.map((b) => (
            <li key={b.id} className="rounded-xl border border-border p-3 text-xs">
              <div className="flex items-center gap-2"><Pill status={b.status} /><span className="font-bold text-foreground">{b.siteName}</span></div>
              <p className="mt-1 text-muted-foreground">{b.services.map(serviceLabel).join(', ')} · {b.guardsRequested} guard{b.guardsRequested > 1 ? 's' : ''} · {b.startDate} to {b.endDate}</p>
              {b.guard && <p className="text-muted-foreground">Assigned: {b.guard.name}</p>}
              {b.status === 'requested' && <button className={`${btnGhost} mt-2`} onClick={() => cancel(b.id)}>Cancel request</button>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
