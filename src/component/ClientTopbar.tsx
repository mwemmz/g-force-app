'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CalendarCheck, Home, LogOut, Shield, UserRound } from 'lucide-react';
import { api } from '@/lib/api';

interface Props { clientName: string; clientType: 'individual' | 'corporate' | null; companyName?: string | null }

const NAV = [
  { id: 'home', label: 'Home', icon: Home, href: '/client-dashboard' },
  { id: 'bookings', label: 'Bookings', icon: CalendarCheck, href: '/client-dashboard/bookings' },
  { id: 'guard', label: 'Guard', icon: Shield, href: '/client-dashboard/assigned-guard' },
  { id: 'profile', label: 'Profile', icon: UserRound, href: '/client-dashboard/profile' },
];

export function SignOutButton() {
  const signOut = async () => { await api('/auth/logout', { method: 'POST', body: {} }).catch(() => null); window.location.href = '/'; };
  return <button onClick={signOut} aria-label="Sign out" className="grid h-11 w-11 place-items-center rounded-full bg-card text-foreground transition-[transform,background-color] duration-150 ease-strong hover:bg-secondary active:scale-[0.97]"><LogOut size={17} /></button>;
}

// Flat bottom tab bar, one lime tab for the page you are on.
export default function ClientTopbar(_props: Props) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[430px] rounded-t-3xl border-t border-border bg-card px-3 pt-2" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
      <div className="flex items-center justify-between">
        {NAV.map((l) => { const Icon = l.icon; const on = pathname === l.href; return (
          <Link key={l.id} href={l.href} aria-current={on ? 'page' : undefined}
            className={`flex min-h-12 flex-1 flex-col items-center justify-center gap-1 rounded-xl text-2xs font-semibold transition-[color,transform] duration-150 ease-strong active:scale-[0.97] ${on ? 'text-primary' : 'text-muted-foreground'}`}>
            <Icon size={20} />{l.label}
          </Link>); })}
      </div>
    </nav>
  );
}
