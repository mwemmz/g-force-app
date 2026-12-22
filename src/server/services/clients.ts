import 'server-only';
import { getDb } from '../db';
import { audit } from '../audit';
import type { Session } from '../auth';
import { notFound, tooMany } from '../http';

type Row = Record<string, any>;

/** The client directory. Staff only (the route checks client:read). Search matches name, company, email and phone. */
export async function listClients(o: { type?: string; q?: string; limit: number; offset: number }) {
  const db = await getDb();
  const p: unknown[] = [];
  const where = [`u.role = 'client'`];
  if (o.type) { p.push(o.type); where.push(`u.client_type = $${p.length}`); }
  if (o.q) { p.push(`%${o.q.replace(/[%_\\]/g, (c) => '\\' + c)}%`); where.push(`(u.full_name ilike $${p.length} or u.company_name ilike $${p.length} or u.email ilike $${p.length} or u.phone ilike $${p.length})`); }
  const counts = await db.q<Row>(`select count(*) filter (where client_type = 'individual')::int as individual, count(*) filter (where client_type = 'corporate')::int as corporate, count(*)::int as total from users where role = 'client'`);
  p.push(o.limit, o.offset);
  const rows = await db.q<Row>(
    `select u.id, u.full_name, u.email, u.phone, u.client_type, u.company_name, u.status, u.created_at,
        (select count(*)::int from bookings b where b.client_id = u.id) as bookings,
        (select count(*)::int from bookings b where b.client_id = u.id and b.status in ('requested','confirmed','assigned','in_progress')) as open_bookings,
        (select count(*)::int from alerts a where a.client_id = u.id and a.triggered_at > now() - interval '30 days') as alerts_30d
       from users u where ${where.join(' and ')} order by u.created_at desc limit $${p.length - 1} offset $${p.length}`, p);
  return {
    counts: counts[0],
    items: rows.map((r) => ({
      id: r.id, fullName: r.full_name, email: r.email, phone: r.phone, type: r.client_type, company: r.company_name, status: r.status,
      createdAt: r.created_at, bookings: r.bookings, openBookings: r.open_bookings, alerts30d: r.alerts_30d,
    })),
  };
}

export async function getClient(id: string) {
  const db = await getDb();
  const u = (await db.q<Row>(`select id, full_name, email, phone, client_type, company_name, status, created_at from users where id = $1 and role = 'client'`, [id]))[0];
  if (!u) throw notFound();
  const [bookings, alerts, notes, groups, rating] = await Promise.all([
    db.q<Row>(`select b.id, b.status, b.site_name, to_char(b.start_date,'YYYY-MM-DD') as start_date, to_char(b.end_date,'YYYY-MM-DD') as end_date, b.guards_requested, g.full_name as guard_name
                 from bookings b left join guards g on g.id = b.assigned_guard_id where b.client_id = $1 order by b.created_at desc limit 8`, [id]),
    db.q<Row>(`select id, type, status, triggered_at from alerts where client_id = $1 order by triggered_at desc limit 8`, [id]),
    db.q<Row>(`select n.id, n.body, n.created_at, u.full_name as author from client_notes n left join users u on u.id = n.author_id where n.client_id = $1 order by n.created_at desc limit 30`, [id]),
    db.q<Row>(`select g.id, g.name from chat_groups g where not g.archived and (g.kind = 'all_clients' or (g.kind = 'all_individual' and $2 = 'individual') or (g.kind = 'all_corporate' and $2 = 'corporate')
                 or (g.kind = 'special' and exists (select 1 from chat_group_members m where m.group_id = g.id and m.user_id = $1))) order by g.name`, [id, u.client_type]),
    db.q<Row>(`select round(avg(stars)::numeric, 1)::float as avg, count(*)::int as n from ratings where client_id = $1`, [id]),
  ]);
  return {
    client: { id: u.id, fullName: u.full_name, email: u.email, phone: u.phone, type: u.client_type, company: u.company_name, status: u.status, createdAt: u.created_at },
    bookings: bookings.map((b) => ({ id: b.id, status: b.status, siteName: b.site_name, startDate: b.start_date, endDate: b.end_date, guards: b.guards_requested, guardName: b.guard_name })),
    alerts: alerts.map((a) => ({ id: a.id, type: a.type, status: a.status, at: a.triggered_at })),
    notes: notes.map((n) => ({ id: n.id, body: n.body, at: n.created_at, author: n.author })),
    groups: groups.map((g) => ({ id: g.id, name: g.name })),
    ratingsGiven: { avg: rating[0].avg, count: rating[0].n },
  };
}

export async function addClientNote(s: Session, clientId: string, body: string, ip: string) {
  const db = await getDb();
  return db.tx(async (q) => {
    const c = await q<Row>(`select id from users where id = $1 and role = 'client'`, [clientId]);
    if (!c.length) throw notFound();
    const recent = await q<Row>(`select count(*)::int as n from client_notes where author_id = $1 and created_at > now() - interval '10 minutes'`, [s.userId]);
    if (recent[0].n >= 30) throw tooMany();
    const r = await q<Row>(`insert into client_notes (client_id, author_id, body) values ($1,$2,$3) returning id, created_at`, [clientId, s.userId, body]);
    // The note text stays out of the audit log.
    await audit(q, { actor: { id: s.userId, role: s.role }, action: 'client.note_added', entity: 'user', entityId: clientId, ip });
    return { id: r[0].id, body, at: r[0].created_at, author: s.fullName };
  });
}
