'use client';

import Image from 'next/image';
import { IMG } from '@/lib/imagery';
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, errorText } from '@/lib/api';
import { ErrorNote, Field, btnPrimary, inputCls } from '@/components/ui/Field';

type Step = 'change_password' | 'mfa_enroll' | 'mfa_verify';

export default function MfaScreen({ step: first, name }: { step: Step; name: string }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>(first);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cur, setCur] = useState('');
  const [pw, setPw] = useState('');
  const [code, setCode] = useState('');
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [recovery, setRecovery] = useState<string[] | null>(null);

  useEffect(() => {
    if (step === 'mfa_enroll' && !setup) api<{ secret: string; qr: string }>('/auth/mfa/setup', { method: 'POST', body: {} }).then(setSetup).catch((e) => setErr(errorText(e)));
  }, [step, setup]);

  const finish = async () => { const me = await api<{ role: string }>('/auth/me'); router.push(me.role === 'client' ? '/client-dashboard' : me.role === 'guard' ? '/guard-dashboard' : '/admin-dashboard'); router.refresh(); };
  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(null); try { await fn(); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); } };

  const changePw = (e: React.FormEvent) => { e.preventDefault(); run(async () => {
    await api('/auth/change-password', { body: { currentPassword: cur, newPassword: pw } });
    const me = await api<{ next: string }>('/auth/me');
    if (me.next === 'done') await finish(); else setStep(me.next as Step);
  }); };
  const enable = (e: React.FormEvent) => { e.preventDefault(); run(async () => { const r = await api<{ recoveryCodes: string[] }>('/auth/mfa/enable', { body: { code } }); setRecovery(r.recoveryCodes); }); };
  const verify = (e: React.FormEvent) => { e.preventDefault(); run(async () => { await api('/auth/mfa/verify', { body: { code } }); await finish(); }); };
  const signOut = async () => { await api('/auth/logout', { method: 'POST', body: {} }).catch(() => null); window.location.href = '/'; };

  return (
    <div className="relative isolate flex min-h-[100dvh] items-center justify-center bg-background p-6">
      <Image src={IMG.mfa.src} alt="" fill priority sizes="100vw" className="-z-20 object-cover" style={{ objectPosition: IMG.mfa.position }} />
      <div aria-hidden className="absolute inset-0 -z-10 bg-[#05080f]/45" />
      <div className="w-full max-w-md bg-card border border-border rounded-2xl p-6 sm:p-8 space-y-5">
        <div>
          <h1 className="text-xl font-extrabold text-foreground">
            {recovery ? 'Save your recovery codes' : step === 'change_password' ? 'Choose a new password' : step === 'mfa_enroll' ? 'Set up two-step sign-in' : 'Enter your code'}
          </h1>
          <p className="text-xs text-muted-foreground mt-1">Signed in as {name}.</p>
        </div>

        {step === 'change_password' && (
          <form onSubmit={changePw} className="space-y-4">
            <p className="text-sm text-muted-foreground">Your account uses a temporary password. Choose your own to continue.</p>
            <Field label="Temporary password"><input className={inputCls} type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} required maxLength={128} /></Field>
            <Field label="New password" hint="At least 12 characters."><input className={inputCls} type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required maxLength={128} /></Field>
            <ErrorNote text={err} />
            <button className={`${btnPrimary} w-full`} disabled={busy}>Save password</button>
          </form>
        )}

        {step === 'mfa_enroll' && !recovery && (
          <form onSubmit={enable} className="space-y-4">
            <p className="text-sm text-muted-foreground">Staff accounts need a second step. Scan this with an authenticator app (Google Authenticator, Microsoft Authenticator, Authy), then type the 6-digit code.</p>
            {setup ? (
              <div className="space-y-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={setup.qr} alt="QR code to add G-Force to your authenticator app" width={192} height={192} className="mx-auto rounded-xl bg-white p-2" />
                <p className="text-center text-2xs text-muted-foreground">Cannot scan? Type this key into the app: <span className="font-mono text-foreground break-all">{setup.secret}</span></p>
              </div>
            ) : <p className="text-xs text-muted-foreground">Preparing...</p>}
            <Field label="6-digit code"><input className={inputCls} inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} required maxLength={7} /></Field>
            <ErrorNote text={err} />
            <button className={`${btnPrimary} w-full`} disabled={busy || !setup}>Turn on</button>
          </form>
        )}

        {recovery && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">If you lose your phone, each of these codes works once. Write them down and keep them somewhere safe. They will not be shown again.</p>
            <ul className="grid grid-cols-2 gap-2 font-mono text-sm text-foreground">{recovery.map((r) => <li key={r} className="rounded-lg border border-border bg-muted px-2 py-1 text-center">{r}</li>)}</ul>
            <button className={`${btnPrimary} w-full`} onClick={() => run(finish)} disabled={busy}>I have saved them, continue</button>
          </div>
        )}

        {step === 'mfa_verify' && (
          <form onSubmit={verify} className="space-y-4">
            <Field label="6-digit code, or a recovery code" hint="Open your authenticator app for the current code.">
              <input className={inputCls} autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} required maxLength={20} />
            </Field>
            <ErrorNote text={err} />
            <button className={`${btnPrimary} w-full`} disabled={busy}>Verify</button>
          </form>
        )}

        <button onClick={signOut} className="w-full text-center text-xs text-muted-foreground underline">Sign out</button>
      </div>
    </div>
  );
}
