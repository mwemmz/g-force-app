import 'server-only';
import { getDb } from '../db';
import type { Session } from '../auth';

type Row = Record<string, any>;

// What staff are told about, taken from the audit log. Each line says what happened and where to go next.
const KINDS: Record<string, { title: string; href: string; tone: 'bad' | 'warn' | 'info' | 'good' }> = {
  'alert.triggered': { title: 'Emergency alert', href: '/admin-dashboard', tone: 'bad' },
  'alert.escalated': { title: 'Alert escalated to the on-call supervisor', href: '/admin-dashboard', tone: 'bad' },
  'booking.created': { title: 'New booking request', href: '/admin-dashboard?tab=bookings', tone: 'warn' },
  'booking.cancel': { title: 'A booking was cancelled', href: '/admin-dashboard?tab=bookings', tone: 'info' },
  'rating.created': { title: 'New rating from a client', href: '/admin-dashboard?tab=ratings', tone: 'info' },
  'support.client_message': { title: 'New client question', href: '/admin-dashboard?tab=support', tone: 'warn' },
  'checkin.in': { title: 'A guard checked in', href: '/admin-dashboard?tab=checkins', tone: 'good' },
  'checkin.out': { title: 'A guard checked out', href: '/admin-dashboard?tab=checkins', tone: 'info' },
  'chat.message': { title: 'New message in a group', href: '/admin-dashboard?tab=messages', tone: 'info' },
};
const ACTIONS = Object.keys(KINDS);

export async function feed(s: Session) {
  const db = await getDb();
  const seen = (await db.q<Row>('select seen_at from notif_seen where user_id = $1', [s.userId]))[0]?.seen_at ?? new Date(Date.now() - 86_400_000);
  const rows = await db.q<Row>(
    `select l.id, l.at, l.action, l.actor_role, l.meta, l.entity_id,
            g.full_name as guard_name, c.name as group_name
       from audit_log l
       left join guards g on l.action like 'checkin.%' and g.id::text = l.entity_id
       left join chat_groups c on l.action = 'chat.message' and c.id::text = l.entity_id
      where l.action = any($1::text[])
        and not (l.action = 'chat.message' and l.actor_role <> 'client')
        and not (l.action = 'booking.cancel' and l.actor_role <> 'client')
      order by l.id desc limit 60`, [ACTIONS]);
  const items = rows.map((r) => {
    const k = KINDS[r.action];
    let title = k.title;
    if (r.action === 'alert.triggered' && r.meta?.type === 'backup') title = 'A guard asked for backup';
    if (r.action === 'chat.message' && r.group_name) title = `New client message in ${r.group_name}`;
    if (r.action.startsWith('checkin.') && r.guard_name) title = `${r.guard_name} checked ${r.action === 'checkin.in' ? 'in' : 'out'}`;
    if (r.action === 'rating.created' && r.meta?.stars) title = `New ${r.meta.stars}-star rating`;
    return { id: r.id, at: r.at, title, href: k.href, tone: k.tone, unread: new Date(r.at) > new Date(seen) };
  });
  return { unread: items.filter((i) => i.unread).length, items };
}

export async function markSeen(s: Session) {
  const db = await getDb();
  await db.q(`insert into notif_seen (user_id, seen_at) values ($1, now()) on conflict (user_id) do update set seen_at = now()`, [s.userId]);
  return { ok: true };
}

/** Small numbers for the menu badges. */
export async function badges(s: Session) {
  const db = await getDb();
  const seen = (await db.q<Row>('select seen_at from notif_seen where user_id = $1', [s.userId]))[0]?.seen_at ?? new Date(Date.now() - 86_400_000);
  const r = await db.q<Row>(
    `select (select count(*)::int from alerts where status in ('triggered','acknowledged','dispatched')) as open_alerts,
            (select count(*)::int from bookings where status = 'requested') as pending_bookings,
            (select count(*)::int from support_threads where status = 'needs_staff') as needs_staff,
            (select count(*)::int from audit_log where action = any($1::text[]) and not (action = 'chat.message' and actor_role <> 'client') and not (action = 'booking.cancel' and actor_role <> 'client')
               and at > $2::timestamptz) as notifications`, [ACTIONS, seen]);
  return { openAlerts: r[0].open_alerts, pendingBookings: r[0].pending_bookings, needsStaff: r[0].needs_staff, notifications: r[0].notifications };
}
