import 'server-only';
import { getDb } from '../db';
import { audit } from '../audit';
import type { Session } from '../auth';
import { HttpError, conflict, tooMany } from '../http';

type Row = Record<string, any>;
const shape = (r: Row) => ({
  id: r.id, kind: r.kind as 'in' | 'out', at: r.at, site: r.site, note: r.note, hasLocation: r.lat !== null && r.lat !== undefined,
  lat: r.lat ?? null, lng: r.lng ?? null, guardId: r.guard_id, guardName: r.guard_name ?? null,
});

async function guardOf(userId: string) {
  const db = await getDb();
  const r = await db.q<Row>(`select g.id, g.site, g.full_name from users u join guards g on g.id = u.guard_id where u.id = $1`, [userId]);
  if (!r[0]) throw new HttpError(400, 'validation', 'This login is not linked to a guard record. Ask the control room.');
  return r[0];
}

/** What the guard's own screen needs: am I checked in, and my last few check-ins. */
export async function myCheckins(s: Session) {
  const g = await guardOf(s.userId);
  const db = await getDb();
  const rows = await db.q<Row>(`select id, guard_id, kind, site, lat, lng, note, at from guard_checkins where guard_id = $1 order by at desc limit 6`, [g.id]);
  return { checkedIn: rows[0]?.kind === 'in', since: rows[0]?.kind === 'in' ? rows[0].at : null, site: g.site, recent: rows.map(shape) };
}

export async function checkIn(s: Session, b: { kind: 'in' | 'out'; lat?: number; lng?: number; note?: string }, ip: string) {
  const g = await guardOf(s.userId);
  const db = await getDb();
  return db.tx(async (q) => {
    await q('select id from guards where id = $1 for update', [g.id]); // two taps at once cannot both pass the checks below
    const last = (await q<Row>(`select kind, at from guard_checkins where guard_id = $1 order by at desc limit 1`, [g.id]))[0];
    if (b.kind === 'in' && last?.kind === 'in') throw conflict('You are already checked in.');
    if (b.kind === 'out' && last?.kind !== 'in') throw conflict('You are not checked in.');
    const recent = await q<Row>(`select count(*)::int as n from guard_checkins where guard_id = $1 and at > now() - interval '1 hour'`, [g.id]);
    if (recent[0].n >= 12) throw tooMany();
    const hasLoc = b.lat !== undefined && b.lng !== undefined;
    const r = await q<Row>(
      `insert into guard_checkins (guard_id, user_id, kind, site, lat, lng, note) values ($1,$2,$3,$4,$5,$6,$7) returning id, guard_id, kind, site, lat, lng, note, at`,
      [g.id, s.userId, b.kind, g.site, hasLoc ? b.lat : null, hasLoc ? b.lng : null, b.note || null]);
    await audit(q, { actor: { id: s.userId, role: s.role }, action: `checkin.${b.kind}`, entity: 'guard', entityId: g.id, ip, meta: { hasLocation: hasLoc } });
    return shape(r[0]);
  });
}

/** Staff view: who is at their post now, and the latest check-ins and check-outs. */
export async function listCheckins(o: { guardId?: string; limit: number }) {
  const db = await getDb();
  const p: unknown[] = [];
  let where = '';
  if (o.guardId) { p.push(o.guardId); where = `where c.guard_id = $1`; }
  p.push(o.limit);
  const [recent, now] = await Promise.all([
    db.q<Row>(`select c.id, c.guard_id, c.kind, c.site, c.lat, c.lng, c.note, c.at, g.full_name as guard_name from guard_checkins c join guards g on g.id = c.guard_id ${where} order by c.at desc limit $${p.length}`, p),
    db.q<Row>(`select g.id as guard_id, g.full_name as guard_name, g.site as guard_site, l.kind, l.at, l.site from guards g
                 left join lateral (select kind, at, site from guard_checkins where guard_id = g.id order by at desc limit 1) l on true
                where g.status = 'active' order by g.full_name`),
  ]);
  return {
    onSite: now.map((r) => ({ guardId: r.guard_id, guardName: r.guard_name, site: r.site ?? r.guard_site, state: r.kind === 'in' ? 'in' : 'out', since: r.at as string | null })),
    recent: recent.map(shape),
  };
}
