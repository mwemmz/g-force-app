'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Activity, CalendarCheck, ChevronsLeft, ChevronsRight, ClipboardList, Home, LayoutDashboard, LogOut, Menu, MessageCircle, Mic, Shield, UserRound, Users, X } from '@/components/icons';
import { api } from '@/lib/api';
import ClientTabBar from './ClientTabBar';
import ThemeToggle from './ThemeToggle';
import { useTheme } from '@/lib/theme';

type Item = { id: string; label: string; icon: React.ElementType; href: string; active: boolean };
interface Props { variant: 'client' | 'admin'; name: string; role?: string; subtitle?: string | null; badge?: React.ReactNode; hideTabs?: boolean; children: React.ReactNode }

const KEY = 'gf.nav.collapsed';

// One app shell for clients and staff: a side panel that collapses on wide screens,
// and a hamburger row with a slide-in menu on phones.
export default function AppShell({ variant, name, role, subtitle, badge, hideTabs, children }: Props) {
  const pathname = usePathname();
  const tab = useSearchParams().get('tab') ?? 'overview';
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  useTheme(); // applies the saved light/dark choice to the client wrapper

  useEffect(() => { try { setCollapsed(localStorage.getItem(KEY) === '1'); } catch { /* storage unavailable: keep default */ } }, []);
  const toggle = () => setCollapsed((v) => { const n = !v; try { localStorage.setItem(KEY, n ? '1' : '0'); } catch { /* ignore */ } return n; });

  // Close the phone menu after navigating, and on Escape. Lock page scroll while it is open.
  useEffect(() => { setOpen(false); }, [pathname, tab]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open]);

  const items: Item[] = variant === 'client' ? [
    { id: 'home', label: 'Home', icon: Home, href: '/client-dashboard', active: pathname === '/client-dashboard' },
    { id: 'bookings', label: 'Bookings', icon: CalendarCheck, href: '/client-dashboard/bookings', active: pathname === '/client-dashboard/bookings' },
    { id: 'alerts', label: 'Alerts', icon: Activity, href: '/client-dashboard/alerts', active: pathname === '/client-dashboard/alerts' },
    { id: 'guard', label: 'My guard', icon: Shield, href: '/client-dashboard/assigned-guard', active: pathname === '/client-dashboard/assigned-guard' },
    { id: 'ask', label: 'Ask G-Force', icon: MessageCircle, href: '/client-dashboard/ask', active: pathname === '/client-dashboard/ask' },
    { id: 'profile', label: 'Profile', icon: UserRound, href: '/client-dashboard/profile', active: pathname === '/client-dashboard/profile' },
  ] : [
    { id: 'ops', label: 'Operations', icon: LayoutDashboard, href: '/admin-dashboard', active: pathname === '/admin-dashboard' && tab === 'overview' },
    { id: 'guards', label: 'Guards', icon: Shield, href: '/admin-dashboard?tab=guards', active: pathname === '/admin-dashboard' && tab === 'guards' },
    ...(role === 'admin' ? [{ id: 'users', label: 'Staff accounts', icon: Users, href: '/admin-dashboard?tab=users', active: pathname === '/admin-dashboard' && tab === 'users' }] : []),
    { id: 'support', label: 'Client questions', icon: MessageCircle, href: '/admin-dashboard?tab=support', active: pathname === '/admin-dashboard' && tab === 'support' },
    { id: 'recordings', label: 'Recordings', icon: Mic, href: '/admin-dashboard?tab=recordings', active: pathname === '/admin-dashboard' && tab === 'recordings' },
    { id: 'reports', label: 'Reports & audit', icon: ClipboardList, href: '/history-audit', active: pathname === '/history-audit' },
  ];
  const signOut = async () => { await api('/auth/logout', { method: 'POST', body: {} }).catch(() => null); window.location.href = '/'; };
  const label = collapsed ? 'md:sr-only' : '';

  return (
    <div className={`${variant === 'client' ? 'client-dashboard ' : ''}min-h-[100dvh] bg-background`}>
      {/* Phone top row: menu, brand, quick action. Clients get a floating tab bar instead. */}
      {variant === 'admin' && <div className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-chrome-border bg-chrome px-3 text-white md:hidden">
        <button onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open} className="grid h-11 w-11 place-items-center rounded-lg transition-colors duration-150 hover:bg-white/10"><Menu size={22} /></button>
        <Link href="/admin-dashboard" className="flex items-center gap-2"><Image src="/homepage.png" alt="" width={28} height={28} className="h-7 w-7 rounded-full object-cover" /><span className="font-extrabold tracking-tight">G-Force</span></Link>
        <div className="flex-1" />
        {badge}
      </div>}

      {open && <div className="fixed inset-0 z-40 bg-black/60 md:hidden" onClick={() => setOpen(false)} aria-hidden />}
      <aside aria-label="Menu" className={`fixed inset-y-0 left-0 z-50 flex w-[17.5rem] flex-col border-r border-chrome-border bg-chrome text-white transition-[transform,width] duration-200 ease-strong md:translate-x-0 ${variant === 'client' ? 'max-md:hidden ' : ''}${collapsed ? 'md:w-[72px]' : 'md:w-60'} ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className={`flex h-16 items-center gap-2 border-b border-white/10 px-4 ${collapsed ? 'md:justify-center md:px-0' : ''}`}>
          <Image src="/homepage.png" alt="" width={32} height={32} className="h-8 w-8 shrink-0 rounded-full object-cover" />
          <span className={`font-extrabold tracking-tight ${label}`}>G-Force</span>
          <button ref={closeRef} onClick={() => setOpen(false)} className="ml-auto grid h-10 w-10 place-items-center rounded-lg hover:bg-white/10 md:hidden" aria-label="Close menu"><X size={20} /></button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Main">
          {items.map((i) => { const Icon = i.icon; return (
            <Link key={i.id} href={i.href} aria-current={i.active ? 'page' : undefined} title={i.label}
              className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-semibold transition-colors duration-150 ${collapsed ? 'md:justify-center md:px-0' : ''} ${i.active ? 'bg-white/10 text-white' : 'text-white/75 hover:bg-white/10 hover:text-white'}`}>
              <Icon size={22} weight={i.active ? "fill" : "duotone"} className={`shrink-0 ${i.active ? 'text-[#f4b400]' : ''}`} aria-hidden /><span className={label}>{i.label}</span>
            </Link>); })}
        </nav>
        <div className="space-y-1 border-t border-white/10 p-3">
          <div className={`px-3 pb-2 text-xs leading-tight text-white/75 ${collapsed ? 'md:hidden' : ''}`}><p className="truncate font-semibold text-white">{name}</p><p className="truncate">{[subtitle, role].filter(Boolean).join(' · ')}</p></div>
          {variant === 'client' && <ThemeToggle withLabel className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-semibold text-white/75 transition-colors duration-150 hover:bg-white/10 hover:text-white ${collapsed ? 'md:justify-center md:px-0 [&>span]:md:sr-only' : ''}`} />}
          <button onClick={signOut} title="Sign out" className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-semibold text-white/75 transition-colors duration-150 hover:bg-white/10 hover:text-white ${collapsed ? 'md:justify-center md:px-0' : ''}`}><LogOut size={19} className="shrink-0" aria-hidden /><span className={label}>Sign out</span></button>
          <button onClick={toggle} aria-label={collapsed ? 'Expand menu' : 'Collapse menu'} aria-expanded={!collapsed} title={collapsed ? 'Expand menu' : 'Collapse menu'}
            className={`hidden min-h-10 w-full items-center gap-3 rounded-lg px-3 text-xs font-semibold text-white/75 transition-colors duration-150 hover:bg-white/10 hover:text-white md:flex ${collapsed ? 'justify-center px-0' : ''}`}>
            {collapsed ? <ChevronsRight size={18} aria-hidden /> : <><ChevronsLeft size={18} aria-hidden />Collapse</>}
          </button>
        </div>
      </aside>

      <div className={`flex ${variant === 'admin' ? 'min-h-[calc(100dvh-3.5rem)]' : 'min-h-[100dvh]'} flex-col transition-[margin] duration-200 ease-strong md:min-h-[100dvh] ${collapsed ? 'md:ml-[72px]' : 'md:ml-60'}`}>
        {/* Wide-screen header: only shows something when there is a status badge to show */}
        {badge && <div className="sticky top-0 z-20 hidden h-14 items-center justify-end border-b border-border bg-card px-6 md:flex">{badge}</div>}
        {children}
      </div>
      {variant === 'client' && !hideTabs && <ClientTabBar items={items.map((i) => ({ ...i }))} />}
    </div>
  );
}
