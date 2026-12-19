'use client';

import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import OpsBoard from './OpsBoard';
import GuardsPanel from './GuardsPanel';
import UsersPanel from './UsersPanel';
import SupportInbox from './SupportInbox';
import RecordingsPanel from './RecordingsPanel';
import PageHero from '@/components/PageHero';
import CallDock from '@/components/CallDock';
import { IMG } from '@/lib/imagery';

export default function AdminDashboardClient({ role, canWriteGuards, canCancel }: { role: string; canWriteGuards: boolean; canCancel: boolean }) {
  const tab = useSearchParams().get('tab') ?? 'overview';
  const [, force] = useState(0);
  useEffect(() => { force((n) => n + 1); }, [tab]);
  const support = tab === 'support';
  const recordings = tab === 'recordings';
  const guards = tab === 'guards';
  const users = tab === 'users' && role === 'admin';
  const hero = recordings ? <PageHero img={IMG.alerts} title="Recordings" sub="Voice messages, recorded calls and guard shift notes" />
    : support ? <PageHero img={IMG.users} title="Client questions" sub="Reply within 24 hours. Emergencies belong in the alert queue." />
    : users ? <PageHero img={IMG.users} title="Team accounts" sub="Create staff, reset sign-in and set who is on call" />
    : guards ? <PageHero img={IMG.guards} title="Guards" sub="Everyone on the roster and where they are posted" />
    : <PageHero img={IMG.opsBoard} title="Control room" sub="Live alerts, bookings and response times" />;
  return (
    <div className="space-y-5">
      <CallDock side="staff" />
      {hero}
      {recordings ? <RecordingsPanel role={role} /> : support ? <SupportInbox /> : users ? <UsersPanel /> : guards ? <GuardsPanel canWrite={canWriteGuards} /> : <OpsBoard canCancel={canCancel} canManageStaff={role === 'admin'} />}
    </div>
  );
}
