import React from 'react';
import Link from 'next/link';
import { Menu } from '@/components/icons';
import type { TabItem } from './ClientTabBar';

/** Phone navigation for the control room: the four places used most, with everything else under More. */
export default function StaffTabBar({ items, onMore, moreBadge }: { items: TabItem[]; onMore: () => void; moreBadge?: number }) {
  const main: [string, string][] = [['ops', 'Home'], ['bookings', 'Bookings'], ['messages', 'Groups'], ['c-all', 'Clients']];
  const tabs = main.map(([id, short]) => ({ ...items.find((i) => i.id === id)!, label: short }));
  const inMain = tabs.some((t) => t.active);
  const cell = 'relative flex h-14 w-full flex-col items-center justify-center gap-0.5 text-2xs font-bold';
  const dot = (n?: number) => !!n && <span className="absolute left-1/2 top-1 ml-1.5 grid min-w-4 place-items-center rounded-full bg-danger-solid px-1 text-[10px] font-extrabold leading-4 text-white">{n > 99 ? '99+' : n}</span>;
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-chrome-border bg-chrome pb-[env(safe-area-inset-bottom)] text-white md:hidden">
      <ul className="grid grid-cols-5">
        {tabs.map((t) => { const Icon = t.icon; return (
          <li key={t.id}><Link href={t.href} aria-current={t.active ? 'page' : undefined} className={`${cell} ${t.active ? 'text-[#f4b400]' : 'text-white/70'}`}><Icon size={24} weight={t.active ? 'fill' : 'duotone'} aria-hidden />{t.label}{dot(t.badge)}</Link></li>
        ); })}
        <li><button onClick={onMore} className={`${cell} ${inMain ? 'text-white/70' : 'text-[#f4b400]'}`}><Menu size={24} aria-hidden />More{dot(moreBadge)}</button></li>
      </ul>
    </nav>
  );
}
