'use client';

import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import OpsBoard from './OpsBoard';
import GuardsPanel from './GuardsPanel';
import UsersPanel from './UsersPanel';
import SupportInbox from './SupportInbox';
import RecordingsPanel from './RecordingsPanel';
import ClientsPanel from './ClientsPanel';
import BookingsPanel from './BookingsPanel';
import CheckinsPanel from './CheckinsPanel';
import RatingsPanel from './RatingsPanel';
import MessagesPanel from './MessagesPanel';
import NotificationsPanel from './NotificationsPanel';
import LiveMap from './LiveMap';
import SettingsPanel from './SettingsPanel';
import StaffBand from '@/components/StaffBand';
import CallDock from '@/components/CallDock';

export default function AdminDashboardClient({ role, canWriteGuards, canCancel }: { role: string; canWriteGuards: boolean; canCancel: boolean }) {
  const sp = useSearchParams();
  const tab = sp.get('tab') ?? 'overview';
  const ctype = sp.get('type') === 'corporate' ? 'corporate' : sp.get('type') === 'individual' ? 'individual' : null;
  const [, force] = useState(0);
  useEffect(() => { force((n) => n + 1); }, [tab]);
  const support = tab === 'support';
  const recordings = tab === 'recordings';
  const guards = tab === 'guards';
  const users = tab === 'users' && role === 'admin';
  const heads: Record<string, [string, string]> = {
    clients: [ctype === 'corporate' ? 'Corporate clients' : ctype === 'individual' ? 'Individual clients' : 'All clients', 'Who we protect, their bookings and alerts'],
    messages: ['Client groups', 'Announcements and group chats with clients'],
    bookings: ['Bookings', 'Confirm requests, assign a guard, then start and finish the job'],
    checkins: ['Guard check-ins', 'Who is at their post right now'],
    ratings: ['Ratings and feedback', 'How clients rate our guards'],
    map: ['Live map', 'Emergencies, the route to each one, and where your guards are'],
    notifications: ['Notifications', 'What needs your attention'],
    settings: ['Settings', 'Your account and system set-up'],
  };
  const head = heads[tab]
    ?? (recordings ? ['Recordings', 'Voice messages, recorded calls and guard shift notes']
    : support ? ['Client questions', 'Reply within 24 hours. Emergencies belong in the alert queue.']
    : users ? ['Team accounts', 'Create staff, reset sign-in and set who is on call']
    : guards ? ['Guards', 'Everyone on the roster and where they are posted'] : null);
  const body = tab === 'clients' ? <ClientsPanel key={ctype ?? 'all'} type={ctype} isAdmin={role === 'admin'} />
    : tab === 'messages' ? <MessagesPanel canManage={role === 'admin' || role === 'supervisor'} />
    : tab === 'bookings' ? <BookingsPanel canCancel={canCancel} />
    : tab === 'checkins' ? <CheckinsPanel />
    : tab === 'map' ? <LiveMap />
    : tab === 'ratings' ? <RatingsPanel />
    : tab === 'notifications' ? <NotificationsPanel />
    : tab === 'settings' ? <SettingsPanel />
    : null;
  return (
    <div className="space-y-3 md:space-y-5">
      {head && <StaffBand title={head[0]} sub={head[1]} />}
      {body ?? (recordings ? <RecordingsPanel role={role} /> : support ? <SupportInbox /> : users ? <UsersPanel /> : guards ? <GuardsPanel canWrite={canWriteGuards} canDelete={role === 'admin'} /> : <OpsBoard canCancel={canCancel} canManageStaff={role === 'admin'} />)}
      {/* The dashboard carries its own heading on wide screens; this one is for phone screen readers. */}
      {!head && <h1 className="sr-only md:hidden">Control room</h1>}
      {/* Floats over the page; kept last so it never pushes the band down. */}
      <CallDock side="staff" />
    </div>
  );
}
