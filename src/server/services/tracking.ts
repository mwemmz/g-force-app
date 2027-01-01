import 'server-only';
import { getDb } from '../db';
import { env } from '../env';
import { HttpError, forbidden, notFound } from '../http';
import type { Session } from '../auth';
import { audit } from '../audit';
import { getChoices, getRoute, metres, type Point, type Route, type Trip } from '../routing';

type Row = Record<string, any>;

/** A position older than this is shown as "last seen", with no arrival time. */
export const LIVE_SECONDS = 90;
/** Older than this it is not shown at all. */
export const LOST_SECONDS = 600;

// A booking is "active" while it is in progress, or assigned and today (Lusaka) falls inside its dates.
const ACTIVE_BOOKING = `(b.status = 'in_progress' or (b.status = 'assigned' and (now() at time zone 'Africa/Lusaka')::date between b.start_date and b.end_date))`;

export type Position = { lat: number; lng: number; at: string; live: boolean };

async function positionOf(guardId: string): Promise<Position | null> {
  const db = await getDb();
  const r = (await db.q<Row>(`select lat, lng, at, extract(epoch from (now() - at))::int as age from guard_locations where guard_id = $1`, [guardId]))[0];
  if (!r || r.age > LOST_SECONDS) return null;
  return { lat: r.lat, lng: r.lng, at: r.at, live: r.age <= LIVE_SECONDS };
}

const point = (lat: unknown, lng: unknown): Point | null => (typeof lat === 'number' && typeof lng === 'number' ? { lat, lng } : null);
const routeFor = async (pos: Position | null, to: Point | null): Promise<Route | null> => (pos?.live && to ? getRoute(pos, to) : null);

// ---- Guard side ----

async function hasArrived(alertId: string): Promise<boolean> {
  const db = await getDb();
  return (await db.q(`select 1 from audit_log where action = 'alert.arrived' and entity_id = $1 limit 1`, [alertId])).length > 0;
}

/** What the guard is on right now: an emergency they were sent to comes first, then a booking. */
export async function guardJob(guardId: string) {
  const db = await getDb();
  const a = (await db.q<Row>(`select id, address_text, lat, lng from alerts where assigned_guard_id = $1 and status = 'dispatched' order by dispatched_at desc limit 1`, [guardId]))[0];
  if (a) return { kind: 'alert' as const, id: a.id as string, arrived: await hasArrived(a.id as string), address: (a.address_text as string | null) ?? null, lat: a.lat ?? null, lng: a.lng ?? null };
  const b = (await db.q<Row>(`select b.site_name, b.site_address, b.site_lat, b.site_lng from booking_guards bg join bookings b on b.id = bg.booking_id
      where bg.guard_id = $1 and ${ACTIVE_BOOKING} order by (b.status = 'in_progress') desc, b.start_date limit 1`, [guardId]))[0];
  if (b) return { kind: 'booking' as const, address: `${b.site_name}, ${b.site_address}`, lat: b.site_lat ?? null, lng: b.site_lng ?? null };
  return null;
}

async function ownGuard(s: Session): Promise<string> {
  const db = await getDb();
  const r = (await db.q<Row>(`select guard_id from users where id = $1`, [s.userId]))[0];
  if (!r?.guard_id) throw new HttpError(400, 'validation', 'This login is not linked to a guard record. Ask the control room.');
  return r.guard_id;
}

export const myJob = async (s: Session) => ({ job: await guardJob(await ownGuard(s)) });

/** A position is only kept while the guard has a job. Outside one, nothing is stored and any old position is removed. */
export async function saveLocation(s: Session, p: { lat: number; lng: number; accuracy?: number }) {
  const guardId = await ownGuard(s);
  const db = await getDb();
  if (!(await guardJob(guardId))) {
    await db.q('delete from guard_locations where guard_id = $1', [guardId]);
    return { sharing: false };
  }
  await db.q(`insert into guard_locations (guard_id, lat, lng, accuracy_m) values ($1,$2,$3,$4)
    on conflict (guard_id) do update set lat = excluded.lat, lng = excluded.lng, accuracy_m = excluded.accuracy_m, at = now()`,
    [guardId, p.lat, p.lng, p.accuracy ?? null]);
  return { sharing: true };
}

/**
 * The ways from the guard to their own job. Both ends come from the database; the request can only say walking or driving
 * and add stops on the way.
 */
export async function guardRoute(s: Session, trip: Trip) {
  const guardId = await ownGuard(s);
  const job = await guardJob(guardId);
  const to = job ? point(job.lat, job.lng) : null;
  const position = job ? await positionOf(guardId) : null;
  const routes = position?.live && to ? await getChoices(position, to, trip) : [];
  return { position, routes, options: !!env.routing.googleKey };
}

/** The guard says they have reached the emergency they were sent to. Saying it twice records it once. */
export async function markArrived(s: Session, ip: string) {
  const job = await guardJob(await ownGuard(s));
  if (job?.kind !== 'alert') throw new HttpError(409, 'conflict', 'You are not on an emergency.');
  if (!job.arrived) {
    const db = await getDb();
    await db.tx(async (q) => { await audit(q, { actor: { id: s.userId, role: s.role }, action: 'alert.arrived', entity: 'alert', entityId: job.id, ip }); });
  }
  return { arrived: true };
}

// ---- Client side ----

export type Hidden = 'not_started' | 'other_call' | 'no_signal' | null;

/**
 * The client's guards for their own open emergency and their own active bookings. Everything is found from the session:
 * the client cannot name a guard or a record, so they can never follow a guard who is not working for them right now.
 */
export async function clientTracking(s: Session) {
  if (s.role !== 'client') throw forbidden();
  const db = await getDb();
  const alert = (await db.q<Row>(`select id, status, address_text, lat, lng, assigned_guard_id from alerts
      where client_id = $1 and status in ('triggered','acknowledged','dispatched') order by triggered_at desc limit 1`, [s.userId]))[0];

  type Entry = { guardId: string; name: string; phone: string; reason: 'alert' | 'booking'; site: string | null; active: boolean; to: Point | null };
  const entries: Entry[] = [];
  if (alert?.status === 'dispatched' && alert.assigned_guard_id) {
    const g = (await db.q<Row>('select full_name, phone from guards where id = $1', [alert.assigned_guard_id]))[0];
    entries.push({ guardId: alert.assigned_guard_id, name: g.full_name, phone: g.phone, reason: 'alert', site: alert.address_text, active: true, to: point(alert.lat, alert.lng) });
  }
  const rows = await db.q<Row>(`select g.id as guard_id, g.full_name, g.phone, b.site_name, b.site_lat, b.site_lng, ${ACTIVE_BOOKING} as active
      from bookings b join booking_guards bg on bg.booking_id = b.id join guards g on g.id = bg.guard_id
     where b.client_id = $1 and b.status in ('assigned','in_progress') and b.end_date >= (now() at time zone 'Africa/Lusaka')::date - 1
     order by active desc, b.start_date, g.full_name limit 20`, [s.userId]);
  for (const r of rows) {
    if (entries.some((e) => e.guardId === r.guard_id)) continue;
    entries.push({ guardId: r.guard_id, name: r.full_name, phone: r.phone, reason: 'booking', site: r.site_name, active: r.active, to: point(r.site_lat, r.site_lng) });
  }

  const guards = await Promise.all(entries.slice(0, 8).map(async (e) => {
    let hidden: Hidden = e.active ? null : 'not_started';
    // While a guard is answering somebody else's emergency, their position would show where that other person is.
    if (!hidden && (await db.q(`select 1 from alerts where assigned_guard_id = $1 and status = 'dispatched' and client_id <> $2 limit 1`, [e.guardId, s.userId])).length) hidden = 'other_call';
    const position = hidden ? null : await positionOf(e.guardId);
    if (!hidden && !position) hidden = 'no_signal';
    return { name: e.name, phone: e.phone, reason: e.reason, site: e.site, destination: e.to, position, hidden, route: await routeFor(position, e.to) };
  }));
  return { alert: alert ? { status: alert.status as string, hasLocation: alert.lat !== null } : null, guards };
}

// ---- Control room ----

type GuardRow = { id: string; name: string; position: Point | null; source: 'live' | 'checkin' | null; at: string | null; busy: boolean };

/** Every active guard with their last known position: live while on a job, otherwise their last check-in of the past 12 hours. */
async function roster(): Promise<GuardRow[]> {
  const db = await getDb();
  const rows = await db.q<Row>(`select g.id, g.full_name, l.lat as live_lat, l.lng as live_lng, l.at as live_at, c.lat as in_lat, c.lng as in_lng, c.at as in_at,
        exists (select 1 from alerts x where x.assigned_guard_id = g.id and x.status = 'dispatched') as busy
      from guards g
      left join guard_locations l on l.guard_id = g.id and l.at > now() - ($1 || ' seconds')::interval
      left join lateral (select lat, lng, at from guard_checkins where guard_id = g.id and lat is not null and at > now() - interval '12 hours' order by at desc limit 1) c on true
     where g.status = 'active' order by g.full_name limit 200`, [String(LOST_SECONDS)]);
  return rows.map((r) => {
    const live = point(r.live_lat, r.live_lng);
    const p = live ?? point(r.in_lat, r.in_lng);
    return { id: r.id, name: r.full_name, position: p, source: live ? 'live' : p ? 'checkin' : null, at: live ? r.live_at : p ? r.in_at : null, busy: !!r.busy };
  });
}

/** The whole picture for the map screen: where every guard is and where the control room is. */
export async function fleetMap() {
  return { base: env.controlRoomLocation, guards: await roster() };
}

/** Where the drawn route starts. */
export type Origin = { kind: 'assigned' | 'chosen' | 'nearest' | 'base'; name: string; position: Point };

/**
 * One emergency, with a road route to it from the moment it arrives. The route starts at the guard sent to it;
 * before anyone is sent, at the nearest free guard (or the one the operator picks); with no guard position at all, at the control room.
 */
export async function alertTracking(alertId: string, fromGuardId?: string) {
  const db = await getDb();
  const a = (await db.q<Row>(`select a.id, a.status, a.address_text, a.lat, a.lng, a.assigned_guard_id, g.full_name as guard_name, g.phone as guard_phone
      from alerts a left join guards g on g.id = a.assigned_guard_id where a.id = $1`, [alertId]))[0];
  if (!a) throw notFound();
  const to = point(a.lat, a.lng);
  const open = ['triggered', 'acknowledged', 'dispatched'].includes(a.status);
  const position = open && a.assigned_guard_id ? await positionOf(a.assigned_guard_id) : null;

  const all = open ? await roster() : [];
  const available = all.filter((g) => !g.busy).map(({ busy, ...g }) => ({ ...g, distanceM: g.position && to ? Math.round(metres(g.position, to)) : null }))
    .sort((x, y) => (x.distanceM ?? Infinity) - (y.distanceM ?? Infinity));

  let origin: Origin | null = null;
  if (open && to) {
    if (a.assigned_guard_id) {
      const last = position ?? all.find((g) => g.id === a.assigned_guard_id)?.position;
      if (last) origin = { kind: 'assigned', name: a.guard_name, position: { lat: last.lat, lng: last.lng } };
    } else {
      const chosen = available.find((g) => g.id === fromGuardId && g.position);
      const g = chosen ?? available.find((x) => x.position);
      if (g?.position) origin = { kind: chosen ? 'chosen' : 'nearest', name: g.name, position: g.position };
    }
    if (!origin && env.controlRoomLocation) origin = { kind: 'base', name: 'Control room', position: env.controlRoomLocation };
  }

  return {
    alert: { status: a.status as string, address: a.address_text as string | null, location: to },
    guard: a.assigned_guard_id ? { name: a.guard_name as string, phone: a.guard_phone as string, position } : null,
    origin,
    route: origin && to ? await getRoute(origin.position, to) : null,
    available,
    arrived: await hasArrived(alertId),
  };
}
