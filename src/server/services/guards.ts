import 'server-only';
import { getDb } from '../db';
import { audit } from '../audit';
import type { Session } from '../auth';
import { notFound } from '../http';

type Row = Record<string, any>;
const shape = (r: Row) => ({ id: r.id, fullName: r.full_name, phone: r.phone, role: r.role, site: r.site, status: r.status, createdAt: r.created_at });

export async function listGuards() {
  const db = await getDb();
  return (await db.q<Row>('select * from guards order by status, full_name limit 500')).map(shape);
}

export async function createGuard(s: Session, g: { fullName: string; phone: string; role: string; site?: string }, ip: string) {
  const db = await getDb();
  return db.tx(async (q) => {
    const r = await q<Row>('insert into guards (full_name, phone, role, site) values ($1,$2,$3,$4) returning *', [g.fullName, g.phone, g.role, g.site ?? null]);
    await audit(q, { actor: { id: s.userId, role: s.role }, action: 'guard.created', entity: 'guard', entityId: r[0].id, ip });
    return shape(r[0]);
  });
}

export async function updateGuard(s: Session, id: string, g: { fullName?: string; phone?: string; role?: string; site?: string | null; status?: string }, ip: string) {
  const db = await getDb();
  // Only these fields can ever be written: the request body is never passed to the query as a whole.
  const sets: string[] = [];
  const p: unknown[] = [id];
  const add = (col: string, v: unknown) => { p.push(v); sets.push(`${col} = $${p.length}`); };
  if (g.fullName !== undefined) add('full_name', g.fullName);
  if (g.phone !== undefined) add('phone', g.phone);
  if (g.role !== undefined) add('role', g.role);
  if (g.site !== undefined) add('site', g.site);
  if (g.status !== undefined) add('status', g.status);
  return db.tx(async (q) => {
    await q(`update guards set ${sets.join(', ')}, updated_at = now(6) where id = $1`, p);
    const r = await q<Row>('select * from guards where id = $1', [id]);
    if (!r.length) throw notFound();
    await audit(q, { actor: { id: s.userId, role: s.role }, action: 'guard.updated', entity: 'guard', entityId: id, ip, meta: { fields: Object.keys(g) } });
    return shape(r[0]);
  });
}
