'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AlertTriangle, CalendarCheck, Home, LogOut, Shield, UserRound } from 'lucide-react';
import { api } from '@/lib/api';

interface Props { clientName: string; clientType: 'individual' | 'corporate' | null; companyName?: string | null }

const NAV = [
  { id: 'home', label: 'Overview', icon: Home, href: '/client-dashboard' },
  { id: 'bookings', label: 'Bookings', icon: CalendarCheck, href: '/client-dashboard/bookings' },
  { id: 'guard', label: 'Guard', icon: Shield, href: '/client-dashboard/assigned-guard' },
  { id: 'profile', label: 'Profile', icon: UserRound, href: '/client-dashboard/profile' },
];

export default function ClientTopbar({ clientName, clientType, companyName }: Props) {
  const pathname = usePathname();
  const signOut = async () => { await api('/auth/logout', { method: 'POST', body: {} }).catch(() => null); window.location.href = '/'; };
  const initials = clientName.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase();

  return (
    <>
    <header className="bg-chrome border-b border-chrome-border sticky top-0 z-40 text-white">
      <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-3">
        <Link href="/client-dashboard" className="flex shrink-0 items-center gap-2" aria-label="G-Force overview">
          <Image src="/homepage.png" alt="" width={36} height={36} className="h-9 w-9 rounded-full object-cover" />
          <span className="font-extrabold tracking-tight">G-Force</span>
        </Link>
        <nav className="hidden lg:flex items-center gap-1 ml-6" aria-label="Main">
          {NAV.map((l) => { const Icon = l.icon; return (
            <Link key={l.id} href={l.href} aria-current={pathname === l.href ? 'page' : undefined}
              className={`flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors duration-150 ${pathname === l.href ? 'bg-white/10 text-white' : 'text-white/75 hover:bg-white/10 hover:text-white'}`}>
              <Icon size={15} />{l.label}
            </Link>); })}
        </nav>
        <div className="flex-1" />
        <Link href="/client-dashboard#emergency-sos" className="flex min-h-10 items-center gap-2 rounded-lg bg-danger-solid px-3 py-2 text-xs font-extrabold text-white transition-[transform,opacity] duration-150 ease-strong hover:opacity-90 active:scale-[0.97] sm:px-4" aria-label="Go to emergency button">
          <AlertTriangle size={16} /><span className="hidden sm:inline">Emergency</span><span className="sm:hidden">SOS</span>
        </Link>
        <span className="hidden sm:inline rounded-lg border border-white/20 px-2.5 py-1 text-xs font-semibold capitalize text-white/80">{clientType ?? 'client'}</span>
        <Link href="/client-dashboard/profile" className="flex items-center gap-2 rounded-lg p-1 transition-colors duration-150 hover:bg-white/10" aria-label="Open profile">
          <span className="w-8 h-8 rounded-full bg-white/15 grid place-items-center text-xs font-bold">{initials}</span>
          <span className="hidden md:block text-xs font-semibold leading-tight">{clientName}{companyName && <span className="block text-2xs font-normal text-white/75">{companyName}</span>}</span>
        </Link>
        <button onClick={signOut} className="grid h-10 w-10 place-items-center rounded-lg text-white/75 transition-colors duration-150 hover:bg-white/10 hover:text-white" aria-label="Sign out"><LogOut size={16} /></button>
      </div>
    </header>
    <nav aria-label="Main" className="fixed inset-x-4 bottom-4 z-40 mx-auto flex max-w-md items-center justify-between rounded-2xl border border-chrome-border bg-chrome p-1.5 shadow-[0_8px_30px_rgba(5,8,15,0.35)] lg:hidden" style={{ paddingBottom: 'max(0.375rem, env(safe-area-inset-bottom))' }}>
      {NAV.map((l) => { const Icon = l.icon; const on = pathname === l.href; return (
        <Link key={l.id} href={l.href} aria-current={on ? 'page' : undefined}
          className={`flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-2xs font-bold transition-[background-color,color,transform] duration-150 ease-strong active:scale-[0.97] ${on ? 'bg-[#f4b400] text-[#05080f]' : 'text-white/75'}`}>
          <Icon size={18} />{l.label}
        </Link>); })}
    </nav>
    </>
  );
}
