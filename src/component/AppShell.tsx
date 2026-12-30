'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Activity, Bell, Building2, CalendarCheck, ChevronsLeft, ChevronsRight, ClipboardList, Home, LayoutDashboard, LogOut, Menu, MessageCircle, Messages, MapPinned, MapView, Mic, Settings, Shield, Star, UserRound, Users, X } from '@/components/icons';
import { api } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import { turnOff } from '@/lib/push';
import ClientTabBar from './ClientTabBar';
import StaffTabBar from './StaffTabBar';
import StaffAlarm from './StaffAlarm';
import ThemeToggle from './ThemeToggle';
import { useTheme } from '@/lib/theme';

type Item = { id: string; label: string; icon: React.ElementType; href: string; active: boolean; group?: string; badge?: number };
interface Props { variant: 'client' | 'admin'; name: string; role?: string; subtitle?: string | null; badge?: React.ReactNode; hideTabs?: boolean; children: React.ReactNode }

const KEY = 'gf.nav.collapsed';

// One app shell for clients and staff: a side panel that collapses on wide screens,
// and a hamburger row with a slide-in menu on phones.
export default function AppShell({ variant, name, role, subtitle, badge, hideTabs, children }: Props) {
  const pathname = usePathname();
  const sp = useSearchParams();
  const tab = sp.get('tab') ?? 'overview';
  const groups = usePoll<{ unread: number }[]>(variant === 'client' ? '/chat/groups' : null, 20000).data;
  const unread = groups?.reduce((n, g) => n + g.unread, 0) ?? 0;
  const ctype = sp.get('type');
  const badges = usePoll<{ openAlerts: number; pendingBookings: number; needsStaff: number; notifications: number }>(variant === 'admin' ? '/ops/badges' : null, 15000).data;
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
    { id: 'messages', label: 'Messages', badge: unread, icon: Messages, href: '/client-dashboard/messages', active: pathname === '/client-dashboard/messages' || pathname === '/client-dashboard/ask' },
    { id: 'profile', label: 'Profile', icon: UserRound, href: '/client-dashboard/profile', active: pathname === '/client-dashboard/profile' },
  ] : [
    { id: 'ops', label: 'Dashboard', icon: LayoutDashboard, href: '/admin-dashboard', active: pathname === '/admin-dashboard' && tab === 'overview', group: 'Overview' },
    { id: 'c-ind', label: 'Individual Clients', icon: UserRound, href: '/admin-dashboard?tab=clients&type=individual', active: tab === 'clients' && ctype === 'individual', group: 'Clients' },
    { id: 'c-corp', label: 'Corporate Clients', icon: Building2, href: '/admin-dashboard?tab=clients&type=corporate', active: tab === 'clients' && ctype === 'corporate', group: 'Clients' },
    { id: 'c-all', label: 'All Clients', icon: Users, href: '/admin-dashboard?tab=clients', active: tab === 'clients' && !ctype, group: 'Clients' },
    { id: 'messages', label: 'Client groups', icon: Messages, href: '/admin-dashboard?tab=messages', active: tab === 'messages', group: 'Communication' },
    { id: 'support', label: 'Client questions', icon: MessageCircle, href: '/admin-dashboard?tab=support', active: tab === 'support', group: 'Communication', badge: badges?.needsStaff },
    { id: 'map', label: 'Live map', icon: MapView, href: '/admin-dashboard?tab=map', active: tab === 'map', group: 'Operations', badge: badges?.openAlerts },
    { id: 'bookings', label: 'Bookings', icon: CalendarCheck, href: '/admin-dashboard?tab=bookings', active: tab === 'bookings', group: 'Operations', badge: badges?.pendingBookings },
    { id: 'checkins', label: 'Guard Check-ins', icon: MapPinned, href: '/admin-dashboard?tab=checkins', active: tab === 'checkins', group: 'Operations' },
    { id: 'ratings', label: 'Ratings & Feedback', icon: Star, href: '/admin-dashboard?tab=ratings', active: tab === 'ratings', group: 'Operations' },
    { id: 'guards', label: 'Guard Management', icon: Shield, href: '/admin-dashboard?tab=guards', active: tab === 'guards', group: 'Operations' },
    { id: 'recordings', label: 'Recordings', icon: Mic, href: '/admin-dashboard?tab=recordings', active: tab === 'recordings', group: 'Operations' },
    { id: 'reports', label: 'History & Audit', icon: ClipboardList, href: '/history-audit', active: pathname === '/history-audit', group: 'Operations' },
    ...(role === 'admin' ? [{ id: 'users', label: 'Staff accounts', icon: Users, href: '/admin-dashboard?tab=users', active: tab === 'users', group: 'Account' }] : []),
    { id: 'notifications', label: 'Notifications', icon: Bell, href: '/admin-dashboard?tab=notifications', active: tab === 'notifications', group: 'Account', badge: badges?.notifications },
    { id: 'settings', label: 'Settings', icon: Settings, href: '/admin-dashboard?tab=settings', active: tab === 'settings', group: 'Account' },
  ];
  const signOut = async () => { await turnOff().catch(() => null); await api('/auth/logout', { method: 'POST', body: {} }).catch(() => null); window.location.href = '/'; };
  const label = collapsed ? 'md:sr-only' : '';

  return (
    <div className={`${variant === 'client' ? 'client-dashboard ' : 'gf-staff '}min-h-[100dvh] bg-background`}>
      {/* Phone top row: menu, brand, quick action. Clients get a floating tab bar instead. */}
      {variant === 'admin' && <div className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-chrome-border bg-chrome px-4 text-white md:hidden">
        <Link href="/admin-dashboard" className="flex items-center gap-2"><Image src="/homepage.png" alt="" width={28} height={28} className="h-7 w-7 rounded-full object-cover" /><span className="font-extrabold tracking-tight">G-Force</span></Link>
        <div className="flex-1" />
        {badge}
      </div>}

      {open && <div className="fixed inset-0 z-40 bg-black/60 md:hidden" onClick={() => setOpen(false)} aria-hidden />}
      <aside aria-label="Menu" className={`fixed inset-y-0 left-0 z-50 flex w-[17.5rem] flex-col border-r border-chrome-border bg-chrome text-white transition-[transform,width] duration-200 ease-strong md:translate-x-0 ${variant === 'client' ? 'max-md:hidden ' : ''}${collapsed ? 'md:w-[72px]' : 'md:w-60'} ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        {variant === 'admin' ? (
        <div className={`flex h-[72px] shrink-0 items-center gap-3 border-b border-white/10 px-4 ${collapsed ? 'md:justify-center md:px-0' : ''}`}>
          <Image src="/homepage.png" alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-xl bg-white object-cover p-0.5" />
          <span className={`leading-tight ${label}`}><span className="block text-lg font-extrabold tracking-tight">G-Force</span><span className="block text-[11px] font-bold uppercase tracking-[0.12em] text-white/60">Security</span></span>
          <button ref={closeRef} onClick={() => setOpen(false)} className="ml-auto grid h-10 w-10 place-items-center rounded-lg hover:bg-white/10 md:hidden" aria-label="Close menu"><X size={20} /></button>
        </div>
        ) : (
        <div className={`flex h-16 items-center gap-2 border-b border-white/10 px-4 ${collapsed ? 'md:justify-center md:px-0' : ''}`}>
          <Image src="/homepage.png" alt="" width={32} height={32} className="h-8 w-8 shrink-0 rounded-full object-cover" />
          <span className={`font-extrabold tracking-tight ${label}`}>G-Force</span>
        </div>
        )}
        {variant === 'admin' && <p className={`shrink-0 border-b border-white/10 py-2.5 text-center text-xs text-white/60 [@media(max-height:820px)]:hidden ${collapsed ? 'md:hidden' : ''}`}>Zambia · control room</p>}
        <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Main">
          {items.map((i, n) => { const Icon = i.icon; const head = i.group && i.group !== items[n - 1]?.group ? i.group : null; return (
            <React.Fragment key={i.id}>
              {head && variant === 'admin' && n > 0 && <p className={`px-3 pb-1 pt-4 text-2xs font-extrabold uppercase tracking-wider text-white/50 ${collapsed ? 'md:hidden' : ''}`}>{head}</p>}
              <Link href={i.href} aria-current={i.active ? 'page' : undefined} title={i.label}
                className={`relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-semibold transition-colors duration-150 ${collapsed ? 'md:justify-center md:px-0' : ''} ${i.active ? `bg-white/10 text-white ${variant === 'admin' ? 'before:absolute before:inset-y-2 before:-left-3 before:w-1 before:rounded-r before:bg-[#f4b400]' : ''}` : 'text-white/75 hover:bg-white/10 hover:text-white'}`}>
                <Icon size={22} weight={i.active ? "fill" : "duotone"} className={`shrink-0 ${i.active ? 'text-[#f4b400]' : ''}`} aria-hidden /><span className={label}>{i.label}</span>
                {!!i.badge && <span className={`ml-auto grid min-w-5 place-items-center rounded-full bg-danger-solid px-1.5 text-2xs font-extrabold leading-5 text-white ${collapsed ? 'md:absolute md:right-1 md:top-1 md:ml-0' : ''}`} aria-label={`${i.badge} waiting`}>{i.badge > 99 ? '99+' : i.badge}</span>}
              </Link>
            </React.Fragment>); })}
        </nav>
        <div className="space-y-1 border-t border-white/10 p-3">
          {variant === 'admin' ? (
          <div className={`mb-2 flex items-center gap-3 rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-xs leading-tight text-white/75 [@media(max-height:820px)]:mb-1 [@media(max-height:820px)]:py-1.5 ${collapsed ? 'md:hidden' : ''}`}>
            <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#f4b400] text-sm font-extrabold text-[#05080f]">{name.charAt(0).toUpperCase()}</span>
            <span className="min-w-0"><span className="block truncate font-semibold text-white">{name}</span><span className="block truncate capitalize">{[subtitle, role].filter(Boolean).join(' · ')}</span></span>
          </div>
          ) : (
            <div className={`px-3 pb-2 text-xs leading-tight text-white/75 ${collapsed ? 'md:hidden' : ''}`}><p className="truncate font-semibold text-white">{name}</p><p className="truncate">{[subtitle, role].filter(Boolean).join(' · ')}</p></div>
          )}
          {variant === 'client' && <ThemeToggle withLabel className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-semibold text-white/75 transition-colors duration-150 hover:bg-white/10 hover:text-white ${collapsed ? 'md:justify-center md:px-0 [&>span]:md:sr-only' : ''}`} />}
          <button onClick={signOut} title="Sign out" className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-semibold text-white/75 transition-colors duration-150 hover:bg-white/10 hover:text-white ${collapsed ? 'md:justify-center md:px-0' : ''}`}><LogOut size={19} className="shrink-0" aria-hidden /><span className={label}>Sign out</span></button>
          <button onClick={toggle} aria-label={collapsed ? 'Expand menu' : 'Collapse menu'} aria-expanded={!collapsed} title={collapsed ? 'Expand menu' : 'Collapse menu'}
            className={`hidden min-h-10 w-full items-center gap-3 rounded-lg px-3 text-xs font-semibold text-white/75 transition-colors duration-150 hover:bg-white/10 hover:text-white md:flex ${collapsed ? 'justify-center px-0' : ''}`}>
            {collapsed ? <ChevronsRight size={18} aria-hidden /> : <><ChevronsLeft size={18} aria-hidden />Collapse</>}
          </button>
        </div>
      </aside>

      <div className={`flex ${variant === 'admin' ? 'min-h-[calc(100dvh-3.5rem)]' : 'min-h-[100dvh]'} flex-col transition-[margin] duration-200 ease-strong md:min-h-[100dvh] ${collapsed ? 'md:ml-[72px]' : 'md:ml-60'}`}>
        {/* Wide-screen header. Staff get the dark bar with the screen's name; clients only see it for their emergency link. */}
        {variant === 'admin'
          ? <div className="sticky top-0 z-20 hidden h-[72px] shrink-0 items-center justify-between gap-3 border-b border-chrome-border bg-chrome px-6 text-white md:flex"><p className="truncate text-lg font-bold">{items.find((i) => i.active)?.label ?? 'G-Force'}</p>{badge}</div>
          : badge && <div className="sticky top-0 z-20 hidden h-14 items-center justify-end border-b border-border bg-card px-6 md:flex">{badge}</div>}
        {variant === 'admin' && !(pathname === '/admin-dashboard' && (tab === 'overview' || tab === 'map')) && <StaffAlarm />}
        {children}
      </div>
      {variant === 'admin' && <StaffTabBar items={items} onMore={() => setOpen(true)} moreBadge={(badges?.needsStaff ?? 0) + (badges?.notifications ?? 0)} />}
      {variant === 'client' && !hideTabs && <ClientTabBar items={items.map((i) => ({ ...i }))} />}
    </div>
  );
}
