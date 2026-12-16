'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { LayoutDashboard, Shield, Users, ClipboardList, LogOut, X } from 'lucide-react';
import { api } from '@/lib/api';

interface Props { mobileOpen: boolean; onMobileClose: () => void; role: string; name: string }

// A slim icon rail with round buttons on wide screens; a labelled drawer on phones.
export default function AdminSidebar({ mobileOpen, onMobileClose, role, name }: Props) {
  const pathname = usePathname();
  const tab = useSearchParams().get('tab') ?? 'overview';
  const items = [
    { id: 'ops', label: 'Operations', icon: LayoutDashboard, href: '/admin-dashboard', active: pathname === '/admin-dashboard' && tab === 'overview' },
    { id: 'guards', label: 'Guards', icon: Shield, href: '/admin-dashboard?tab=guards', active: pathname === '/admin-dashboard' && tab === 'guards' },
    ...(role === 'admin' ? [{ id: 'users', label: 'Staff accounts', icon: Users, href: '/admin-dashboard?tab=users', active: pathname === '/admin-dashboard' && tab === 'users' }] : []),
    { id: 'reports', label: 'Reports & audit', icon: ClipboardList, href: '/history-audit', active: pathname === '/history-audit' },
  ];
  const signOut = async () => { await api('/auth/logout', { method: 'POST', body: {} }).catch(() => null); window.location.href = '/'; };
  const initials = name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase();
  const round = 'grid h-11 w-11 shrink-0 place-items-center rounded-full transition-[transform,background-color,color,box-shadow] duration-150 ease-strong active:scale-[0.97]';

  return (
    <>
      {mobileOpen && <div className="fixed inset-0 z-40 bg-black/60 md:hidden" onClick={onMobileClose} aria-hidden />}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-60 flex-col border-r border-chrome-border bg-chrome transition-transform duration-200 ease-strong md:static md:w-[84px] md:translate-x-0 md:items-center ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex h-20 items-center gap-3 px-4 md:px-0">
          <Image src="/homepage.png" alt="G-Force" width={40} height={40} className="h-10 w-10 shrink-0 rounded-full object-cover" />
          <span className="font-bold tracking-tight md:hidden">G-Force</span>
          <button onClick={onMobileClose} className="ml-auto p-1 md:hidden" aria-label="Close menu"><X size={18} /></button>
        </div>
        <nav className="flex-1 space-y-3 px-3 py-2 md:px-0" aria-label="Main">
          {items.map((i) => {
            const Icon = i.icon;
            return (
              <Link key={i.id} href={i.href} onClick={onMobileClose} aria-current={i.active ? 'page' : undefined} aria-label={i.label} title={i.label}
                className="flex items-center gap-3 md:justify-center">
                <span className={`${round} ${i.active ? 'bg-primary text-primary-foreground shadow-[0_0_0_4px_rgba(233,168,76,0.18),0_0_24px_rgba(233,168,76,0.35)]' : 'bg-secondary text-muted-foreground hover:text-foreground'}`}><Icon size={18} aria-hidden /></span>
                <span className={`text-sm font-semibold md:hidden ${i.active ? 'text-foreground' : 'text-muted-foreground'}`}>{i.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="space-y-3 px-3 pb-5 md:px-0">
          <div className="flex items-center gap-3 md:justify-center" title={`${name} · ${role}`}>
            <span className={`${round} border border-primary/40 bg-muted text-xs font-bold text-primary`} aria-hidden>{initials}</span>
            <span className="min-w-0 text-xs text-muted-foreground md:hidden"><span className="block truncate text-foreground">{name}</span>{role}</span>
          </div>
          <button onClick={signOut} aria-label="Sign out" title="Sign out" className="flex w-full items-center gap-3 md:justify-center">
            <span className={`${round} bg-secondary text-muted-foreground hover:text-foreground`}><LogOut size={17} aria-hidden /></span>
            <span className="text-sm font-semibold text-muted-foreground md:hidden">Sign out</span>
          </button>
        </div>
      </aside>
    </>
  );
}
