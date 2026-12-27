import React from 'react';
import Link from 'next/link';

const BAR = { bad: 'bg-danger-solid', warn: 'bg-[#f4a100]', good: 'bg-[#12b76a]', info: 'bg-[#3b82f6]', mute: 'bg-[#98a2b3]' };
export type BarTone = keyof typeof BAR;

/** A white panel with a titled header and one row per record. */
export function ListPanel({ title, href, empty, label, className = '', children }: { title: string; href?: string; empty?: string | null; label?: string; className?: string; children?: React.ReactNode }) {
  return (
    <section aria-label={label ?? title} className={`overflow-hidden rounded-xl border border-border bg-card shadow-sm ${className}`}>
      <div className="flex min-h-14 items-center justify-between gap-3 border-b border-border bg-muted px-4 md:px-5">
        <h2 className="text-base font-bold text-foreground">{title}</h2>
        {href && <Link href={href} className="text-sm font-semibold text-muted-foreground hover:text-foreground">View all</Link>}
      </div>
      {empty ? <p className="px-5 py-6 text-sm text-muted-foreground">{empty}</p> : <ul className="divide-y divide-border">{children}</ul>}
    </section>
  );
}

export function ListRow({ tone, children, aside, highlight }: { tone: BarTone; children: React.ReactNode; aside?: React.ReactNode; highlight?: boolean }) {
  return (
    <li className={`flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:px-5 ${highlight ? 'bg-danger/5' : ''}`}>
      <span aria-hidden className={`w-1 self-stretch rounded-full ${BAR[tone]}`} />
      <div className="min-w-0 flex-1 basis-56">{children}</div>
      {aside && <div className="ml-5 flex flex-wrap items-center justify-end gap-1.5 md:ml-0">{aside}</div>}
    </li>
  );
}
