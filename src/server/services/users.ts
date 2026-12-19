import 'server-only';
import { getDb } from '../db';
import { audit } from '../audit';
import { hashPassword, type Session } from '../auth';
import { randomPassword } from '../crypto';
import { HttpError, conflict, notFound } from '../http';

type Row = Record<string, any>;
const shape = (r: Row) => ({
  id: r.id, fullName: r.full_name, email: r.email, phone: r.phone, role: r.role, status: r.status, onCall: r.on_call,
  mfaEnabled: !!r.mfa_enabled_at, createdAt: r.created_at,
});

export async function listUsers(role?: string) {
  const db = await getDb();
  const rows = role === 'client'
    ? await db.q<Row>(`select * from users where role = 'client' order by created_at desc limit 200`)
    : await db.q<Row>(`select * from users where role <> 'client' order by role, full_name limit 200`);
  return rows.map(shape);
}

export async function createStaff(s: Session, u: { fullName: string; email: string; phone?: string; role: string; guardId?: string }, ip: string) {
  const db = await getDb();
  const temp = randomPassword(); // shown once to the admin; the person must change it at first sign-in
  const h = await hashPassword(temp);
  try {
    return await db.tx(async (q) => {
      if (u.guardId) { const g = await q<Row>('select 1 from guards where id = $1', [u.guardId]); if (!g[0]) throw new HttpError(400, 'validation', 'That guard record does not exist.'); }
      const r = await q<Row>(
        `insert into users (email, full_name, phone, role, guard_id, password_hash, must_change_password) values ($1,$2,$3,$4,$5,$6,true) returning *`,
        [u.email, u.fullName, u.phone ?? null, u.role, u.guardId ?? null, h],
      );
      await audit(q, { actor: { id: s.userId, role: s.role }, action: 'user.created', entity: 'user', entityId: r[0].id, ip, meta: { role: u.role } });
      return { user: shape(r[0]), temporaryPassword: temp };
    });
  } catch (e) {
    if ((e as { code?: string }).code === '23505' || /unique/i.test((e as Error).message)) throw conflict('A user with that email already exists.');
    throw e;
  }
}

export async function updateUser(s: Session, id: string, b: { status?: string; onCall?: boolean; resetMfa?: true; resetPassword?: true }, ip: string) {
  if (id === s.userId && b.status === 'disabled') throw new HttpError(400, 'validation', 'You cannot disable your own account.');
  const db = await getDb();
  return db.tx(async (q) => {
    const cur = await q<Row>('select * from users where id = $1', [id]);
    if (!cur.length) throw notFound();
    let temporaryPassword: string | undefined;
    if (b.status) await q('update users set status = $2, updated_at = now() where id = $1', [id, b.status]);
    if (b.onCall !== undefined) {
      if (cur[0].role === 'client' || cur[0].role === 'operator' || cur[0].role === 'guard') throw new HttpError(400, 'validation', 'Only supervisors and admins can be on call.');
      await q('update users set on_call = $2, updated_at = now() where id = $1', [id, b.onCall]);
    }
    if (b.resetMfa) {
      await q('update users set mfa_secret_enc = null, mfa_pending_enc = null, mfa_enabled_at = null, mfa_last_step = null, updated_at = now() where id = $1', [id]);
      await q('delete from recovery_codes where user_id = $1', [id]);
    }
    if (b.resetPassword) {
      temporaryPassword = randomPassword();
      await q('update users set password_hash = $2, must_change_password = true, updated_at = now() where id = $1', [id, await hashPassword(temporaryPassword)]);
    }
    // Any of these changes signs the person out everywhere.
    if (b.status === 'disabled' || b.resetMfa || b.resetPassword) await q('delete from sessions where user_id = $1', [id]);
    await audit(q, { actor: { id: s.userId, role: s.role }, action: 'user.updated', entity: 'user', entityId: id, ip, meta: { fields: Object.keys(b) } });
    const out = await q<Row>('select * from users where id = $1', [id]);
    return { user: shape(out[0]), ...(temporaryPassword ? { temporaryPassword } : {}) };
  });
}
