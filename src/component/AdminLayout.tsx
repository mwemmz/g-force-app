'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import { usePoll } from '@/lib/usePoll';

interface Props { user: { fullName: string; role: string }; children: React.ReactNode }

function EmergencyBadge() {
  const { data } = usePoll<{ openAlerts: number }>('/ops/count', 8000);
  const n = data?.openAlerts ?? 0;
  return (
    <Link href="/admin-dashboard" className={`${n ? 'flex' : 'hidden md:flex'} min-h-10 flex-col items-end justify-center leading-tight text-white`}>
      <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-white/60">Emergencies</span>
      <span className="flex items-center gap-2 text-sm font-extrabold tabular-nums">{n} open<span aria-hidden className={`h-2.5 w-2.5 rounded-full ${n ? 'bg-[#ff6b63] motion-safe:animate-pulse' : 'bg-[#2fbf71]'}`} /></span>
    </Link>
  );
}

export default function AdminLayout({ user, children }: Props) {
  return (
    <Suspense fallback={null}>
      <AppShell variant="admin" name={user.fullName} role={user.role} badge={<EmergencyBadge />}>
        <main className="flex-1 overflow-x-hidden p-3 pb-24 md:p-6">{children}</main>
      </AppShell>
    </Suspense>
  );
}
