'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AlertTriangle, CalendarCheck, Home, LogOut, Menu, Shield, UserRound, X } from 'lucide-react';
import { api } from '@/lib/api';

interface Props { clientName: string; clientType: 'individual' | 'corporate' | null; companyName?: string | null }

const NAV = [
  { id: 'home', label: 'Overview', icon: Home, href: '/client-dashboard' },
  { id: 'bookings', label: 'Bookings', icon: CalendarCheck, href: '/client-dashboard/bookings' },
  { id: 'guard', label: 'Assigned guard', icon: Shield, href: '/client-dashboard/assigned-guard' },
  { id: 'profile', label: 'Profile', icon: UserRound, href: '/client-dashboard/profile' },
];

export default function ClientTopbar({ clientName, clientType, companyName }: Props) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const signOut = async () => { await api('/auth/logout', { method: 'POST', body: {} }).catch(() => null); window.location.href = '/'; };
  const initials = clientName.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase();

  return (
    <header className="bg-[#183b3b]/95 backdrop-blur-md border-b border-[#2d5d5a] sticky top-0 z-40 text-white">
      <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 h-[4.5rem] flex items-center gap-3">
        <Link href="/client-dashboard" className="flex shrink-0 items-center gap-2" aria-label="G-Force overview">
          <Image src="/homepage.png" alt="" width={36} height={36} className="h-9 w-9 rounded-full object-cover ring-2 ring-primary/30" />
          <span className="font-extrabold tracking-tight">G-Force</span>
        </Link>
        <nav className="hidden lg:flex items-center gap-1 ml-6" aria-label="Main">
          {NAV.map((l) => { const Icon = l.icon; return (
            <Link key={l.id} href={l.href} aria-current={pathname === l.href ? 'page' : undefined}
              className={`flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium ${pathname === l.href ? 'bg-white/10 text-white' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}>
              <Icon size={15} />{l.label}
            </Link>); })}
        </nav>
        <div className="flex-1" />
        <Link href="/client-dashboard#emergency-sos" className="flex items-center gap-2 rounded-lg bg-danger px-3 py-2 text-xs font-extrabold text-white sm:px-4" aria-label="Go to emergency button">
          <AlertTriangle size={16} /><span className="hidden sm:inline">Emergency</span><span className="sm:hidden">SOS</span>
        </Link>
        <span className="hidden sm:inline rounded-md border border-white/20 px-2.5 py-1 text-xs font-semibold capitalize text-white/80">{clientType ?? 'client'}</span>
        <Link href="/client-dashboard/profile" className="flex items-center gap-2 rounded-md p-1 hover:bg-white/10" aria-label="Open profile">
          <span className="w-8 h-8 rounded-full bg-white/15 grid place-items-center text-xs font-bold">{initials}</span>
          <span className="hidden md:block text-xs font-semibold leading-tight">{clientName}{companyName && <span className="block text-2xs font-normal text-white/70">{companyName}</span>}</span>
        </Link>
        <button onClick={signOut} className="p-2 rounded-md text-white/70 hover:bg-white/10 hover:text-white" aria-label="Sign out"><LogOut size={16} /></button>
        <button aria-label={open ? 'Close menu' : 'Open menu'} className="lg:hidden p-2 rounded-md border border-white/20" onClick={() => setOpen((v) => !v)}>{open ? <X size={18} /> : <Menu size={18} />}</button>
      </div>
      {open && (
        <div className="lg:hidden border-t border-[#2d5d5a] bg-[#183b3b] px-4 pb-4">
          {NAV.map((l) => { const Icon = l.icon; return (
            <Link key={l.id} href={l.href} onClick={() => setOpen(false)} className={`flex items-center gap-3 py-3 text-sm border-b border-white/10 last:border-0 ${pathname === l.href ? 'font-semibold' : 'text-white/75'}`}><Icon size={16} />{l.label}</Link>); })}
        </div>
      )}
    </header>
  );
}
