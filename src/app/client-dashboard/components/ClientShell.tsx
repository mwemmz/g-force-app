import React, { Suspense } from 'react';
import Link from 'next/link';
import { AlertTriangle } from '@/components/icons';
import AppShell from '@/components/AppShell';
import CallDock from '@/components/CallDock';
import PushReconnect from '@/components/PushReconnect';
import type { PageUser } from '@/server/page-session';

// Phone-first column for every client screen. `footer` replaces the tab bar with two action buttons that stay at the bottom.
export default function ClientShell({ user, footer, children }: { user: PageUser; footer?: React.ReactNode; children: React.ReactNode }) {
  const sos = (
    <Link href="/client-dashboard#emergency-sos" aria-label="Go to the emergency button" className="flex min-h-10 items-center gap-2 rounded-lg bg-danger-solid px-4 text-xs font-extrabold text-white transition-[transform,opacity] duration-150 ease-strong hover:opacity-90 active:scale-[0.97]">
      <AlertTriangle size={15} aria-hidden />Emergency
    </Link>
  );
  return (
    <Suspense fallback={null}>
      <CallDock side="client" />
      <PushReconnect owner={user.email} />
      <AppShell variant="client" name={user.fullName} subtitle={user.companyName ?? (user.clientType === 'corporate' ? 'Company' : 'Individual')} badge={sos} hideTabs={!!footer}>
        <main className={`mx-auto w-full max-w-md flex-1 px-4 pt-4 md:max-w-[1400px] md:px-8 md:pb-10 md:pt-6 ${footer ? 'pb-4' : 'pb-32'}`}>
          {children}
          {footer && <div className="sticky bottom-0 z-20 -mx-4 mt-6 flex gap-3 bg-gradient-to-t from-background via-background/90 to-transparent px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-6 md:static md:mx-0 md:max-w-xl md:bg-none md:px-0 md:pb-0">{footer}</div>}
        </main>
      </AppShell>
    </Suspense>
  );
}
