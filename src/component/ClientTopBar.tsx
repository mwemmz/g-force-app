import React from 'react';
import Link from 'next/link';
import ThemeToggle from './ThemeToggle';
import { CalendarCheck, ChevronLeft, UserRound } from '@/components/icons';

const round = 'grid h-11 w-11 place-items-center rounded-lg border border-foreground/15 bg-card/80 text-foreground transition-transform duration-150 ease-strong active:scale-[0.94]';

export function RoundLink({ href, label, children }: { href: string; label: string; children: React.ReactNode }) {
  return <Link href={href} aria-label={label} className={round}>{children}</Link>;
}

// Row of round buttons across the top of the inner screens: back on the left, two shortcuts on the right.
export default function ClientTopBar({ back = '/client-dashboard', right }: { back?: string; right?: React.ReactNode }) {
  return (
    <div className="mb-5 flex items-center justify-between">
      <RoundLink href={back} label="Back"><ChevronLeft size={22} aria-hidden /></RoundLink>
      <div className="flex gap-2"><ThemeToggle className={round} />{right ?? (<><RoundLink href="/client-dashboard/bookings" label="Bookings"><CalendarCheck size={19} aria-hidden /></RoundLink><RoundLink href="/client-dashboard/profile" label="Profile"><UserRound size={19} aria-hidden /></RoundLink></>)}</div>
    </div>
  );
}
