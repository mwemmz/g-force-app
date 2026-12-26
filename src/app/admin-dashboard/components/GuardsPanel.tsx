'use client';

import React, { useState } from 'react';
import { api, errorText } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import Pill from '@/components/ui/Pill';
import { ErrorNote, btnGhost, btnPrimary } from '@/components/ui/Field';
import GuardOnboardForm from './GuardOnboardForm';
import GuardFile from './GuardFile';

type Guard = { id: string; fullName: string; phone: string; role: string; site: string | null; status: string };
export default function GuardsPanel({ canWrite, canDelete = false }: { canWrite: boolean; canDelete?: boolean }) {
  const { data, error, reload } = usePoll<Guard[]>('/guards', 15000);
  const [err, setErr] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const toggle = async (g: Guard) => {
    setErr(null);
    try { await api(`/guards/${g.id}`, { method: 'PATCH', body: { status: g.status === 'active' ? 'inactive' : 'active' } }); reload(); } catch (e2) { setErr(errorText(e2)); }
  };

  return (
    <div className="max-w-screen-xl mx-auto space-y-4">
      <div className="flex justify-end">
        {canWrite && <button className={`${btnPrimary} max-md:w-full`} onClick={() => { setSaved(null); setAdding(true); }}>Register guard</button>}
      </div>
      <ErrorNote text={err ?? error} />
      {saved && <p role="status" className="rounded-lg border border-border bg-card px-3 py-2 text-sm font-semibold text-foreground">{saved} is registered. To let them use the guard app, an admin creates their login under Staff accounts.</p>}
      <ul className="divide-y divide-border rounded-2xl border border-border bg-card px-4">
        {data?.map((g) => (
          <li key={g.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
            <button className="min-h-11 min-w-0 flex-1 text-left" onClick={() => setViewing(g.id)} aria-label={`Open ${g.fullName}`}>
              <span className="block truncate text-sm font-bold text-foreground">{g.fullName}</span>
              <span className="block truncate text-xs text-muted-foreground"><span className="capitalize">{g.role}</span>, {g.phone}{g.site ? `, ${g.site}` : ''}</span>
            </button>
            {g.status !== 'active' && <Pill status={g.status} />}
            {canWrite && <button className={btnGhost} onClick={() => toggle(g)}>{g.status === 'active' ? 'Deactivate' : 'Activate'}</button>}
          </li>
        ))}
        {data && data.length === 0 && <li className="py-4 text-sm text-muted-foreground">No guards yet.</li>}
      </ul>
      {adding && <GuardOnboardForm onClose={() => setAdding(false)} onDone={(name) => { setAdding(false); setSaved(name); reload(); }} />}
      {viewing && <GuardFile id={viewing} canDelete={canDelete} onClose={() => setViewing(null)} />}
    </div>
  );
}
