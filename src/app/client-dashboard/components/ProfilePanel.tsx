'use client';

import { turnOff } from '@/lib/push';
import React, { useState } from 'react';
import { api, errorText } from '@/lib/api';
import { LogOut } from '@/components/icons';
import PageHero from '@/components/PageHero';
import { IMG } from '@/lib/imagery';
import { ErrorNote, Field, inputCls } from '@/components/ui/Field';
import type { PageUser } from '@/server/page-session';

export default function ProfilePanel({ user }: { user: PageUser }) {
  const [cur, setCur] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setErr(null); setOk(false);
    try { await api('/auth/change-password', { body: { currentPassword: cur, newPassword: pw } }); setCur(''); setPw(''); setOk(true); } catch (e2) { setErr(errorText(e2)); }
  }
  return (
    <>
      <PageHero img={IMG.profile} title={user.fullName} sub={`${user.clientType ?? 'client'} client${user.companyName ? ` · ${user.companyName}` : ''}`}>
        <div className="grid h-14 w-14 place-items-center rounded-xl bg-primary font-extrabold text-primary-foreground">{user.fullName.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}</div>
      </PageHero>
      <div className="gf-panel space-y-3 p-5">
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div><dt className="text-xs text-muted-foreground">Email</dt><dd className="text-foreground">{user.email}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Phone</dt><dd className="text-foreground">{user.phone ?? '-'}</dd></div>
        </dl>
        <p className="text-xs text-muted-foreground">G-Force keeps only your name, phone, email and site details, plus your location when you press an emergency button. To correct or remove your data, contact the G-Force office.</p>
      </div>
      <form onSubmit={save} className="gf-panel space-y-4 p-5">
        <h2 className="text-lg font-bold text-foreground">Change password</h2>
        <Field label="Current password"><input className={inputCls} type="password" autoComplete="current-password" required value={cur} onChange={(e) => setCur(e.target.value)} maxLength={128} /></Field>
        <Field label="New password" hint="At least 12 characters. Other devices will be signed out."><input className={inputCls} type="password" autoComplete="new-password" required value={pw} onChange={(e) => setPw(e.target.value)} maxLength={128} /></Field>
        <ErrorNote text={err} />
        {ok && <p role="status" className="text-xs text-positive">Password changed.</p>}
        <button className="inline-flex h-12 w-full items-center justify-center rounded-lg bg-primary text-sm font-extrabold text-primary-foreground transition-transform duration-150 ease-strong active:scale-[0.97]">Change password</button>
      </form>
      <button onClick={async () => { await turnOff().catch(() => null); await api('/auth/logout', { method: 'POST', body: {} }).catch(() => null); window.location.href = '/'; }} className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-foreground lg:col-span-2 lg:mx-auto lg:max-w-sm text-sm font-extrabold text-card transition-transform duration-150 ease-strong active:scale-[0.97]"><LogOut size={17} aria-hidden />Sign out</button>
    </>
  );
}
