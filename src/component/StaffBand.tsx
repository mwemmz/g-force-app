import React from 'react';

/** The dark band at the top of every control-room screen: title, one line of context, and whatever figures belong to it. */
export default function StaffBand({ title, sub, aside, children, className = '' }: { title: string; sub?: string; aside?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return (
    <header className={`gf-band -mx-3 -mt-3 border-b-2 border-[#f4b400]/60 px-4 py-5 md:-mx-6 md:!-mt-6 md:px-6 md:py-6 ${className}`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">{title}</h1>
          {sub && <p className="mt-1 text-sm text-white/75">{sub}</p>}
        </div>
        {aside}
      </div>
      {children}
    </header>
  );
}
