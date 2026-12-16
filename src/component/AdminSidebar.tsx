'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { LayoutDashboard, Shield, Users, ClipboardList, LogOut, X } from 'lucide-react';
import { api } from '@/lib/api';

interface Props { mobileOpen: boolean; onMobileClose: () => void; role: string; name: string }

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

  return (
    <>
      {mobileOpen && <div className="fixed inset-0 z-40 bg-black/60 md:hidden" onClick={onMobileClose} aria-hidden />}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-60 flex-col border-r border-chrome-border bg-chrome text-white transition-transform duration-200 ease-strong md:translate-x-0 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex h-16 items-center gap-2 border-b border-white/10 px-4">
          <Image src="/homepage.png" alt="" width={32} height={32} className="h-8 w-8 rounded-full object-cover" />
          <span className="font-extrabold tracking-tight">G-Force</span>
          <button onClick={onMobileClose} className="ml-auto p-1 md:hidden" aria-label="Close menu"><X size={18} /></button>
        </div>
        <nav className="flex-1 space-y-1 p-3" aria-label="Main">
          {items.map((i) => { const Icon = i.icon; return (
            <Link key={i.id} href={i.href} onClick={onMobileClose} aria-current={i.active ? 'page' : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-semibold transition-colors duration-150 ${i.active ? 'bg-white/10 text-white' : 'text-white/75 hover:bg-white/10 hover:text-white'}`}>
              <Icon size={17} className={i.active ? 'text-primary' : ''} aria-hidden />{i.label}
            </Link>); })}
        </nav>
        <div className="space-y-1 border-t border-white/10 p-3">
          <p className="truncate px-3 pb-1 text-2xs text-white/70">{name} · {role}</p>
          <button onClick={signOut} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-semibold text-white/75 transition-colors duration-150 hover:bg-white/10 hover:text-white"><LogOut size={17} aria-hidden />Sign out</button>
        </div>
      </aside>
    </>
  );
}
