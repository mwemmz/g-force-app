'use client';

import React, { useEffect, useRef, useState } from 'react';
import { api, errorText, fmtDate } from '@/lib/api';
import { UserRound, X } from '@/components/icons';
import { ErrorNote, btnGhost } from '@/components/ui/Field';

type File = { fullName: string; phone: string; role: string; site: string | null; status: string; onboarded: boolean; hasPortrait: boolean; hasId?: boolean; nationalId?: string | null; email?: string | null; gender?: string | null; dateOfBirth?: string | null; homeAddress?: string | null; emergencyName: string | null; emergencyPhone: string | null; startDate: string | null };

export default function GuardFile({ id, canDelete, onClose }: { id: string; canDelete: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [g, setG] = useState<File | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  // Loaded once, not polled: every look at a guard's file is written to the audit log.
  useEffect(() => { api<File>(`/guards/${id}/file`).then(setG).catch((e) => setErr(errorText(e))); }, [id, version]);
  const remove = async () => {
    if (!window.confirm('Delete this photo, ID scan and ID number? This cannot be undone.')) return;
    setErr(null);
    try { await api(`/guards/${id}/documents`, { method: 'DELETE' }); setVersion((v) => v + 1); } catch (e) { setErr(errorText(e)); }
  };
  const rows: [string, React.ReactNode][] = g ? [
    ['Phone', <a key="p" className="underline" href={`tel:${g.phone}`}>{g.phone}</a>],
    ['NRC or passport', g.nationalId], ['Email', g.email], ['Gender', g.gender], ['Date of birth', g.dateOfBirth && fmtDate(g.dateOfBirth)], ['Home address', g.homeAddress],
    ['Emergency contact', g.emergencyName && <span key="e">{g.emergencyName}, <a className="underline" href={`tel:${g.emergencyPhone}`}>{g.emergencyPhone}</a></span>],
    ['Site', g.site], ['Start date', g.startDate && fmtDate(g.startDate)],
  ] : [];
  return (
    <dialog ref={ref} aria-label="Guard file" onClose={onClose} className="m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-md overflow-y-auto rounded-2xl border border-border bg-card p-4 text-foreground backdrop:bg-black/70">
      <div className="flex items-start gap-3">
        <span className="grid h-24 w-20 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {g?.hasPortrait ? <img src={`/api/guards/${id}/documents/portrait`} alt={`Portrait of ${g.fullName}`} className="h-full w-full object-cover" /> : <UserRound size={32} className="text-muted-foreground" aria-hidden />}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-extrabold">{g?.fullName ?? 'Loading...'}</h2>
          {g && <p className="text-xs capitalize text-muted-foreground">{g.role}, {g.status}</p>}
          {g?.hasId && <a className={`${btnGhost} mt-2`} href={`/api/guards/${id}/documents/id`} target="_blank" rel="noopener">Open ID document</a>}
        </div>
        <button autoFocus onClick={() => ref.current?.close()} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-lg hover:bg-muted"><X size={22} aria-hidden /></button>
      </div>
      <ErrorNote text={err} />
      <dl className="mt-4 divide-y divide-border">
        {rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2 text-sm"><dt className="text-muted-foreground">{k}</dt><dd className="min-w-0 break-words text-right font-semibold">{v}</dd></div>)}
      </dl>
      {g && !g.onboarded && <p className="mt-2 text-xs text-muted-foreground">Added before registration forms, so there is no photo or ID on file.</p>}
      {canDelete && g && g.status !== 'active' && (g.hasId || g.hasPortrait) && <button className={`${btnGhost} mt-4 text-danger`} onClick={remove}>Delete photo and ID</button>}
    </dialog>
  );
}
