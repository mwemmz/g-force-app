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
    <Link href="/admin-dashboard" className={`flex min-h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-extrabold ${n ? 'border-danger/40 bg-danger/10 text-danger' : 'border-border bg-muted text-muted-foreground'}`}>
      <AlertTriangle size={14} className={n ? 'motion-safe:animate-pulse' : ''} aria-hidden />{n} open {n === 1 ? 'emergency' : 'emergencies'}
    </Link>
  );
}

export default function AdminLayout({ user, children }: Props) {
  const [mobile, setMobile] = useState(false);
  return (
    <div className="min-h-[100dvh] bg-background">
      <Suspense fallback={null}>
        <AdminSidebar mobileOpen={mobile} onMobileClose={() => setMobile(false)} role={user.role} name={user.fullName} />
      </Suspense>
      <div className="flex min-h-[100dvh] flex-col md:ml-60">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-card px-4 md:px-6">
          <button onClick={() => setMobile(true)} className="grid h-10 w-10 place-items-center rounded-lg border border-border md:hidden" aria-label="Open menu"><Menu size={20} className="text-primary" /></button>
          <div className="flex-1" />
          <EmergencyBadge />
        </header>
        <main className="flex-1 overflow-x-hidden p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
