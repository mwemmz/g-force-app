import 'server-only';
import { getDb } from '../db';
import { audit } from '../audit';
import { escalateOverdueAlerts } from './alerts';
import type { Session } from '../auth';
import { HttpError } from '../http';
import { serviceLabel } from '../../lib/services';

type Row = Record<string, any>;

function range(from?: string, to?: string) {
  const today = new Date().toISOString().slice(0, 10);
  const end = to ?? today;
  const start = from ?? new Date(Date.now() - 29 * 86400_000).toISOString().slice(0, 10);
  const days = (new Date(end).getTime() - new Date(start).getTime()) / 86400_000;
  if (!(days >= 0) || days > 366) throw new HttpError(400, 'validation', 'Choose a date range of up to one year.');
  return { start, end };
}

// Spreadsheet programs run text that starts with = + - or @ as a formula. Prefix such cells so they stay text.
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? '' : v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
export const toCsv = (head: string[], rows: unknown[][]) => [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

export async function incidents(from?: string, to?: string) {
  const { start, end } = range(from, to);
  const db = await getDb();
  return db.q<Row>(
    `select a.id, a.type, a.status, a.triggered_at, a.acknowledged_at, a.dispatched_at, a.resolved_at, a.escalated_at,
            u.full_name as client_name, g.full_name as guard_name,
            cast(round(timestampdiff(microsecond, a.triggered_at, a.acknowledged_at) / 1000000) as signed) as ack_seconds,
            cast(round(timestampdiff(microsecond, a.triggered_at, a.resolved_at) / 1000000) as signed) as resolve_seconds
       from alerts a join users u on u.id = a.client_id left join guards g on g.id = a.assigned_guard_id
      where a.triggered_at >= $1 and a.triggered_at < date_add($2, interval 1 day) order by a.triggered_at desc limit 5000`, [start, end]);
}

export async function summary(from?: string, to?: string) {
  const { start, end } = range(from, to);
  const db = await getDb();
  const [alertsByType, alertStats, p90, bookingsByStatus, bookingsPerDay] = await Promise.all([
    db.q<Row>(`select type, count(*) as n from alerts where triggered_at >= $1 and triggered_at < date_add($2, interval 1 day) group by type order by n desc`, [start, end]),
    db.q<Row>(`select count(*) as total,
        cast(coalesce(round(avg(timestampdiff(microsecond, triggered_at, acknowledged_at) / 1000000)), 0) as signed) as avg_ack,
        cast(coalesce(round(avg(timestampdiff(microsecond, triggered_at, resolved_at) / 1000000)), 0) as signed) as avg_resolve,
        cast(coalesce(sum(escalated_at is not null), 0) as signed) as escalated,
        cast(coalesce(sum(status = 'false_alarm'), 0) as signed) as false_alarms
       from alerts where triggered_at >= $1 and triggered_at < date_add($2, interval 1 day)`, [start, end]),
    // 90th percentile of the time to acknowledge.
    db.q<Row>(`select cast(round(percentile_cont(0.9) within group (order by timestampdiff(microsecond, triggered_at, acknowledged_at) / 1000000) over ()) as signed) as p90_ack
        from alerts where acknowledged_at is not null and triggered_at >= $1 and triggered_at < date_add($2, interval 1 day) limit 1`, [start, end]),
    db.q<Row>(`select status, count(*) as n from bookings where created_at >= $1 and created_at < date_add($2, interval 1 day) group by status`, [start, end]),
    db.q<Row>(`select date_format(created_at,'%Y-%m-%d') as day, count(*) as n from bookings where created_at >= $1 and created_at < date_add($2, interval 1 day) group by 1 order by 1`, [start, end]),
  ]);
  return { from: start, to: end, alerts: { byType: alertsByType, ...alertStats[0], p90_ack: p90[0]?.p90_ack ?? 0 }, bookings: { byStatus: bookingsByStatus, perDay: bookingsPerDay } };
}

export async function incidentsCsv(from?: string, to?: string) {
  const rows = await incidents(from, to);
  return toCsv(
    ['Alert ID', 'Type', 'Status', 'Client', 'Guard', 'Triggered', 'Acknowledged', 'Dispatched', 'Resolved', 'Seconds to acknowledge', 'Seconds to resolve', 'Escalated'],
    rows.map((r) => [r.id, r.type, r.status, r.client_name, r.guard_name, r.triggered_at, r.acknowledged_at, r.dispatched_at, r.resolved_at, r.ack_seconds, r.resolve_seconds, r.escalated_at ? 'yes' : 'no']),
  );
}

export async function bookingsCsv(from?: string, to?: string) {
  const { start, end } = range(from, to);
  const db = await getDb();
  const rows = await db.q<Row>(
    `select b.id, b.status, b.services, b.site_name, date_format(b.start_date,'%Y-%m-%d') as start_date, date_format(b.end_date,'%Y-%m-%d') as end_date,
            b.guards_requested, b.created_at, u.full_name as client_name,
            (select group_concat(x.full_name order by x.full_name separator '; ') from booking_guards bg join guards x on x.id = bg.guard_id where bg.booking_id = b.id) as guard_name
       from bookings b join users u on u.id = b.client_id
      where b.created_at >= $1 and b.created_at < date_add($2, interval 1 day) order by b.created_at desc limit 5000`, [start, end]);
  return toCsv(
    ['Booking ID', 'Status', 'Client', 'Site', 'Services', 'Start', 'End', 'Guards requested', 'Assigned guard', 'Created'],
    rows.map((r) => [r.id, r.status, r.client_name, r.site_name, (r.services as string[]).map(serviceLabel).join('; '), r.start_date, r.end_date, r.guards_requested, r.guard_name, r.created_at]),
  );
}

export async function assignmentsCsv() {
  const db = await getDb();
  const rows = await db.q<Row>(
    `select g.full_name as guard, g.phone, g.status as guard_status, b.id as booking_id, b.status, b.site_name, u.full_name as client
       from guards g left join (booking_guards bg join bookings b on b.id = bg.booking_id and b.status in ('assigned','in_progress')) on bg.guard_id = g.id
       left join users u on u.id = b.client_id order by g.full_name limit 5000`);
  return toCsv(['Guard', 'Phone', 'Guard status', 'Booking ID', 'Booking status', 'Site', 'Client'], rows.map((r) => [r.guard, r.phone, r.guard_status, r.booking_id, r.status, r.site_name, r.client]));
}

export async function auditLog(limit: number, offset: number) {
  const db = await getDb();
  return db.q<Row>(
    `select l.id, l.at, l.action, l.entity, l.entity_id, l.actor_role, l.ip, l.meta, u.full_name as actor_name
       from audit_log l left join users u on u.id = l.actor_id order by l.id desc limit $1 offset $2`, [limit, offset]);
}

export async function logExport(s: Session, what: string, ip: string) {
  const db = await getDb();
  await audit(db.q, { actor: { id: s.userId, role: s.role }, action: 'report.exported', entity: what, ip });
}

/** Everything the control-room screen needs in one call. Escalation runs first, so the screen never shows stale state. */
export async function opsOverview() {
  await escalateOverdueAlerts();
  const db = await getDb();
  const [k, activity] = await Promise.all([
    db.q<Row>(`select
        (select count(*) from alerts where status in ('triggered','acknowledged','dispatched')) as open_alerts,
        (select count(*) from alerts where status = 'triggered') as unacknowledged,
        (select count(*) from alerts where escalated_at is not null and status = 'triggered') as escalated_open,
        (select count(*) from bookings where status = 'requested') as pending_bookings,
        (select count(*) from bookings where status in ('assigned','in_progress')) as active_bookings,
        (select count(*) from guards where status = 'active') as active_guards,
        (select cast(coalesce(round(avg(timestampdiff(microsecond, triggered_at, acknowledged_at) / 1000000)), 0) as signed) from alerts where triggered_at > now(6) - interval 24 hour and acknowledged_at is not null) as avg_ack_24h,
        (select count(*) from users where role in ('supervisor','admin') and on_call and status = 'active') as on_call_supervisors`),
    db.q<Row>(`select l.id, l.at, l.action, l.entity, l.entity_id, l.actor_role, l.meta, u.full_name as actor_name
        from audit_log l left join users u on u.id = l.actor_id
       where l.action like 'alert.%' or l.action like 'booking.%' or l.action like 'guard.%' order by l.id desc limit 15`),
  ]);
  const r = k[0];
  return {
    kpis: {
      openAlerts: r.open_alerts, unacknowledged: r.unacknowledged, escalatedOpen: r.escalated_open, pendingBookings: r.pending_bookings,
      activeBookings: r.active_bookings, activeGuards: r.active_guards, avgAckSeconds24h: r.avg_ack_24h, onCallSupervisors: r.on_call_supervisors,
    },
    activity: activity.map((a) => ({ id: a.id, at: a.at, action: a.action, entity: a.entity, entityId: a.entity_id, actorName: a.actor_name, actorRole: a.actor_role })),
  };
}
