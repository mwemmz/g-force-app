'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Menu } from 'lucide-react';
import AdminSidebar from '@/components/AdminSidebar';
import { usePoll } from '@/lib/usePoll';

interface Props { user: { fullName: string; role: string }; children: React.ReactNode }

function EmergencyBadge() {
  const { data } = usePoll<{ openAlerts: number }>('/ops/count', 8000);
  const n = data?.openAlerts ?? 0;
  return (
    <Link href="/admin-dashboard" className={`hidden sm:flex min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-2xs font-extrabold ${n ? 'bg-danger/10 border-danger/30 text-danger' : 'bg-muted border-border text-muted-foreground'}`}>
      <AlertTriangle size={14} className={n ? 'motion-safe:animate-pulse' : ''} />{n} open {n === 1 ? 'emergency' : 'emergencies'}
    </Link>
  );
}

export default function AdminLayout({ user, children }: Props) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  return (
    <div className="min-h-[100dvh] bg-background flex">
      <Suspense fallback={null}>
        <AdminSidebar collapsed={collapsed} onToggle={() => setCollapsed((v) => !v)} mobileOpen={mobile} onMobileClose={() => setMobile(false)} role={user.role} name={user.fullName} />
      </Suspense>
      <div className={`flex-1 flex flex-col min-h-[100dvh] transition-[margin] duration-200 ease-strong ml-0 ${collapsed ? 'md:ml-16' : 'md:ml-60'}`}>
        <header className="h-16 border-b border-border bg-card flex items-center px-4 md:px-6 gap-3 sticky top-0 z-30">
          <button onClick={() => setMobile(true)} className="md:hidden grid h-10 w-10 place-items-center rounded-lg border border-border" aria-label="Open menu"><Menu size={20} className="text-primary" /></button>
          <div className="flex-1" />
          <EmergencyBadge />
        </header>
        <main className="flex-1 overflow-x-hidden p-3 md:p-6">{children}</main>
      </div>
    </div>
  );
}
