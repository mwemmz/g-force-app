'use client';

import React, { useState } from 'react';
import { api, errorText, fmtDate } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import Pill from '@/components/ui/Pill';
import { ErrorNote, Field, btnPrimary, inputCls } from '@/components/ui/Field';

type Data = {
  account: { name: string; email: string; role: string; mfaEnabled: boolean; since: string | null };
  system: { callRecording: boolean; recordingRetentionDays: number; assistantOn: boolean; controlRoomPhone: string | null; escalationSeconds: number };
};
const row = 'flex items-center justify-between gap-3 py-2.5 text-xs';

export default function SettingsPanel() {
  const { data, error } = usePoll<Data>('/settings', 60000);
  const [f, setF] = useState({ currentPassword: '', newPassword: '' });
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const change = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null); setMsg(null); setBusy(true);
    try { await api('/auth/change-password', { body: f }); setF({ currentPassword: '', newPassword: '' }); setMsg('Password changed.'); } catch (e2) { setErr(errorText(e2)); } finally { setBusy(false); }
  };
  const a = data?.account, s = data?.system;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div><h1 className="text-2xl font-extrabold tracking-tight text-foreground">Settings</h1><p className="text-xs text-muted-foreground">Your account and how the system is set up. System values are set by the technical team.</p></div>
      <ErrorNote text={error} />
      <section className="rounded-2xl border border-border bg-card p-4"><h2 className="text-sm font-bold text-foreground">Your account</h2>
        <div className="divide-y divide-border">
          <div className={row}><span className="text-muted-foreground">Name</span><span className="font-bold text-foreground">{a?.name}</span></div>
          <div className={row}><span className="text-muted-foreground">Email</span><span className="font-bold text-foreground">{a?.email}</span></div>
          <div className={row}><span className="text-muted-foreground">Role</span><span className="font-bold capitalize text-foreground">{a?.role}</span></div>
          <div className={row}><span className="text-muted-foreground">Two-step sign-in</span>{a?.mfaEnabled ? <Pill tone="good">On</Pill> : <Pill tone="warn">Not set up</Pill>}</div>
          {a?.since && <div className={row}><span className="text-muted-foreground">Account created</span><span className="font-bold text-foreground">{fmtDate(a.since)}</span></div>}
        </div>
      </section>
      <section className="rounded-2xl border border-border bg-card p-4"><h2 className="text-sm font-bold text-foreground">Change password</h2>
        <form onSubmit={change} className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Current password"><input className={inputCls} type="password" autoComplete="current-password" value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} required /></Field>
          <Field label="New password" hint="At least 12 characters."><input className={inputCls} type="password" autoComplete="new-password" minLength={12} value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} required /></Field>
          <div className="sm:col-span-2 space-y-2"><ErrorNote text={err} />{msg && <p role="status" className="text-xs font-semibold text-positive">{msg}</p>}<button className={btnPrimary} disabled={busy}>Change password</button></div>
        </form>
      </section>
      <section className="rounded-2xl border border-border bg-card p-4"><h2 className="text-sm font-bold text-foreground">System</h2>
        <div className="divide-y divide-border">
          <div className={row}><span className="text-muted-foreground">Call and voicemail recording</span>{s?.callRecording ? <Pill tone="good">On</Pill> : <Pill tone="mute">Off</Pill>}</div>
          <div className={row}><span className="text-muted-foreground">Recordings kept for</span><span className="font-bold text-foreground">{s?.recordingRetentionDays} days</span></div>
          <div className={row}><span className="text-muted-foreground">Ask G-Force assistant</span>{s?.assistantOn ? <Pill tone="good">On</Pill> : <Pill tone="mute">Off</Pill>}</div>
          <div className={row}><span className="text-muted-foreground">Control room phone</span><span className="font-bold text-foreground">{s?.controlRoomPhone ?? 'Not set'}</span></div>
          <div className={row}><span className="text-muted-foreground">Unanswered alert goes to on-call supervisor after</span><span className="font-bold text-foreground">{s?.escalationSeconds} seconds</span></div>
        </div>
      </section>
    </div>
  );
}
