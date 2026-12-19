'use client';

import React, { useState } from 'react';
import { api, errorText } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import Pill from '@/components/ui/Pill';
import { ErrorNote, Field, btnGhost, btnPrimary, inputCls } from '@/components/ui/Field';

type User = { id: string; fullName: string; email: string; phone: string | null; role: string; status: string; onCall: boolean; mfaEnabled: boolean };

export default function UsersPanel() {
  const { data, error, reload } = usePoll<User[]>('/admin/users', 20000);
  const guards = usePoll<{ id: string; fullName: string; site: string | null; status: string }[]>('/guards', 60000);
  const [f, setF] = useState({ fullName: '', email: '', phone: '', role: 'operator', guardId: '' });
  const [err, setErr] = useState<string | null>(null);
  const [shown, setShown] = useState<{ email: string; password: string } | null>(null);

  const run = async (fn: () => Promise<void>) => { setErr(null); try { await fn(); await reload(); } catch (e) { setErr(errorText(e)); } };
  const create = (e: React.FormEvent) => { e.preventDefault(); run(async () => {
    const r = await api<{ user: { email: string }; temporaryPassword: string }>('/admin/users', { body: { fullName: f.fullName, email: f.email, role: f.role, phone: f.phone || undefined, ...(f.role === 'guard' ? { guardId: f.guardId } : {}) } });
    setShown({ email: r.user.email, password: r.temporaryPassword }); setF({ fullName: '', email: '', phone: '', role: 'operator', guardId: '' });
  }); };
  const patch = (u: User, body: object, ask?: string) => { if (ask && !confirm(ask)) return; run(async () => {
    const r = await api<{ temporaryPassword?: string }>(`/admin/users/${u.id}`, { method: 'PATCH', body });
    if (r?.temporaryPassword) setShown({ email: u.email, password: r.temporaryPassword });
  }); };

  return (
    <div className="max-w-screen-xl mx-auto space-y-4">
      <div><h1 className="text-2xl font-extrabold text-foreground tracking-tight">Staff accounts</h1>
        <p className="text-xs text-muted-foreground">Staff sign in with a password and an authenticator code. Guards sign in with a password only and can only record shift notes. A temporary password is shown once, so copy it to the person straight away.</p></div>
      <ErrorNote text={err ?? error} />
      {shown && (
        <div role="status" className="rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm text-foreground">
          <p className="font-bold">Temporary password for {shown.email}</p>
          <p className="my-2 select-all font-mono text-base">{shown.password}</p>
          <p className="text-xs text-muted-foreground">It will not be shown again. They must change it at first sign-in.</p>
          <button className={`${btnGhost} mt-2`} onClick={() => setShown(null)}>I have passed it on</button>
        </div>
      )}
      <form onSubmit={create} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 rounded-2xl border border-border bg-card p-4">
        <Field label="Full name"><input className={inputCls} required value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} maxLength={100} /></Field>
        <Field label="Email"><input className={inputCls} type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} maxLength={254} /></Field>
        <Field label="Phone" hint="Needed for SMS escalation"><input className={inputCls} type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} maxLength={20} /></Field>
        <Field label="Role"><select className={inputCls} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="operator">Operator</option><option value="supervisor">Supervisor</option><option value="admin">Admin</option><option value="guard">Guard (shift notes only)</option></select></Field>
        {f.role === 'guard' && <Field label="Guard record" hint="Which guard this login belongs to"><select className={inputCls} required value={f.guardId} onChange={(e) => setF({ ...f, guardId: e.target.value })}><option value="">Choose...</option>{guards.data?.filter((g) => g.status === 'active').map((g) => <option key={g.id} value={g.id}>{g.fullName}{g.site ? ` - ${g.site}` : ''}</option>)}</select></Field>}
        <div className="flex items-end"><button className={`${btnPrimary} w-full`}>Create account</button></div>
      </form>
      <div className="rounded-2xl border border-border bg-card p-4 overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-xs">
          <thead className="text-muted-foreground"><tr><th className="py-2">Name</th><th>Role</th><th>Two-step</th><th>Status</th><th>On call</th><th>Actions</th></tr></thead>
          <tbody>
            {data?.map((u) => (
              <tr key={u.id} className="border-t border-border align-top">
                <td className="py-2"><p className="font-bold text-foreground">{u.fullName}</p><p className="text-muted-foreground">{u.email}</p></td>
                <td className="capitalize text-muted-foreground">{u.role}</td><td>{u.mfaEnabled ? <Pill tone="good">On</Pill> : <Pill tone="warn">Not set up</Pill>}</td>
                <td><Pill status={u.status} /></td>
                <td>{(u.role === 'supervisor' || u.role === 'admin') ? <label className="flex items-center gap-1.5"><input type="checkbox" checked={u.onCall} disabled={!u.phone} onChange={(e) => patch(u, { onCall: e.target.checked })} />{u.phone ? 'Yes' : 'Needs phone'}</label> : '-'}</td>
                <td><div className="flex flex-wrap gap-1.5">
                  <button className={btnGhost} onClick={() => patch(u, { status: u.status === 'active' ? 'disabled' : 'active' }, u.status === 'active' ? `Disable ${u.fullName}? They will be signed out.` : undefined)}>{u.status === 'active' ? 'Disable' : 'Enable'}</button>
                  <button className={btnGhost} onClick={() => patch(u, { resetPassword: true }, `Reset the password for ${u.fullName}? They will be signed out.`)}>Reset password</button>
                  {u.mfaEnabled && <button className={btnGhost} onClick={() => patch(u, { resetMfa: true }, `Reset two-step sign-in for ${u.fullName}?`)}>Reset two-step</button>}
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
