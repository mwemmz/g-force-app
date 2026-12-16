'use client';

import React, { useState } from 'react';
import { api, errorText, kwacha } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import { SERVICES, serviceLabel } from '@/lib/services';
import Pill from '@/components/ui/Pill';

import { ErrorNote, Field, btnGhost, btnPrimary, inputCls } from '@/components/ui/Field';

type Booking = { id: string; status: string; services: string[]; siteName: string; siteAddress: string; startDate: string; endDate: string; guardsRequested: number; guard: { name: string; phone: string } | null };
const BUCKETS = { all: null, active: ['in_progress', 'assigned'], waiting: ['requested', 'confirmed'], past: ['done', 'cancelled'] } as const;
const VIEWS = [['all', 'All'], ['active', 'Active'], ['waiting', 'Waiting'], ['past', 'Past']] as const;
const today = () => new Date().toISOString().slice(0, 10);

export default function ClientBookingPanel() {
  const { data, error, reload } = usePoll<Booking[]>('/bookings?limit=50&offset=0', 10000);
  const [sel, setSel] = useState<string[]>([]);
  const [f, setF] = useState({ siteName: '', siteAddress: '', startDate: today(), endDate: '', guardsRequested: 1, notes: '' });
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<'all' | 'active' | 'waiting' | 'past'>('all');
  const all = data ?? [];
  const shown = all.filter((b) => { const g = BUCKETS[view]; return !g || (g as readonly string[]).includes(b.status); });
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
      <section aria-label="Bookings" className="rounded-2xl border border-border bg-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-foreground">Your bookings</h2>
          <div className="flex gap-1" role="tablist" aria-label="Show bookings">
            {VIEWS.map(([id, label]) => (
              <button key={id} role="tab" aria-selected={view === id} onClick={() => setView(id)}
                className={`min-h-9 rounded-lg px-3 text-xs font-bold transition-[background-color,color,transform] duration-150 ease-strong active:scale-[0.97] ${view === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}>{label}</button>
            ))}
          </div>
        </div>
        <ErrorNote text={error} />
        {data && shown.length === 0 && <p className="text-sm text-muted-foreground">Nothing here yet.</p>}
        <ul className="divide-y divide-border">
          {shown.map((b) => (
            <li key={b.id} className="py-3 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">{b.siteName}</p>
                  <p className="text-xs text-muted-foreground">{b.services.map(serviceLabel).join(', ')} · {b.guardsRequested} guard{b.guardsRequested > 1 ? 's' : ''}</p>
                  <p className="text-xs text-muted-foreground">{b.startDate} to {b.endDate}{b.guard ? ` · Guard: ${b.guard.name}` : ''}</p>
                </div>
                <Pill status={b.status} />
              </div>
              {b.status === 'requested' && <button className={`${btnGhost} mt-2`} onClick={() => cancel(b.id)}>Cancel request</button>}
            </li>
          ))}
        </ul>
      </section>

      <form onSubmit={submit} className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <h2 className="text-base font-semibold text-foreground">Request a service</h2>
        <fieldset>
          <legend className="mb-2 text-xs font-bold text-foreground">Services</legend>
          <div className="grid gap-2">
            {SERVICES.map((s) => (
              <label key={s.id} className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-2xl border p-3 text-xs ${sel.includes(s.id) ? 'border-primary bg-primary/10' : 'border-border'}`}>
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#13203c]" checked={sel.includes(s.id)} onChange={(e) => setSel(e.target.checked ? [...sel, s.id] : sel.filter((x) => x !== s.id))} />
                <span><span className="block font-bold text-foreground">{s.label}</span><span className="text-muted-foreground">{s.desc}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-3">
          <Field label="Site name"><input className={inputCls} required value={f.siteName} onChange={(e) => setF({ ...f, siteName: e.target.value })} maxLength={120} /></Field>
          <Field label="Site address"><input className={inputCls} required value={f.siteAddress} onChange={(e) => setF({ ...f, siteAddress: e.target.value })} maxLength={200} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start date"><input className={inputCls} type="date" required min={today()} value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} /></Field>
            <Field label="End date"><input className={inputCls} type="date" required min={f.startDate} value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} /></Field>
          </div>
          <Field label="Guards needed"><input className={inputCls} type="number" min={1} max={50} required value={f.guardsRequested} onChange={(e) => setF({ ...f, guardsRequested: Number(e.target.value) })} /></Field>
        </div>
        <Field label="Notes (optional)"><textarea className={inputCls} rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} maxLength={500} /></Field>
        {est > 0 && <p className="text-xs text-muted-foreground">Rough estimate: about {kwacha(est)} per month (about ${Math.round(est / 20).toLocaleString('en-US')}). The final quote comes from G-Force after review.</p>}
        <ErrorNote text={err} />
        {done && <p role="status" className="rounded-xl border border-positive/30 bg-positive/10 px-3 py-2 text-xs text-positive">Request sent. The G-Force team will confirm it.</p>}
        <button className={btnPrimary} disabled={busy || sel.length === 0 || !f.endDate}>{busy ? 'Sending...' : 'Send request'}</button>
      </form>
    </div>
  );
}
