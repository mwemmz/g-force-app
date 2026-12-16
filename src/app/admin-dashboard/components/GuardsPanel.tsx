'use client';

import React, { useState } from 'react';
import { api, errorText } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import Pill from '@/components/ui/Pill';
import { ErrorNote, Field, btnGhost, btnPrimary, inputCls } from '@/components/ui/Field';

type Guard = { id: string; fullName: string; phone: string; role: string; site: string | null; status: string };
const ROLES = ['patrol', 'access', 'cctv', 'k9', 'supervisor'];

export default function GuardsPanel({ canWrite }: { canWrite: boolean }) {
  const { data, error, reload } = usePoll<Guard[]>('/guards', 15000);
  const [f, setF] = useState({ fullName: '', phone: '', role: 'patrol', site: '' });
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    try { await api('/guards', { body: { ...f, site: f.site || undefined } }); setF({ fullName: '', phone: '', role: 'patrol', site: '' }); setOpen(false); reload(); } catch (e2) { setErr(errorText(e2)); }
  };
  const toggle = async (g: Guard) => {
    setErr(null);
    try { await api(`/guards/${g.id}`, { method: 'PATCH', body: { status: g.status === 'active' ? 'inactive' : 'active' } }); reload(); } catch (e2) { setErr(errorText(e2)); }
  };

  return (
    <div className="max-w-screen-xl mx-auto space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div><h1 className="text-2xl font-extrabold text-foreground tracking-tight">Guards</h1>
          <p className="text-xs text-muted-foreground">We keep only name, phone, role and site. No national ID numbers or documents.</p></div>
        {canWrite && <button className={btnPrimary} onClick={() => setOpen((v) => !v)}>{open ? 'Close' : 'Add guard'}</button>}
      </div>
      <ErrorNote text={err ?? error} />
      {open && canWrite && (
        <form onSubmit={add} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 rounded-2xl border border-border bg-card p-4">
          <Field label="Full name"><input className={inputCls} required value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} maxLength={100} /></Field>
          <Field label="Phone"><input className={inputCls} type="tel" required value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} maxLength={20} /></Field>
          <Field label="Role"><select className={inputCls} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{ROLES.map((r) => <option key={r} value={r}>{r}</option>)}</select></Field>
          <Field label="Site (optional)"><input className={inputCls} value={f.site} onChange={(e) => setF({ ...f, site: e.target.value })} maxLength={120} /></Field>
          <div className="flex items-end"><button className={`${btnPrimary} w-full`}>Save guard</button></div>
        </form>
      )}
      <div className="rounded-2xl border border-border bg-card p-4 overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-xs">
          <thead className="text-muted-foreground"><tr><th className="py-2">Name</th><th>Role</th><th>Phone</th><th>Site</th><th>Status</th><th /></tr></thead>
          <tbody>
            {data?.map((g) => (
              <tr key={g.id} className="border-t border-border">
                <td className="py-2 font-bold text-foreground">{g.fullName}</td><td className="capitalize text-muted-foreground">{g.role}</td>
                <td className="text-muted-foreground">{g.phone}</td><td className="text-muted-foreground">{g.site ?? '-'}</td><td><Pill status={g.status} /></td>
                <td className="text-right">{canWrite && <button className={btnGhost} onClick={() => toggle(g)}>{g.status === 'active' ? 'Deactivate' : 'Activate'}</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data && data.length === 0 && <p className="py-4 text-sm text-muted-foreground">No guards yet.</p>}
      </div>
    </div>
  );
}
