import React from 'react';
import ClientTopbar from '@/components/ClientTopbar';
import type { PageUser } from '@/server/page-session';

export default function ClientShell({ user, title, description, children }: { user: PageUser; title: string; description?: string; home?: boolean; eyebrow?: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className="client-dashboard min-h-[100dvh] bg-background">
      <ClientTopbar clientName={user.fullName} clientType={user.clientType} companyName={user.companyName} />
      <main className="mx-auto max-w-4xl px-4 pb-28 pt-8 sm:px-6 md:pb-12">
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">{title}</h1>
        {description && <p className="mt-1 max-w-xl text-sm text-muted-foreground">{description}</p>}
        <div className="mt-6 space-y-6">{children}</div>
      </main>
    </div>
  );
}
