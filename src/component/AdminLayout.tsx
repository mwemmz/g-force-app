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
    <Link href="/admin-dashboard" className={`flex min-h-10 items-center gap-1.5 rounded-full border px-4 py-1.5 text-2xs font-extrabold ${n ? 'border-danger/40 bg-danger/10 text-danger' : 'border-border bg-muted text-muted-foreground'}`}>
      <AlertTriangle size={14} className={n ? 'motion-safe:animate-pulse' : ''} aria-hidden />{n} open {n === 1 ? 'emergency' : 'emergencies'}
    </Link>
  );
}

// The dashboard sits in one rounded frame on a darker backdrop, as in the reference.
export default function AdminLayout({ user, children }: Props) {
  const [mobile, setMobile] = useState(false);
  return (
    <div className="min-h-[100dvh] bg-[#0b0a09] md:p-4">
      <div className="flex min-h-[100dvh] overflow-hidden bg-background md:min-h-[calc(100dvh-2rem)] md:rounded-[28px] md:border md:border-border md:shadow-[0_30px_80px_rgba(0,0,0,0.5)]">
        <Suspense fallback={null}>
          <AdminSidebar mobileOpen={mobile} onMobileClose={() => setMobile(false)} role={user.role} name={user.fullName} />
        </Suspense>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-20 items-center gap-3 px-4 md:px-8">
            <button onClick={() => setMobile(true)} className="grid h-11 w-11 place-items-center rounded-full border border-border md:hidden" aria-label="Open menu"><Menu size={20} className="text-primary" /></button>
            <p className="text-sm font-semibold tracking-wide text-muted-foreground">G-Force control room</p>
            <div className="flex-1" />
            <EmergencyBadge />
          </header>
          <main className="flex-1 overflow-x-hidden px-4 pb-8 md:px-8">{children}</main>
        </div>
      </div>
    </div>
  );
}
