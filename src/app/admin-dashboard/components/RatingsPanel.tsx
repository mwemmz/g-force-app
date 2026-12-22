'use client';

import React from 'react';
import { Star } from '@/components/icons';
import { usePoll } from '@/lib/usePoll';
import { fmtDate } from '@/lib/api';
import { ErrorNote } from '@/components/ui/Field';

type Data = {
  summary: { count: number; average: number | null; count30: number; average30: number | null; distribution: Record<string, number> };
  byGuard: { guardId: string; guardName: string; count: number; average: number }[];
  items: { id: string; stars: number; comment: string | null; at: string; client: string; site: string; guardName: string | null }[];
};
export const Stars = ({ n }: { n: number }) => <span className="inline-flex gap-0.5" role="img" aria-label={`${n} out of 5 stars`}>{[1, 2, 3, 4, 5].map((i) => <Star key={i} size={16} weight={i <= n ? 'fill' : 'regular'} className={i <= n ? 'text-gold' : 'text-muted-foreground'} />)}</span>;

export default function RatingsPanel() {
  const { data, error } = usePoll<Data>('/ratings?limit=100', 30000);
  const s = data?.summary;
  const max = Math.max(1, ...Object.values(s?.distribution ?? { 1: 1 }));
  return (
    <div className="mx-auto max-w-screen-xl space-y-4">
      <div><h1 className="text-2xl font-extrabold tracking-tight text-foreground">Ratings and feedback</h1><p className="text-xs text-muted-foreground">Clients rate a guard after each finished booking.</p></div>
      <ErrorNote text={error} />
      {s && (
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs font-bold text-muted-foreground">Average rating</p><p className="mt-1 text-4xl font-extrabold text-foreground">{s.average ?? '-'}<span className="text-base font-bold text-muted-foreground"> / 5</span></p><p className="text-xs text-muted-foreground">{s.count} rating{s.count === 1 ? '' : 's'}{s.average30 != null ? ` · ${s.average30} in the last 30 days` : ''}</p></div>
          <div className="rounded-2xl border border-border bg-card p-4 md:col-span-2" aria-label="Rating spread">
            {[5, 4, 3, 2, 1].map((n) => <div key={n} className="flex items-center gap-2 py-0.5 text-xs"><span className="w-6 font-bold text-foreground">{n}</span><div className="h-2 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-gold" style={{ width: `${((s.distribution[n] ?? 0) / max) * 100}%` }} /></div><span className="w-8 text-right text-muted-foreground">{s.distribution[n] ?? 0}</span></div>)}
          </div>
        </div>
      )}
      {!!data?.byGuard.length && <section className="rounded-2xl border border-border bg-card p-4"><h2 className="mb-2 text-sm font-bold text-foreground">Guards by average rating</h2><ul className="grid gap-2 sm:grid-cols-3">{data.byGuard.map((g) => <li key={g.guardId} className="rounded-xl bg-muted p-3 text-xs"><p className="font-bold text-foreground">{g.guardName}</p><p className="text-muted-foreground">{g.average} / 5 from {g.count}</p></li>)}</ul></section>}
      <section className="rounded-2xl border border-border bg-card p-4" aria-label="Feedback">
        <h2 className="mb-2 text-sm font-bold text-foreground">What clients wrote</h2>
        <ul className="divide-y divide-border">
          {data?.items.map((r) => <li key={r.id} className="py-3 text-xs"><div className="flex flex-wrap items-center gap-2"><Stars n={r.stars} /><span className="font-bold text-foreground">{r.client}</span><span className="text-muted-foreground">{r.site}{r.guardName ? ` · ${r.guardName}` : ''} · {fmtDate(r.at)}</span></div>{r.comment && <p className="mt-1 whitespace-pre-wrap text-foreground">{r.comment}</p>}</li>)}
          {data && !data.items.length && <li className="py-6 text-center text-sm text-muted-foreground">No ratings yet. They appear here once clients rate a finished booking.</li>}
        </ul>
      </section>
    </div>
  );
}
