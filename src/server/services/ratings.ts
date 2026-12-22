import 'server-only';
import { getDb } from '../db';
import { audit } from '../audit';
import type { Session } from '../auth';
import { conflict, notFound } from '../http';

type Row = Record<string, any>;

/** Finished bookings this client has not rated yet. */
export async function pendingRatings(s: Session) {
  const db = await getDb();
  const rows = await db.q<Row>(
    `select b.id, b.site_name, to_char(b.end_date,'YYYY-MM-DD') as end_date, g.full_name as guard_name
       from bookings b left join guards g on g.id = b.assigned_guard_id
      where b.client_id = $1 and b.status = 'done' and not exists (select 1 from ratings r where r.booking_id = b.id)
      order by b.updated_at desc limit 5`, [s.userId]);
  return rows.map((r) => ({ bookingId: r.id, siteName: r.site_name, endDate: r.end_date, guardName: r.guard_name }));
}

export async function createRating(s: Session, b: { bookingId: string; stars: number; comment?: string }, ip: string) {
  const db = await getDb();
  return db.tx(async (q) => {
    const bk = (await q<Row>('select id, client_id, status, assigned_guard_id from bookings where id = $1 for update', [b.bookingId]))[0];
    if (!bk || bk.client_id !== s.userId) throw notFound(); // never reveal other clients' bookings
    if (bk.status !== 'done') throw conflict('You can rate a booking once it is finished.');
    const dup = await q<Row>('select 1 from ratings where booking_id = $1', [b.bookingId]);
    if (dup.length) throw conflict('You have already rated this booking.');
    const r = await q<Row>(`insert into ratings (booking_id, client_id, guard_id, stars, comment) values ($1,$2,$3,$4,$5) returning id`, [b.bookingId, s.userId, bk.assigned_guard_id, b.stars, b.comment || null]);
    await audit(q, { actor: { id: s.userId, role: s.role }, action: 'rating.created', entity: 'booking', entityId: b.bookingId, ip, meta: { stars: b.stars } });
    return { id: r[0].id };
  });
}

/** Staff view: overall score, how scores are spread, each guard's average, and the written feedback. */
export async function ratingOverview(o: { max?: number; limit: number }) {
  const db = await getDb();
  const p: unknown[] = [];
  let where = '';
  if (o.max) { p.push(o.max); where = `where r.stars <= $1`; }
  p.push(o.limit);
  const [sum, dist, byGuard, items] = await Promise.all([
    db.q<Row>(`select count(*)::int as n, round(avg(stars)::numeric, 2)::float as avg, count(*) filter (where created_at > now() - interval '30 days')::int as n30,
                      round((avg(stars) filter (where created_at > now() - interval '30 days'))::numeric, 2)::float as avg30 from ratings`),
    db.q<Row>(`select stars, count(*)::int as n from ratings group by stars`),
    db.q<Row>(`select g.id, g.full_name, count(r.id)::int as n, round(avg(r.stars)::numeric, 2)::float as avg from guards g join ratings r on r.guard_id = g.id group by g.id, g.full_name order by avg desc, n desc limit 30`),
    db.q<Row>(`select r.id, r.stars, r.comment, r.created_at, u.full_name as client_name, u.company_name, b.site_name, g.full_name as guard_name
                 from ratings r join users u on u.id = r.client_id join bookings b on b.id = r.booking_id left join guards g on g.id = r.guard_id ${where} order by r.created_at desc limit $${p.length}`, p),
  ]);
  const d: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const r of dist) d[r.stars] = r.n;
  return {
    summary: { count: sum[0].n, average: sum[0].avg, count30: sum[0].n30, average30: sum[0].avg30, distribution: d },
    byGuard: byGuard.map((r) => ({ guardId: r.id, guardName: r.full_name, count: r.n, average: r.avg })),
    items: items.map((r) => ({ id: r.id, stars: r.stars, comment: r.comment, at: r.created_at, client: r.company_name || r.client_name, site: r.site_name, guardName: r.guard_name })),
  };
}
