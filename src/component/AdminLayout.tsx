'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { AlertTriangle } from '@/components/icons';
import AppShell from '@/components/AppShell';
import { usePoll } from '@/lib/usePoll';

interface Props { user: { fullName: string; role: string }; children: React.ReactNode }

function EmergencyBadge() {
  const { data } = usePoll<{ openAlerts: number }>('/ops/count', 8000);
  const n = data?.openAlerts ?? 0;
  return (
    <Link href="/admin-dashboard" className={`${n ? 'flex' : 'hidden md:flex'} min-h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-extrabold ${n ? 'border-danger/40 bg-danger/10 text-danger' : 'border-border bg-muted text-muted-foreground'}`}>
      <AlertTriangle size={14} className={n ? 'motion-safe:animate-pulse' : ''} aria-hidden />{n}<span className="hidden sm:inline">&nbsp;open {n === 1 ? 'emergency' : 'emergencies'}</span>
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
