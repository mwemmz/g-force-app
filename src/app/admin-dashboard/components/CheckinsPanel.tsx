'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { usePoll } from '@/lib/usePoll';
import { fmtDateTime } from '@/lib/api';
import Pill from '@/components/ui/Pill';
import { ErrorNote } from '@/components/ui/Field';

type Data = {
  onSite: { guardId: string; guardName: string; site: string | null; state: 'in' | 'out'; since: string | null }[];
  recent: { id: string; guardId: string; guardName?: string; kind: 'in' | 'out'; site: string | null; lat: number | null; lng: number | null; note: string | null; at: string }[];
};

const SiteMap = dynamic(() => import('@/components/SiteMap'), { ssr: false, loading: () => <div className="h-full w-full bg-muted" /> });

export default function CheckinsPanel() {
  const [shown, setShown] = useState<string | null>(null);
  const { data, error } = usePoll<Data>('/checkins?limit=100', 10000);
  const inCount = data?.onSite.filter((g) => g.state === 'in').length ?? 0;
  return (
    <div className="mx-auto max-w-screen-xl space-y-4">
      <div><p className="text-xs text-muted-foreground">{data ? `${inCount} of ${data.onSite.length} guards are at their post right now.` : 'Loading...'}</p></div>
      <ErrorNote text={error} />
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-4" aria-label="Who is at their post">
          <h2 className="mb-2 text-sm font-bold text-foreground">At their post now</h2>
          <ul className="divide-y divide-border">
            {data?.onSite.map((g) => (
              <li key={g.guardId} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <span><span className="block font-bold text-foreground">{g.guardName}</span><span className="text-muted-foreground">{g.site ?? 'No site set'}{g.state === 'in' && g.since ? ` · since ${fmtDateTime(g.since)}` : ''}</span></span>
                {g.state === 'in' ? <Pill tone="good">At post</Pill> : <Pill tone="mute">{g.since ? 'Left' : 'No check-in yet'}</Pill>}
              </li>
            ))}
            {data && !data.onSite.length && <li className="py-6 text-center text-sm text-muted-foreground">No active guards.</li>}
          </ul>
        </section>
        <section className="rounded-2xl border border-border bg-card p-4" aria-label="Latest check-ins">
          <h2 className="mb-2 text-sm font-bold text-foreground">Latest activity</h2>
          <ul className="divide-y divide-border">
            {data?.recent.map((r) => (
              <li key={r.id} className="py-2.5 text-xs">
                <p className="text-foreground"><span className="font-bold">{r.guardName}</span> {r.kind === 'in' ? 'arrived at' : 'left'} {r.site ?? 'their post'}</p>
                <p className="text-muted-foreground">{fmtDateTime(r.at)}{r.lat != null && r.lng != null && <> · <button type="button" className="underline" aria-expanded={shown === r.id} onClick={() => setShown(shown === r.id ? null : r.id)}>{shown === r.id ? 'Hide map' : 'Where'}</button></>}{r.note ? ` · ${r.note}` : ''}</p>
                {shown === r.id && r.lat != null && r.lng != null && (
                  <div className="relative mt-2 h-48 overflow-hidden rounded-lg border border-border"><SiteMap label="Where the guard checked in" pins={[{ id: r.id, lat: r.lat, lng: r.lng, label: r.guardName ?? 'Guard', kind: 'guard' }]} className="absolute inset-0" /></div>
                )}
              </li>
            ))}
            {data && !data.recent.length && <li className="py-6 text-center text-sm text-muted-foreground">Nobody has checked in yet.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}
