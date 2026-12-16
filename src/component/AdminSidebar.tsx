'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { LayoutDashboard, Shield, Users, ClipboardList, LogOut, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { api } from '@/lib/api';

interface Props { collapsed: boolean; onToggle: () => void; mobileOpen: boolean; onMobileClose: () => void; role: string; name: string }

export default function AdminSidebar({ collapsed, onToggle, mobileOpen, onMobileClose, role, name }: Props) {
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
      <aside className={`fixed inset-y-0 left-0 z-50 flex flex-col bg-[#132735] text-white transition-all duration-300 ${collapsed ? 'md:w-16' : 'md:w-60'} w-60 ${mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}>
        <div className="flex h-16 items-center gap-2 px-4 border-b border-white/10">
          <Image src="/homepage.png" alt="" width={32} height={32} className="h-8 w-8 rounded-full object-cover" />
          {!collapsed && <span className="font-extrabold tracking-tight">G-Force</span>}
          <button onClick={onMobileClose} className="ml-auto md:hidden p-1" aria-label="Close menu"><X size={18} /></button>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {items.map((i) => {
            const Icon = i.icon;
            return (
              <Link key={i.id} href={i.href} onClick={onMobileClose} aria-current={i.active ? 'page' : undefined}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold ${i.active ? 'bg-white/15' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}>
                <Icon size={17} className="shrink-0" />{!collapsed && i.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-white/10 p-3 space-y-1">
          {!collapsed && <p className="px-3 pb-1 text-2xs text-white/60 truncate">{name} · {role}</p>}
          <button onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-white/70 hover:bg-white/10 hover:text-white">
            <LogOut size={17} className="shrink-0" />{!collapsed && 'Sign out'}
          </button>
          <button onClick={onToggle} className="hidden md:flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs text-white/50 hover:text-white" aria-label="Collapse menu">
            {collapsed ? <ChevronRight size={16} /> : <><ChevronLeft size={16} />Collapse</>}
          </button>
        </div>
      </aside>
    </>
  );
}
