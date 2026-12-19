import 'server-only';
import { randomInt } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';
import QRCode from 'qrcode';
import { env } from './env';
import { getDb, type Q } from './db';
import { audit } from './audit';
import { isStaff, type Role } from './authz';
import {
  decrypt, encrypt, hashRecoveryCode, newRecoveryCode, newTotpSecret, otpauthUri, randomToken, sha256, verifyTotp,
} from './crypto';

export const SESSION_COOKIE = env.isProd ? '__Host-gf_session' : 'gf_session';

// Staff sessions are short (one shift, 60 min idle). Client sessions are longer.
const POLICY = {
  staff: { absoluteMs: 12 * 3600_000, idleMs: 60 * 60_000 },
  client: { absoluteMs: 7 * 24 * 3600_000, idleMs: 24 * 3600_000 },
  guard: { absoluteMs: 14 * 3600_000, idleMs: 8 * 3600_000 }, // roughly one shift; password only, no control-room powers
};
const policyFor = (role: Role) => (isStaff(role) ? POLICY.staff : role === 'guard' ? POLICY.guard : POLICY.client);

// OWASP minimum for argon2id: m=19 MiB, t=2, p=1.
const ARGON = { memoryCost: 19456, timeCost: 2, parallelism: 1 };
export const hashPassword = (p: string) => hash(p, ARGON);
let dummyHash: Promise<string> | undefined;

export interface Session {
  sessionId: string;
  userId: string;
  role: Role;
  email: string;
  fullName: string;
  phone: string | null;
  clientType: 'individual' | 'corporate' | null;
  companyName: string | null;
  onCall: boolean;
  mfaVerified: boolean;
  mfaEnabled: boolean;
  mustChangePassword: boolean;
  /** True only when the session may use the application (MFA done for staff, password changed). */
  full: boolean;
}

interface SessionRow {
  sid: string; mfa_verified: boolean; last_seen_at: Date; expires_at: Date;
  id: string; email: string; full_name: string; phone: string | null; role: Role;
  client_type: 'individual' | 'corporate' | null; company_name: string | null; on_call: boolean;
  mfa_enabled_at: Date | null; must_change_password: boolean;
}

export async function sessionFromToken(token: string | undefined | null): Promise<Session | null> {
  if (!token || token.length < 20 || token.length > 100) return null;
  const db = await getDb();
  const rows = await db.q<SessionRow>(
    `select s.id as sid, s.mfa_verified, s.last_seen_at, s.expires_at,
            u.id, u.email, u.full_name, u.phone, u.role, u.client_type, u.company_name, u.on_call,
            u.mfa_enabled_at, u.must_change_password
       from sessions s join users u on u.id = s.user_id
      where s.token_hash = $1 and s.expires_at > now() and u.status = 'active'`,
    [sha256(token)],
  );
  const r = rows[0];
  if (!r) return null;
  const idleFor = Date.now() - new Date(r.last_seen_at).getTime();
  if (idleFor > policyFor(r.role).idleMs) {
    await db.q('delete from sessions where id = $1', [r.sid]);
    return null;
  }
  if (idleFor > 60_000) await db.q('update sessions set last_seen_at = now() where id = $1', [r.sid]);
  const staff = isStaff(r.role);
  return {
    sessionId: r.sid, userId: r.id, role: r.role, email: r.email, fullName: r.full_name, phone: r.phone,
    clientType: r.client_type, companyName: r.company_name, onCall: r.on_call,
    mfaVerified: r.mfa_verified, mfaEnabled: !!r.mfa_enabled_at, mustChangePassword: r.must_change_password,
    full: (!staff || r.mfa_verified) && !r.must_change_password,
  };
}

export async function createSession(q: Q, userId: string, role: Role, mfaVerified: boolean, ip: string, ua: string | null) {
  const token = randomToken(32); // CSPRNG, always fresh at login (no session fixation)
  const expires = new Date(Date.now() + policyFor(role).absoluteMs);
  await q(
    `insert into sessions (user_id, token_hash, mfa_verified, expires_at, ip, user_agent) values ($1,$2,$3,$4,$5,$6)`,
    [userId, sha256(token), mfaVerified, expires.toISOString(), ip.slice(0, 64), ua ? ua.slice(0, 200) : null],
  );
  return { token, expires };
}

export const cookieOptions = (expires: Date) => ({
  httpOnly: true, secure: env.isProd, sameSite: 'lax' as const, path: '/', expires,
});

// ---------------- rate limiting (stored in the database, so it holds across instances) ----------------
const WINDOW = "interval '15 minutes'";

async function failures(q: Q, kind: string, key: string): Promise<number> {
  const rows = await q<{ n: number }>(
    `select count(*)::int as n from auth_attempts
      where kind = $1 and key = $2 and ok = false and at > now() - ${WINDOW}
        and at > coalesce((select max(at) from auth_attempts where kind = $1 and key = $2 and ok), '-infinity'::timestamptz)`,
    [kind, key],
  );
  return rows[0]?.n ?? 0;
}
const record = (q: Q, kind: string, key: string, ok: boolean) =>
  q('insert into auth_attempts (kind, key, ok) values ($1,$2,$3)', [kind, key, ok]);

export class AuthError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}
const TOO_MANY = new AuthError(429, 'rate_limited', 'Too many attempts. Please wait 15 minutes and try again.');
const BAD_LOGIN = new AuthError(401, 'invalid_credentials', 'Incorrect email or password.');

async function prune(q: Q) {
  if (randomInt(50) === 0) await q(`delete from auth_attempts where at < now() - interval '2 days'`);
}

// ---------------- login ----------------
export async function login(emailIn: string, passwordIn: string, ip: string, ua: string | null) {
  const db = await getDb();
  const email = emailIn.trim().toLowerCase();
  const ipKey = sha256('ip:' + ip);
  const acctKey = sha256('acct:' + email); // keyed on the typed email, so unknown accounts behave the same
  await prune(db.q);
  if ((await failures(db.q, 'login_ip', ipKey)) >= 30 || (await failures(db.q, 'login_acct', acctKey)) >= 5) {
    await audit(db.q, { action: 'auth.rate_limited', ip, meta: { target: 'login' } });
    throw TOO_MANY;
  }
  const rows = await db.q<{ id: string; password_hash: string; role: Role; status: string; must_change_password: boolean; mfa_enabled_at: Date | null; full_name: string }>(
    'select id, password_hash, role, status, must_change_password, mfa_enabled_at, full_name from users where lower(email) = $1',
    [email],
  );
  const u = rows[0];
  // Always run a hash verification, so response time does not reveal whether the account exists.
  dummyHash ??= hashPassword('dummy-password-for-timing-only');
  let ok = false;
  try {
    ok = await verify(u?.password_hash ?? (await dummyHash), passwordIn);
  } catch {
    ok = false;
  }
  if (!u || !ok || u.status !== 'active') {
    await record(db.q, 'login_ip', ipKey, false);
    await record(db.q, 'login_acct', acctKey, false);
    await audit(db.q, { action: 'auth.login_failed', ip, meta: { emailHash: acctKey.slice(0, 12) } });
    throw BAD_LOGIN;
  }
  await record(db.q, 'login_acct', acctKey, true);
  const staff = isStaff(u.role);
  const { token, expires } = await createSession(db.q, u.id, u.role, !staff, ip, ua);
  await audit(db.q, { actor: { id: u.id, role: u.role }, action: 'auth.login', entity: 'user', entityId: u.id, ip });
  const next = u.must_change_password ? 'change_password' : staff ? (u.mfa_enabled_at ? 'mfa_verify' : 'mfa_enroll') : 'done';
  return { token, expires, role: u.role, next, fullName: u.full_name };
}

export async function logout(sessionId: string, actor: { id: string; role: string }, ip: string) {
  const db = await getDb();
  await db.q('delete from sessions where id = $1', [sessionId]);
  await audit(db.q, { actor, action: 'auth.logout', ip });
}

// ---------------- MFA ----------------
export async function mfaBeginSetup(s: Session) {
  if (!isStaff(s.role)) throw new AuthError(403, 'forbidden', 'Not required for this account.');
  if (s.mfaEnabled) throw new AuthError(409, 'already_enabled', 'Two-step sign-in is already set up.');
  const db = await getDb();
  const secret = newTotpSecret();
  await db.q('update users set mfa_pending_enc = $2, updated_at = now() where id = $1', [s.userId, encrypt(secret, s.userId)]);
  const uri = otpauthUri(secret, s.email);
  return { secret, otpauthUri: uri, qr: await QRCode.toDataURL(uri, { margin: 1, width: 220 }) };
}

export async function mfaEnable(s: Session, code: string, ip: string) {
  const db = await getDb();
  await mfaThrottle(db.q, s.userId);
  const rows = await db.q<{ mfa_pending_enc: string | null }>('select mfa_pending_enc from users where id = $1', [s.userId]);
  const pending = rows[0]?.mfa_pending_enc;
  if (!pending) throw new AuthError(409, 'no_setup', 'Start the setup first.');
  const secret = decrypt(pending, s.userId);
  const step = verifyTotp(secret, code);
  if (step === null) {
    await record(db.q, 'mfa', sha256('u:' + s.userId), false);
    throw new AuthError(400, 'invalid_code', 'That code is not correct.');
  }
  const codes = Array.from({ length: 8 }, newRecoveryCode);
  await db.tx(async (q) => {
    await q(
      `update users set mfa_secret_enc = $2, mfa_pending_enc = null, mfa_enabled_at = now(), mfa_last_step = $3, updated_at = now() where id = $1`,
      [s.userId, encrypt(secret, s.userId), step],
    );
    await q('delete from recovery_codes where user_id = $1', [s.userId]);
    for (const c of codes) await q('insert into recovery_codes (user_id, code_hash) values ($1,$2)', [s.userId, hashRecoveryCode(c)]);
    await q('update sessions set mfa_verified = true where id = $1', [s.sessionId]);
    await audit(q, { actor: { id: s.userId, role: s.role }, action: 'auth.mfa_enabled', entity: 'user', entityId: s.userId, ip });
  });
  await record(db.q, 'mfa', sha256('u:' + s.userId), true);
  return { recoveryCodes: codes };
}

async function mfaThrottle(q: Q, userId: string) {
  if ((await failures(q, 'mfa', sha256('u:' + userId))) >= 5) throw TOO_MANY;
}

export async function mfaVerifyLogin(s: Session, codeIn: string, ip: string) {
  const db = await getDb();
  if (!isStaff(s.role) || !s.mfaEnabled) throw new AuthError(409, 'not_applicable', 'Two-step sign-in is not set up.');
  await mfaThrottle(db.q, s.userId);
  const key = sha256('u:' + s.userId);
  const rows = await db.q<{ mfa_secret_enc: string }>('select mfa_secret_enc from users where id = $1', [s.userId]);
  const secret = decrypt(rows[0].mfa_secret_enc, s.userId);
  const code = codeIn.trim();
  let ok = false;
  let usedRecovery = false;
  if (/^\d{6}$/.test(code)) {
    const step = verifyTotp(secret, code);
    if (step !== null) {
      // A code can only be used once: the step must be newer than the last accepted one.
      const upd = await db.q(
        'update users set mfa_last_step = $2 where id = $1 and (mfa_last_step is null or mfa_last_step < $2) returning id',
        [s.userId, step],
      );
      ok = upd.length === 1;
    }
  } else {
    const upd = await db.q(
      'update recovery_codes set used_at = now() where user_id = $1 and code_hash = $2 and used_at is null returning id',
      [s.userId, hashRecoveryCode(code)],
    );
    ok = upd.length === 1;
    usedRecovery = ok;
  }
  if (!ok) {
    await record(db.q, 'mfa', key, false);
    await audit(db.q, { actor: { id: s.userId, role: s.role }, action: 'auth.mfa_failed', ip });
    throw new AuthError(400, 'invalid_code', 'That code is not correct.');
  }
  await record(db.q, 'mfa', key, true);
  await db.q('update sessions set mfa_verified = true where id = $1', [s.sessionId]);
  await audit(db.q, { actor: { id: s.userId, role: s.role }, action: usedRecovery ? 'auth.mfa_recovery_used' : 'auth.mfa_ok', ip });
}

// ---------------- password change / registration ----------------
export async function changePassword(s: Session, current: string, next: string, ip: string) {
  const db = await getDb();
  const rows = await db.q<{ password_hash: string }>('select password_hash from users where id = $1', [s.userId]);
  let ok = false;
  try { ok = await verify(rows[0].password_hash, current); } catch { ok = false; }
  if (!ok) throw new AuthError(400, 'invalid_credentials', 'Your current password is not correct.');
  if (current === next) throw new AuthError(400, 'same_password', 'Choose a different password.');
  const h = await hashPassword(next);
  await db.tx(async (q) => {
    await q('update users set password_hash = $2, must_change_password = false, updated_at = now() where id = $1', [s.userId, h]);
    // Sign out every other session when the password changes.
    await q('delete from sessions where user_id = $1 and id <> $2', [s.userId, s.sessionId]);
    await audit(q, { actor: { id: s.userId, role: s.role }, action: 'auth.password_changed', entity: 'user', entityId: s.userId, ip });
  });
}

export interface RegisterInput {
  fullName: string; email: string; phone: string; password: string;
  clientType: 'individual' | 'corporate'; companyName?: string;
}
export const CONSENT_VERSION = 'v1-2026-12';

export async function registerClient(i: RegisterInput, ip: string, ua: string | null) {
  const db = await getDb();
  const ipKey = sha256('ip:' + ip);
  if ((await failures(db.q, 'register', ipKey)) >= 10) throw TOO_MANY;
  await record(db.q, 'register', ipKey, false); // every attempt counts; cleared by nothing, ages out after 15 min
  const h = await hashPassword(i.password);
  try {
    return await db.tx(async (q) => {
      const rows = await q<{ id: string }>(
        `insert into users (email, full_name, phone, role, client_type, company_name, password_hash, consent_at, consent_version)
         values ($1,$2,$3,'client',$4,$5,$6, now(), $7) returning id`,
        [i.email, i.fullName, i.phone, i.clientType, i.clientType === 'corporate' ? i.companyName ?? null : null, h, CONSENT_VERSION],
      );
      const id = rows[0].id;
      const { token, expires } = await createSession(q, id, 'client', true, ip, ua);
      await audit(q, { actor: { id, role: 'client' }, action: 'auth.register', entity: 'user', entityId: id, ip, meta: { consent: CONSENT_VERSION } });
      return { token, expires };
    });
  } catch (e) {
    if ((e as { code?: string }).code === '23505' || /unique/i.test((e as Error).message)) {
      // Same message whether or not the email exists, so the form cannot be used to probe for accounts.
      throw new AuthError(400, 'cannot_register', 'We could not create an account with these details.');
    }
    throw e;
  }
}
