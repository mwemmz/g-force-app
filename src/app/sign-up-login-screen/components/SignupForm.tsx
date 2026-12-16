'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, errorText } from '@/lib/api';
import { ErrorNote, Field, btnPrimary, inputCls } from '@/components/ui/Field';

export default function SignupForm() {
  const router = useRouter();
  const [f, setF] = useState({ clientType: 'individual', fullName: '', companyName: '', email: '', phone: '', password: '' });
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      await api('/auth/register', { body: { ...f, companyName: f.clientType === 'corporate' ? f.companyName : undefined, consent } });
      router.push('/client-dashboard');
      router.refresh();
    } catch (e2) {
      setErr(errorText(e2));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Account type">
        {(['individual', 'corporate'] as const).map((t) => (
          <button type="button" key={t} role="radio" aria-checked={f.clientType === t} onClick={() => setF({ ...f, clientType: t })}
            className={`rounded-xl border px-3 py-2 text-xs font-bold capitalize ${f.clientType === t ? 'border-primary bg-primary/15 text-foreground' : 'border-border text-muted-foreground'}`}>
            {t}
          </button>
        ))}
      </div>
      <Field label="Your full name"><input className={inputCls} required value={f.fullName} onChange={set('fullName')} maxLength={100} autoComplete="name" /></Field>
      {f.clientType === 'corporate' && <Field label="Company name"><input className={inputCls} required value={f.companyName} onChange={set('companyName')} maxLength={120} autoComplete="organization" /></Field>}
      <Field label="Email"><input className={inputCls} type="email" required value={f.email} onChange={set('email')} maxLength={254} autoComplete="email" /></Field>
      <Field label="Phone" hint="For example +260 97 123 4567. We use it to reach you about alerts and bookings.">
        <input className={inputCls} type="tel" required value={f.phone} onChange={set('phone')} maxLength={20} autoComplete="tel" />
      </Field>
      <Field label="Password" hint="At least 12 characters. A few random words work well.">
        <input className={inputCls} type="password" required value={f.password} onChange={set('password')} maxLength={128} autoComplete="new-password" />
      </Field>
      <label className="flex items-start gap-2 text-xs text-muted-foreground">
        <input type="checkbox" className="mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>
          I agree that G-Force may store my name, phone number and site details to provide security services, and my location when I press an emergency
          button. I can ask for my data to be removed at any time.
        </span>
      </label>
      <ErrorNote text={err} />
      <button className={`${btnPrimary} w-full`} disabled={busy || !consent}>{busy ? 'Creating account...' : 'Create account'}</button>
    </form>
  );
}
