'use client';

import React, { useEffect, useRef, useState } from 'react';
import { errorText } from '@/lib/api';
import { Camera, FileText, UserRound, X } from '@/components/icons';
import { ErrorNote, Field, btnGhost, btnPrimary, inputCls } from '@/components/ui/Field';

const ROLES = ['patrol', 'access', 'cctv', 'k9', 'supervisor'];
const MAX = 5 * 1024 * 1024;
const EMPTY = { fullName: '', nationalId: '', phone: '', email: '', gender: '', dateOfBirth: '', homeAddress: '', emergencyName: '', emergencyPhone: '', role: 'patrol', site: '', startDate: '' };

/** Phone photos are several MB. Shrinking them here saves data and storage, and drops the hidden location details. */
async function shrink(file: File, max: number): Promise<Blob> {
  if (file.type === 'application/pdf') return file;
  try {
    const img = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const x = c.getContext('2d')!;
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('image'))), 'image/jpeg', 0.85));
  } catch { return file; } // the server checks whatever arrives
}

function Pick({ label, accept, hint, file, onPick, portrait }: { label: string; accept: string; hint: string; file: File | null; onPick: (f: File | null) => void; portrait?: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file || !file.type.startsWith('image/')) { setUrl(null); return; }
    const u = URL.createObjectURL(file); setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const Icon = portrait ? UserRound : FileText;
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-border p-3 hover:bg-muted focus-within:ring-2 focus-within:ring-ring">
      <span className="grid h-20 w-16 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : <Icon size={28} className="text-muted-foreground" aria-hidden />}
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-sm font-bold text-foreground"><Camera size={16} aria-hidden />{file ? `Change ${label}` : `Add ${label}`}</span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">{file ? file.name : hint}</span>
      </span>
      <input type="file" accept={accept} className="sr-only" onChange={(e) => onPick(e.target.files?.[0] ?? null)} />
    </label>
  );
}

export default function GuardOnboardForm({ onClose, onDone }: { onClose: () => void; onDone: (name: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [f, setF] = useState(EMPTY);
  const [portrait, setPortrait] = useState<File | null>(null);
  const [idDoc, setIdDoc] = useState<File | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  const set = (k: keyof typeof EMPTY) => ({ value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value }) });
  const dirty = !!(portrait || idDoc || f.fullName || f.nationalId || f.phone);
  const close = () => { if (!busy && (!dirty || window.confirm('Close without saving this guard?'))) onClose(); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    if (!portrait || !idDoc) { setErr('Add the portrait photo and the ID document at the top of the form.'); ref.current?.scrollTo({ top: 0 }); return; }
    setBusy(true);
    try {
      const [p, d] = await Promise.all([shrink(portrait, 1000), shrink(idDoc, 2000)]);
      if (p.size > MAX || d.size > MAX) throw new Error('Each file must be 5 MB or smaller.');
      const body = new FormData();
      body.set('data', JSON.stringify(Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v))));
      body.set('portrait', p, 'portrait'); body.set('id', d, 'id');
      const res = await fetch('/api/guards/onboard', { method: 'POST', body, credentials: 'same-origin' });
      const out = await res.json().catch(() => null);
      if (!res.ok) throw new Error(out?.error?.issues?.[0]?.message ?? out?.error?.message ?? 'Could not save. Please try again.');
      onDone(f.fullName.trim());
    } catch (e2) { setErr(e2 instanceof Error ? e2.message : errorText(e2)); } finally { setBusy(false); }
  };

  const h = 'mb-3 text-sm font-extrabold text-foreground';
  return (
    <dialog ref={ref} aria-labelledby="onboard-title" onCancel={(e) => { e.preventDefault(); close(); }}
      className="m-0 h-[100dvh] max-h-none w-full max-w-none overflow-y-auto border-border bg-card p-0 text-foreground backdrop:bg-black/70 sm:m-auto sm:h-auto sm:max-h-[90dvh] sm:max-w-2xl sm:rounded-2xl sm:border">
      <form onSubmit={submit}>
        <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-border bg-card px-4 py-3">
          <h2 id="onboard-title" className="flex-1 text-lg font-extrabold">Register a new guard</h2>
          <button type="button" onClick={close} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-lg hover:bg-muted"><X size={22} aria-hidden /></button>
        </header>
        <div className="space-y-6 p-4">
          <p className="rounded-lg border border-border bg-muted px-3 py-2 text-xs font-semibold text-foreground">Use test details only. Real IDs must wait for the legal review.</p>
          <fieldset>
            <legend className={h}>Photo and ID</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <Pick portrait label="portrait photo" accept="image/jpeg,image/png" hint="Face the camera, in uniform" file={portrait} onPick={setPortrait} />
              <Pick label="ID document" accept="image/jpeg,image/png,application/pdf" hint="NRC, passport or licence" file={idDoc} onPick={setIdDoc} />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Stored encrypted. Only supervisors and admins can open the ID.</p>
          </fieldset>
          <fieldset>
            <legend className={h}>Personal details</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Full name"><input className={inputCls} required maxLength={120} autoComplete="off" {...set('fullName')} /></Field>
              <Field label="NRC or passport number"><input className={inputCls} required maxLength={30} autoComplete="off" placeholder="123456/10/1" {...set('nationalId')} /></Field>
              <Field label="Phone number"><input className={inputCls} type="tel" required maxLength={20} autoComplete="off" placeholder="+260971234567" {...set('phone')} /></Field>
              <Field label="Email (optional)"><input className={inputCls} type="email" maxLength={254} autoComplete="off" {...set('email')} /></Field>
              <Field label="Gender (optional)"><select className={inputCls} {...set('gender')}><option value="">Choose</option><option value="male">Male</option><option value="female">Female</option></select></Field>
              <Field label="Date of birth (optional)"><input className={inputCls} type="date" {...set('dateOfBirth')} /></Field>
              <div className="sm:col-span-2"><Field label="Home address (optional)"><input className={inputCls} maxLength={240} autoComplete="off" {...set('homeAddress')} /></Field></div>
            </div>
          </fieldset>
          <fieldset>
            <legend className={h}>Who to call in an emergency</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Their name"><input className={inputCls} required maxLength={120} autoComplete="off" {...set('emergencyName')} /></Field>
              <Field label="Their phone number"><input className={inputCls} type="tel" required maxLength={20} autoComplete="off" {...set('emergencyPhone')} /></Field>
            </div>
          </fieldset>
          <fieldset>
            <legend className={h}>Job</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Role"><select className={`${inputCls} capitalize`} {...set('role')}>{ROLES.map((r) => <option key={r} value={r}>{r === 'cctv' ? 'CCTV' : r === 'k9' ? 'K9' : r}</option>)}</select></Field>
              <Field label="Start date (optional)"><input className={inputCls} type="date" {...set('startDate')} /></Field>
              <div className="sm:col-span-2"><Field label="Site (optional)"><input className={inputCls} maxLength={120} {...set('site')} /></Field></div>
            </div>
          </fieldset>
        </div>
        <footer className="sticky bottom-0 space-y-2 border-t border-border bg-card px-4 py-3">
          <ErrorNote text={err} />
          <div className="flex justify-end gap-2">
            <button type="button" className={btnGhost} onClick={close}>Cancel</button>
            <button className={btnPrimary} disabled={busy}>{busy ? 'Saving...' : 'Register guard'}</button>
          </div>
        </footer>
      </form>
    </dialog>
  );
}
