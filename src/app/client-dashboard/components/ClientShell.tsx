import React from 'react';
import Link from 'next/link';
import { ChevronLeft, Plus } from 'lucide-react';
import ClientTopbar, { SignOutButton } from '@/components/ClientTopbar';
import type { PageUser } from '@/server/page-session';

// A phone-width column on every screen size, like the reference app.
export default function ClientShell({ user, title, description, home, children }: { user: PageUser; title?: string; description?: string; home?: boolean; eyebrow?: string; wide?: boolean; children: React.ReactNode }) {
  const first = user.fullName.split(' ')[0];
  return (
    <div className="client-dashboard min-h-[100dvh] bg-[#050606]">
      <div className="mx-auto min-h-[100dvh] max-w-[430px] bg-background md:border-x md:border-border">
        <ClientTopbar clientName={user.fullName} clientType={user.clientType} companyName={user.companyName} />
        <main className="px-5 pb-28 pt-6">
          {home ? (
            <header className="flex items-start justify-between gap-3">
              <div>
                <h1 className="text-[22px] font-semibold leading-tight text-foreground">Hi {first} <span aria-hidden>👋</span></h1>
                {description && <p className="mt-1 max-w-[220px] text-sm text-muted-foreground">{description}</p>}
              </div>
              <div className="flex items-center gap-2">
                <SignOutButton />
                <Link href="/client-dashboard/bookings" aria-label="New booking" className="grid h-11 w-11 place-items-center rounded-full bg-primary text-primary-foreground transition-transform duration-150 ease-strong active:scale-[0.97]"><Plus size={20} /></Link>
              </div>
            </header>
          ) : (
            <header className="grid grid-cols-[2.75rem_1fr_2.75rem] items-center gap-2">
              <Link href="/client-dashboard" aria-label="Back to home" className="grid h-11 w-11 place-items-center rounded-full bg-card text-foreground transition-transform duration-150 ease-strong active:scale-[0.97]"><ChevronLeft size={20} /></Link>
              <h1 className="text-center text-base font-semibold text-foreground">{title}</h1>
              <SignOutButton />
            </header>
          )}
          <div className="mt-6 space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
