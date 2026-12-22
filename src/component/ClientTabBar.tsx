import React from 'react';
import Link from 'next/link';

export type TabItem = { id: string; label: string; icon: React.ElementType; href: string; active: boolean; badge?: number };

// The floating white pill at the bottom of the phone screens: five round targets, the current one filled navy.
export default function ClientTabBar({ items }: { items: TabItem[] }) {
  return (
    <nav aria-label="Main" className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:hidden">
      <ul className="pointer-events-auto mx-auto flex max-w-md items-center justify-between rounded-xl border border-foreground/10 bg-card/95 p-2 shadow-[0_10px_34px_rgba(0,0,0,0.6)] backdrop-blur">
        {items.map((i) => { const Icon = i.icon; return (
          <li key={i.id}>
            <Link href={i.href} aria-label={i.badge ? `${i.label}, ${i.badge} new` : i.label} aria-current={i.active ? 'page' : undefined}
              className={`relative grid h-12 w-12 place-items-center rounded-lg transition-[transform,background-color,color] duration-150 ease-strong active:scale-[0.92] ${i.active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
              <Icon size={24} weight={i.active ? "fill" : "duotone"} aria-hidden />
              {!!i.badge && <span aria-hidden className="absolute right-0.5 top-0.5 grid min-w-5 place-items-center rounded-full bg-danger-solid px-1 text-2xs font-extrabold leading-5 text-white">{i.badge > 99 ? '99+' : i.badge}</span>}
            </Link>
          </li>); })}
      </ul>
    </nav>
  );
}
