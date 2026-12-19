'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, errorText } from '@/lib/api';
import { ErrorNote, Field, btnPrimary, inputCls } from '@/components/ui/Field';

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const r = await api<{ role: string; next: string }>('/auth/login', { body: { email, password } });
      if (r.next !== 'done') router.push('/mfa');
      else router.push(r.role === 'client' ? '/client-dashboard' : r.role === 'guard' ? '/guard-dashboard' : '/admin-dashboard');
      router.refresh();
    } catch (e2) {
      setErr(errorText(e2));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label="Email">
        <input className={inputCls} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} />
      </Field>
      <Field label="Password">
        <input className={inputCls} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} maxLength={128} />
      </Field>
      <ErrorNote text={err} />
      <button className={`${btnPrimary} w-full`} disabled={busy || !email || !password}>{busy ? 'Signing in...' : 'Sign in'}</button>
      <p className="text-center text-2xs text-muted-foreground">Staff accounts are created by a G-Force administrator and use two-step sign-in.</p>
    </form>
  );
}
