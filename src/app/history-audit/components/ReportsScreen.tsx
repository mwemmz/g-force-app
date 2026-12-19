'use client';

import React, { useState } from 'react';
import { Download, Printer } from '@/components/icons';
import { fmtDateTime, fmtDuration } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import Pill from '@/components/ui/Pill';
import { ErrorNote, Field, btnGhost, inputCls } from '@/components/ui/Field';

type Summary = {
  from: string; to: string;
  alerts: { byType: { type: string; n: number }[]; total: number; avg_ack: number; p90_ack: number; avg_resolve: number; escalated: number; false_alarms: number };
  bookings: { byStatus: { status: string; n: number }[]; perDay: { day: string; n: number }[] };
};
type Incident = { id: string; type: string; status: string; triggered_at: string; client_name: string; guard_name: string | null; ack_seconds: number | null; resolve_seconds: number | null; escalated_at: string | null };
type AuditRow = { id: number; at: string; action: string; entity: string; actor_role: string | null; actor_name?: string | null; ip?: string | null };

const iso = (d: Date) => d.toISOString().slice(0, 10);

export default function ReportsScreen({ canExport, canAudit }: { canExport: boolean; canAudit: boolean }) {
  const [from, setFrom] = useState(iso(new Date(Date.now() - 30 * 864e5)));
  const [to, setTo] = useState(iso(new Date()));
  const [tab, setTab] = useState<'incidents' | 'audit'>('incidents');
  const q = `from=${from}&to=${to}`;
  const sum = usePoll<Summary>(`/reports/summary?${q}`, 60000);
  const inc = usePoll<Incident[]>(`/reports/incidents?${q}`, 60000);
  const aud = usePoll<AuditRow[]>(canAudit && tab === 'audit' ? '/audit?limit=200&offset=0' : null, 30000);
  const a = sum.data?.alerts;

  return (
    <div className="max-w-screen-xl mx-auto space-y-6 print:text-black">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-extrabold text-foreground tracking-tight">Reports and audit</h1><p className="text-xs text-muted-foreground">Response times are measured from the moment the alert is pressed.</p></div>
        <div className="flex flex-wrap items-end gap-2 print:hidden">
          <Field label="From"><input className={inputCls} type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="To"><input className={inputCls} type="date" value={to} min={from} max={iso(new Date())} onChange={(e) => setTo(e.target.value)} /></Field>
          <button className={btnGhost} onClick={() => window.print()}><Printer size={14} />Print or save as PDF</button>
        </div>
      </div>
      <ErrorNote text={sum.error ?? inc.error} />

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[['Emergencies', a?.total], ['Average first response', a ? fmtDuration(a.avg_ack || null) : undefined], ['Slowest 10% first response', a ? fmtDuration(a.p90_ack || null) : undefined], ['Average time to resolve', a ? fmtDuration(a.avg_resolve || null) : undefined], ['Escalated / false alarms', a ? `${a.escalated} / ${a.false_alarms}` : undefined]].map(([l, v]) => (
          <div key={String(l)} className="rounded-2xl border border-border bg-card p-4"><p className="text-xl font-extrabold text-foreground">{v ?? '-'}</p><p className="text-2xs text-muted-foreground">{l}</p></div>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-4 text-xs"><p className="mb-2 font-bold text-foreground">Emergencies by type</p>{sum.data?.alerts.byType.map((t) => <p key={t.type} className="flex justify-between text-muted-foreground"><span className="capitalize">{t.type}</span><span>{t.n}</span></p>)}{sum.data && !sum.data.alerts.byType.length && <p className="text-muted-foreground">None in this period.</p>}</div>
        <div className="rounded-2xl border border-border bg-card p-4 text-xs"><p className="mb-2 font-bold text-foreground">Bookings by status</p>{sum.data?.bookings.byStatus.map((t) => <p key={t.status} className="flex justify-between text-muted-foreground"><span className="capitalize">{t.status.replace('_', ' ')}</span><span>{t.n}</span></p>)}{sum.data && !sum.data.bookings.byStatus.length && <p className="text-muted-foreground">None in this period.</p>}</div>
      </div>

      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <button className={btnGhost} aria-pressed={tab === 'incidents'} onClick={() => setTab('incidents')}>Incident timeline</button>
        {canAudit && <button className={btnGhost} aria-pressed={tab === 'audit'} onClick={() => setTab('audit')}>Audit log</button>}
        {canExport && (
          <span className="ml-auto flex flex-wrap gap-2">
            <a className={btnGhost} href={`/api/reports/incidents?${q}&format=csv`}><Download size={14} />Incidents CSV</a>
            <a className={btnGhost} href={`/api/reports/bookings?${q}`}><Download size={14} />Bookings CSV</a>
            <a className={btnGhost} href="/api/reports/assignments"><Download size={14} />Guard assignments CSV</a>
          </span>
        )}
      </div>

      {tab === 'incidents' && (
        <div className="rounded-2xl border border-border bg-card p-4 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="text-muted-foreground"><tr><th className="py-2">Raised</th><th>Type</th><th>Client</th><th>Guard</th><th>First response</th><th>Resolved in</th><th>Status</th></tr></thead>
            <tbody>
              {inc.data?.map((i) => (
                <tr key={i.id} className="border-t border-border">
                  <td className="py-2 text-muted-foreground whitespace-nowrap">{fmtDateTime(i.triggered_at)}</td><td className="capitalize text-foreground">{i.type}</td>
                  <td className="text-foreground">{i.client_name}</td><td className="text-muted-foreground">{i.guard_name ?? '-'}</td>
                  <td className="text-muted-foreground">{fmtDuration(i.ack_seconds)}{i.escalated_at ? ' (escalated)' : ''}</td><td className="text-muted-foreground">{fmtDuration(i.resolve_seconds)}</td><td><Pill status={i.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {inc.data && inc.data.length === 0 && <p className="py-4 text-sm text-muted-foreground">No emergencies in this period.</p>}
        </div>
      )}
      {tab === 'audit' && canAudit && (
        <div className="rounded-2xl border border-border bg-card p-4 overflow-x-auto">
          <ErrorNote text={aud.error} />
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="text-muted-foreground"><tr><th className="py-2">When</th><th>Who</th><th>Action</th><th>Item</th></tr></thead>
            <tbody>{aud.data?.map((r) => <tr key={r.id} className="border-t border-border"><td className="py-1.5 text-muted-foreground whitespace-nowrap">{fmtDateTime(r.at)}</td><td className="text-muted-foreground">{r.actor_name ?? r.actor_role ?? 'system'}</td><td className="font-mono text-foreground">{r.action}</td><td className="text-muted-foreground">{r.entity}</td></tr>)}</tbody>
          </table>
          <p className="mt-3 text-2xs text-muted-foreground">The audit log can only be added to. Entries cannot be changed or deleted.</p>
        </div>
      )}
    </div>
  );
}
