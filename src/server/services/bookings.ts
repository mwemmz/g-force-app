import 'server-only';
import { getDb } from '../db';
import { audit } from '../audit';
import { can } from '../authz';
import type { Session } from '../auth';
import { HttpError, conflict, forbidden, notFound, tooMany } from '../http';

const COLS = `b.id, b.status, b.services, b.site_name, b.site_address,
  date_format(b.start_date,'%Y-%m-%d') as start_date, date_format(b.end_date,'%Y-%m-%d') as end_date,
  b.guards_requested, time_format(b.start_time,'%H:%i') as start_time, b.duration_hours, b.notes, b.site_lat, b.site_lng, b.created_at, b.updated_at, b.assigned_guard_id,
  u.full_name as client_name, u.client_type, u.company_name, g.full_name as guard_name, g.phone as guard_phone,
  (select json_arrayagg(json_object('id', x.id, 'name', x.full_name, 'phone', x.phone) order by (x.id = b.assigned_guard_id) desc, x.full_name)
     from booking_guards bg join guards x on x.id = bg.guard_id where bg.booking_id = b.id) as guards`;
const FROM = `from bookings b join users u on u.id = b.client_id left join guards g on g.id = b.assigned_guard_id`;

type Row = Record<string, any>;
const shape = (r: Row, staff: boolean) => ({
  id: r.id, status: r.status, services: r.services, siteName: r.site_name, siteAddress: r.site_address,
  startDate: r.start_date, endDate: r.end_date, guardsRequested: r.guards_requested, startTime: r.start_time, durationHours: r.duration_hours, guards: typeof r.guards === 'string' ? JSON.parse(r.guards) : r.guards ?? [], notes: r.notes, siteLat: r.site_lat, siteLng: r.site_lng,
  createdAt: r.created_at, updatedAt: r.updated_at,
  ...(staff ? { client: { name: r.client_name, type: r.client_type, company: r.company_name } } : {}),
  guard: r.assigned_guard_id ? { id: r.assigned_guard_id, name: r.guard_name, phone: r.guard_phone } : null,
});

export async function createBooking(s: Session, b: {
  services: string[]; siteName: string; siteAddress: string; startDate: string; endDate?: string; startTime?: string; durationHours?: number; guardsRequested: number; notes?: string; siteLat?: number; siteLng?: number;
}, ip: string) {
  const db = await getDb();
  // Guard bookings: the end date follows from the start and the length (wall-clock arithmetic, Lusaka has no daylight saving).
  const endDate = b.endDate ?? new Date(Date.parse(`${b.startDate}T${b.startTime}:00Z`) + b.durationHours! * 3600_000 - 1).toISOString().slice(0, 10);
  const recent = await db.q<{ n: number }>(`select count(*) as n from bookings where client_id = $1 and created_at > now(6) - interval 1 hour`, [s.userId]);
  if (recent[0].n >= 10) throw tooMany('You have sent many requests. Please wait before sending another.');
  return db.tx(async (q) => {
    const rows = await q<Row>(
      `insert into bookings (client_id, services, site_name, site_address, start_date, end_date, guards_requested, notes, site_lat, site_lng, start_time, duration_hours)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
      [s.userId, JSON.stringify(b.services), b.siteName, b.siteAddress, b.startDate, endDate, b.guardsRequested, b.notes ?? null, b.siteLat ?? null, b.siteLng ?? null, b.startTime ?? null, b.durationHours ?? null],
    );
    await audit(q, { actor: { id: s.userId, role: s.role }, action: 'booking.created', entity: 'booking', entityId: rows[0].id, ip, meta: { services: b.services } });
    const out = await q<Row>(`select ${COLS} ${FROM} where b.id = $1`, [rows[0].id]);
    return shape(out[0], false);
  });
}

export async function listBookings(s: Session, o: { limit: number; offset: number; status?: string }) {
  const db = await getDb();
  const staff = can(s.role, 'booking:read_all');
  const where: string[] = [];
  const p: unknown[] = [];
  if (!staff) { p.push(s.userId); where.push(`b.client_id = $${p.length}`); } // clients only ever see their own rows
  if (o.status) { p.push(o.status); where.push(`b.status = $${p.length}`); }
  p.push(o.limit, o.offset);
  const rows = await db.q<Row>(
    `select ${COLS} ${FROM} ${where.length ? 'where ' + where.join(' and ') : ''} order by b.created_at desc limit $${p.length - 1} offset $${p.length}`, p,
  );
  return rows.map((r) => shape(r, staff));
}

export async function transitionBooking(s: Session, id: string, a: { action: string; guardId?: string; guardIds?: string[] }, ip: string) {
  const db = await getDb();
  const cur = (await db.q<Row>('select id, client_id, status, guards_requested from bookings where id = $1', [id]))[0];
  const isOwner = cur && cur.client_id === s.userId;
  if (!cur || (s.role === 'client' && !isOwner)) throw notFound(); // do not reveal other clients' records
  if (s.role === 'client') {
    if (!(a.action === 'cancel' && cur.status === 'requested')) throw forbidden();
  } else {
    if (!can(s.role, 'booking:transition')) throw forbidden();
    if (a.action === 'cancel' && !can(s.role, 'booking:cancel_any')) throw forbidden();
  }
  const rules: Record<string, { from: string[]; to: string }> = {
    confirm: { from: ['requested'], to: 'confirmed' },
    assign: { from: ['confirmed'], to: 'assigned' },
    start: { from: ['assigned'], to: 'in_progress' },
    complete: { from: ['in_progress'], to: 'done' },
    cancel: { from: ['requested', 'confirmed', 'assigned', 'in_progress'], to: 'cancelled' },
  };
  const rule = rules[a.action];
  if (!rule.from.includes(cur.status)) throw conflict(`This booking is ${cur.status.replace('_', ' ')}, so it cannot be changed that way.`);
  let guardIds: string[] = [];
  if (a.action === 'assign') {
    // The admin assigns exactly as many guards as the client asked for.
    guardIds = [...new Set(a.guardIds ?? (a.guardId ? [a.guardId] : []))];
    const need = cur.guards_requested as number;
    if (guardIds.length !== need) throw new HttpError(400, 'validation', need === 1 ? 'Choose a guard.' : `This booking asks for ${need} guards. Choose ${need}.`);
    const g = await db.q('select 1 from guards where id in ($1) and status = $2', [guardIds, 'active']);
    if (g.length !== need) throw new HttpError(400, 'validation', 'One of those guards is not available.');
  }
  const guardId = guardIds[0] ?? null;
  return db.tx(async (q) => {
    // The WHERE on the current status makes the change safe against two people acting at once.
    const upd = await q(
      `update bookings set status = $3, assigned_guard_id = coalesce($4, assigned_guard_id), updated_at = now(6)
        where id = $1 and status = $2`,
      [id, cur.status, rule.to, guardId],
    );
    if (!upd.length) throw conflict('Someone else just changed this booking. Refresh and try again.');
    for (const gid of guardIds) await q('insert into booking_guards (booking_id, guard_id) values ($1,$2) on duplicate key update guard_id = guard_id', [id, gid]);
    await audit(q, { actor: { id: s.userId, role: s.role }, action: `booking.${a.action}`, entity: 'booking', entityId: id, ip, meta: { from: cur.status, to: rule.to, ...(guardIds.length ? { guardIds } : {}) } });
    const out = await q<Row>(`select ${COLS} ${FROM} where b.id = $1`, [id]);
    return shape(out[0], s.role !== 'client');
  });
}
