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
import SettingsPanel from './SettingsPanel';
import PageHero from '@/components/PageHero';
import CallDock from '@/components/CallDock';
import { IMG, type Img } from '@/lib/imagery';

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
  const heroes: Record<string, [Img, string, string]> = {
    clients: [IMG.users, ctype === 'corporate' ? 'Corporate clients' : ctype === 'individual' ? 'Individual clients' : 'All clients', 'Who we protect, their bookings and alerts'],
    messages: [IMG.alerts, 'Client groups', 'Announcements and group chats with clients'],
    bookings: [IMG.bookings, 'Bookings', 'Requests, assignments and jobs in progress'],
    checkins: [IMG.guards, 'Guard check-ins', 'Who is at their post right now'],
    ratings: [IMG.guard, 'Ratings and feedback', 'How clients rate our guards'],
    notifications: [IMG.opsBoard, 'Notifications', 'What needs your attention'],
    settings: [IMG.profile, 'Settings', 'Your account and system set-up'],
  };
  const h = heroes[tab];
  const hero = h ? <PageHero img={h[0]} title={h[1]} sub={h[2]} />
    : recordings ? <PageHero img={IMG.alerts} title="Recordings" sub="Voice messages, recorded calls and guard shift notes" />
    : support ? <PageHero img={IMG.users} title="Client questions" sub="Reply within 24 hours. Emergencies belong in the alert queue." />
    : users ? <PageHero img={IMG.users} title="Team accounts" sub="Create staff, reset sign-in and set who is on call" />
    : guards ? <PageHero img={IMG.guards} title="Guards" sub="Everyone on the roster and where they are posted" />
    : <PageHero img={IMG.opsBoard} title="Control room" sub="Live alerts, bookings and response times" />;
  const body = tab === 'clients' ? <ClientsPanel key={ctype ?? 'all'} type={ctype} isAdmin={role === 'admin'} />
    : tab === 'messages' ? <MessagesPanel canManage={role === 'admin' || role === 'supervisor'} />
    : tab === 'bookings' ? <BookingsPanel canCancel={canCancel} />
    : tab === 'checkins' ? <CheckinsPanel />
    : tab === 'ratings' ? <RatingsPanel />
    : tab === 'notifications' ? <NotificationsPanel />
    : tab === 'settings' ? <SettingsPanel />
    : null;
  return (
    <div className="space-y-3 md:space-y-5">
      <CallDock side="staff" />
      <div className="hidden md:block">{hero}</div>
      {/* Phones get a plain title: a photograph there only pushes the work off the screen. */}
      <h1 className={tab === 'overview' ? 'sr-only md:hidden' : 'font-display text-2xl font-extrabold tracking-tight text-foreground md:hidden'}>{hero.props.title}</h1>
      {body ?? (recordings ? <RecordingsPanel role={role} /> : support ? <SupportInbox /> : users ? <UsersPanel /> : guards ? <GuardsPanel canWrite={canWriteGuards} canDelete={role === 'admin'} /> : <OpsBoard canCancel={canCancel} canManageStaff={role === 'admin'} />)}
    </div>
  );
}
