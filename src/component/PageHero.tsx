import React from 'react';
import Image from 'next/image';
import type { Img } from '@/lib/imagery';

/** Header band for a screen: a photograph with the title on the dark left side and optional actions on the right. */
export default function PageHero({ img, title, sub, children, className = '' }: { img: Img; title: string; sub?: string; children?: React.ReactNode; className?: string }) {
  return (
    <header className={`relative isolate flex min-h-[132px] items-end justify-between gap-4 overflow-hidden rounded-xl border border-white/10 bg-[color:var(--hero-ink)] p-4 lg:min-h-[180px] lg:p-6 ${className}`}>
      <Image src={img.src} alt="" fill sizes="(min-width: 1024px) 70vw, 100vw" className="-z-20 object-cover" style={{ objectPosition: img.position }} />
      <div aria-hidden className="absolute inset-0 -z-10" style={{ backgroundImage: 'linear-gradient(to right, color-mix(in srgb, var(--hero-ink) 80%, transparent), color-mix(in srgb, var(--hero-ink) 35%, transparent), transparent)' }} />
      <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-1/2" style={{ backgroundImage: 'linear-gradient(to top, color-mix(in srgb, var(--hero-ink) 80%, transparent), transparent)' }} />
      <div className="min-w-0">
        <h1 className="font-display text-xl sm:text-2xl font-extrabold leading-tight tracking-tight text-white lg:text-4xl">{title}</h1>
        {sub && <p className="mt-1 max-w-md text-xs text-white/70 lg:text-sm">{sub}</p>}
      </div>
      {children && <div className="shrink-0 text-right">{children}</div>}
    </header>
  );
}
