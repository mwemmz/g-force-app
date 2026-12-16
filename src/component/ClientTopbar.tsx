'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CalendarCheck, Home, LogOut, Shield, UserRound } from 'lucide-react';
import { api } from '@/lib/api';

interface Props { clientName: string; clientType: 'individual' | 'corporate' | null; companyName?: string | null }

const NAV = [
  { id: 'home', label: 'Home', icon: Home, href: '/client-dashboard' },
  { id: 'bookings', label: 'Bookings', icon: CalendarCheck, href: '/client-dashboard/bookings' },
  { id: 'guard', label: 'My guard', icon: Shield, href: '/client-dashboard/assigned-guard' },
  { id: 'profile', label: 'Profile', icon: UserRound, href: '/client-dashboard/profile' },
];

// Navy bar with the tabs on wider screens; the same tabs sit along the bottom on phones.
export default function ClientTopbar({ clientName, companyName }: Props) {
  const pathname = usePathname();
  const signOut = async () => { await api('/auth/logout', { method: 'POST', body: {} }).catch(() => null); window.location.href = '/'; };
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-chrome-border bg-chrome text-white">
        <div className="mx-auto flex h-16 max-w-4xl items-center gap-3 px-4 sm:px-6">
          <Link href="/client-dashboard" className="flex shrink-0 items-center gap-2" aria-label="G-Force home">
            <Image src="/homepage.png" alt="" width={36} height={36} className="h-9 w-9 rounded-full object-cover" />
            <span className="font-extrabold tracking-tight">G-Force</span>
          </Link>
          <nav className="ml-6 hidden items-center gap-1 md:flex" aria-label="Main">
            {NAV.map((l) => { const on = pathname === l.href; return (
              <Link key={l.id} href={l.href} aria-current={on ? 'page' : undefined}
                className={`flex min-h-10 items-center rounded-lg px-3 text-sm font-semibold transition-colors duration-150 ${on ? 'bg-white/10 text-white' : 'text-white/75 hover:bg-white/10 hover:text-white'}`}>{l.label}</Link>); })}
          </nav>
          <div className="flex-1" />
          <Link href="/client-dashboard/profile" className="hidden text-right text-xs leading-tight text-white/85 sm:block">{clientName}{companyName && <span className="block text-2xs text-white/70">{companyName}</span>}</Link>
          <button onClick={signOut} aria-label="Sign out" className="grid h-10 w-10 place-items-center rounded-lg text-white/75 transition-colors duration-150 hover:bg-white/10 hover:text-white"><LogOut size={17} /></button>
        </div>
      </header>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card md:hidden" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="mx-auto flex max-w-md">
          {NAV.map((l) => { const Icon = l.icon; const on = pathname === l.href; return (
            <Link key={l.id} href={l.href} aria-current={on ? 'page' : undefined}
              className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-2xs font-semibold transition-colors duration-150 ${on ? 'text-foreground' : 'text-muted-foreground'}`}>
              <Icon size={19} className={on ? 'text-foreground' : ''} />{l.label}
              <span className={`mt-0.5 h-0.5 w-5 rounded-full ${on ? 'bg-[#f4b400]' : 'bg-transparent'}`} aria-hidden />
            </Link>); })}
        </div>
      </nav>
    </>
  );
}
