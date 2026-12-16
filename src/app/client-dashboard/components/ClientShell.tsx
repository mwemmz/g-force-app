import React, { Suspense } from 'react';
import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import AppShell from '@/components/AppShell';
import type { PageUser } from '@/server/page-session';

export default function ClientShell({ user, title, description, children }: { user: PageUser; title: string; description?: string; home?: boolean; eyebrow?: string; wide?: boolean; children: React.ReactNode }) {
  const sos = (
    <Link href="/client-dashboard#emergency-sos" aria-label="Go to the emergency button" className="flex min-h-10 items-center gap-2 rounded-lg bg-danger-solid px-3 text-xs font-extrabold text-white transition-[transform,opacity] duration-150 ease-strong hover:opacity-90 active:scale-[0.97]">
      <AlertTriangle size={15} aria-hidden />Emergency
    </Link>
  );
  return (
    <Suspense fallback={null}>
      <AppShell variant="client" name={user.fullName} subtitle={user.companyName ?? (user.clientType === 'corporate' ? 'Company' : 'Individual')} badge={sos}>
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-10 pt-6 sm:px-6 md:pt-8">
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">{title}</h1>
          {description && <p className="mt-1 max-w-xl text-sm text-muted-foreground">{description}</p>}
          <div className="mt-6 space-y-5">{children}</div>
        </main>
      </AppShell>
    </Suspense>
  );
}
