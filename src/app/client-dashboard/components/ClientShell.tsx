import React from 'react';
import ClientTopbar from '@/components/ClientTopbar';
import type { PageUser } from '@/server/page-session';

export default function ClientShell({ user, eyebrow, title, description, wide, children }: { user: PageUser; eyebrow: string; title: string; description?: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className="client-dashboard min-h-screen bg-background">
      <ClientTopbar clientName={user.fullName} clientType={user.clientType} companyName={user.companyName} />
      <main className={`${wide ? 'max-w-screen-2xl' : 'max-w-3xl'} mx-auto px-4 sm:px-6 py-8 pb-28`}>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary mb-2">{eyebrow}</p>
        <h1 className="text-3xl font-extrabold text-foreground tracking-tight">{title}</h1>
        {description && <p className="text-sm text-muted-foreground mt-1">{description}</p>}
        <div className="mt-6 space-y-6">{children}</div>
      </main>
    </div>
  );
}
