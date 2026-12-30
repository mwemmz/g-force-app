import { beforeAll, describe, expect, it } from 'vitest';
import { call, cookieOf, mkUser, PW, req, signIn, ORIGIN } from './helpers';
import { getDb } from '@/server/db';
import { currentStep, totpAt, verifyTotp, newTotpSecret } from '@/server/crypto';
import { csvCell } from '@/server/services/reports';

const R = async (p: string) => await import('@/app/api/' + p + '/route');
let ids: Record<string, string> = {};
let cookies: Record<string, string> = {};
let guardId = '';

const bookingBody = { services: ['patrol'], siteName: 'Test site', siteAddress: '1 Test Road, Lusaka', startDate: '2027-01-10', endDate: '2027-02-10', guardsRequested: 2 };

beforeAll(async () => {
  ids.clientA = await mkUser('client', 'a@test.example');
  ids.clientB = await mkUser('client', 'b@test.example');
  ids.operator = await mkUser('operator', 'op@test.example');
  ids.supervisor = await mkUser('supervisor', 'sup@test.example', { onCall: true, phone: '+260970002000' });
  ids.admin = await mkUser('admin', 'admin@test.example');
  for (const [k, e] of [['clientA', 'a@test.example'], ['clientB', 'b@test.example'], ['operator', 'op@test.example'], ['supervisor', 'sup@test.example'], ['admin', 'admin@test.example']] as const)
    cookies[k] = (await signIn(e, '10.0.2.' + (Object.keys(cookies).length + 1))).cookie;
  const db = await getDb();
  guardId = (await db.q<{ id: string }>(`insert into guards (full_name, phone, role) values ('Guard One','+260970003000','patrol') returning id`))[0].id;
});

describe('authentication', () => {
  it('hides whether an account exists (same error for unknown email and wrong password)', async () => {
    const login = (await R('auth/login')).POST;
    const a = await call(login, req('POST', '/api/auth/login', { body: { email: 'nobody@test.example', password: 'whatever-long-1' }, ip: '10.9.0.1' }));
    const b = await call(login, req('POST', '/api/auth/login', { body: { email: 'a@test.example', password: 'wrong-password-1' }, ip: '10.9.0.2' }));
    expect(a.status).toBe(401); expect(b.status).toBe(401);
    expect(a.body.error.message).toBe(b.body.error.message);
  });
  it('locks an account after 5 failures, even for the right password, and for unknown emails too', async () => {
    const login = (await R('auth/login')).POST;
    await mkUser('client', 'lock@test.example');
    for (let i = 0; i < 5; i++) await call(login, req('POST', '/api/auth/login', { body: { email: 'lock@test.example', password: 'wrong-password-' + i }, ip: '10.9.1.' + i }));
    const ok = await call(login, req('POST', '/api/auth/login', { body: { email: 'lock@test.example', password: PW }, ip: '10.9.1.99' }));
    expect(ok.status).toBe(429);
    for (let i = 0; i < 5; i++) await call(login, req('POST', '/api/auth/login', { body: { email: 'ghost@test.example', password: 'wrong-password-' + i }, ip: '10.9.2.' + i }));
    const ghost = await call(login, req('POST', '/api/auth/login', { body: { email: 'ghost@test.example', password: 'x'.repeat(12) }, ip: '10.9.2.99' }));
    expect(ghost.status).toBe(429);
  });
  it('rate limits a single source address', async () => {
    const login = (await R('auth/login')).POST;
    let last = 0;
    for (let i = 0; i < 32; i++) last = (await call(login, req('POST', '/api/auth/login', { body: { email: `x${i}@test.example`, password: 'wrong-password-1' }, ip: '10.9.3.1' }))).status;
    expect(last).toBe(429);
  });
  it('issues a new random session on every login and sets safe cookie flags', async () => {
    const login = (await R('auth/login')).POST;
    const a = await call(login, req('POST', '/api/auth/login', { body: { email: 'b@test.example', password: PW }, ip: '10.9.4.1' }));
    const b = await call(login, req('POST', '/api/auth/login', { body: { email: 'b@test.example', password: PW }, ip: '10.9.4.2' }));
    expect(cookieOf(a.setCookie)).not.toBe(cookieOf(b.setCookie));
    expect(a.setCookie).toMatch(/HttpOnly/i);
    expect(a.setCookie).toMatch(/SameSite=lax/i);
  });
  it('rejects registration without consent, with unknown fields, and with a weak password', async () => {
    const reg = (await R('auth/register')).POST;
    const base = { fullName: 'New Person', email: 'new@test.example', phone: '+260971112233', password: PW, clientType: 'individual' };
    expect((await call(reg, req('POST', '/api/auth/register', { body: { ...base, consent: false }, ip: '10.9.5.1' }))).status).toBe(400);
    expect((await call(reg, req('POST', '/api/auth/register', { body: { ...base, consent: true, role: 'admin' }, ip: '10.9.5.1' }))).status).toBe(400);
    expect((await call(reg, req('POST', '/api/auth/register', { body: { ...base, consent: true, password: 'short' }, ip: '10.9.5.1' }))).status).toBe(400);
    const ok = await call(reg, req('POST', '/api/auth/register', { body: { ...base, consent: true }, ip: '10.9.5.2' }));
    expect(ok.status).toBe(201);
    const row = (await (await getDb()).q<{ role: string; consent_at: string }>(`select role, consent_at from users where email = 'new@test.example'`))[0];
    expect(row.role).toBe('client'); expect(row.consent_at).toBeTruthy();
    const dup = await call(reg, req('POST', '/api/auth/register', { body: { ...base, consent: true }, ip: '10.9.5.3' }));
    expect(dup.status).toBe(400);
  });
  it('stores passwords as argon2id, never in plain text', async () => {
    const row = (await (await getDb()).q<{ password_hash: string }>(`select password_hash from users where email = 'a@test.example'`))[0];
    expect(row.password_hash.startsWith('$argon2id$')).toBe(true);
    expect(row.password_hash).not.toContain(PW);
  });
  it('stores only a hash of the session token', async () => {
    const token = cookies.clientA.split('=')[1];
    const rows = await (await getDb()).q<{ token_hash: string }>('select token_hash from sessions');
    expect(rows.some((r) => r.token_hash === token)).toBe(false);
  });
});

describe('two-step sign-in (staff)', () => {
  it('blocks staff with only a password from the application until MFA is done', async () => {
    const login = (await R('auth/login')).POST;
    await mkUser('operator', 'op2@test.example');
    const r = await call(login, req('POST', '/api/auth/login', { body: { email: 'op2@test.example', password: PW }, ip: '10.9.6.1' }));
    expect(r.body.data.next).toBe('mfa_enroll');
    const c = cookieOf(r.setCookie);
    const ops = await call((await R('ops/overview')).GET, req('GET', '/api/ops/overview', { cookie: c }));
    expect(ops.status).toBe(403);
    expect(ops.body.error.code).toBe('step_up_required');
  });
  it('rejects a replayed TOTP code and wrong codes, and lets a recovery code work exactly once', async () => {
    await mkUser('operator', 'op3@test.example');
    const first = await signIn('op3@test.example', '10.9.7.1'); // enrolls; consumes the current step
    const login = (await R('auth/login')).POST;
    const verify = (await R('auth/mfa/verify')).POST;
    const l = await call(login, req('POST', '/api/auth/login', { body: { email: 'op3@test.example', password: PW }, ip: '10.9.7.2' }));
    expect(l.body.data.next).toBe('mfa_verify');
    const c = cookieOf(l.setCookie);
    const replay = await call(verify, req('POST', '/api/auth/mfa/verify', { cookie: c, body: { code: totpAt(first.secret, currentStep()) } }));
    expect(replay.status).toBe(400);
    const next = await call(verify, req('POST', '/api/auth/mfa/verify', { cookie: c, body: { code: totpAt(first.secret, currentStep() + 1) } }));
    expect(next.status).toBe(200);
    const l2 = await call(login, req('POST', '/api/auth/login', { body: { email: 'op3@test.example', password: PW }, ip: '10.9.7.3' }));
    const c2 = cookieOf(l2.setCookie);
    const rec = await call(verify, req('POST', '/api/auth/mfa/verify', { cookie: c2, body: { code: first.recovery[0] } }));
    expect(rec.status).toBe(200);
    const l3 = await call(login, req('POST', '/api/auth/login', { body: { email: 'op3@test.example', password: PW }, ip: '10.9.7.4' }));
    const again = await call(verify, req('POST', '/api/auth/mfa/verify', { cookie: cookieOf(l3.setCookie), body: { code: first.recovery[0] } }));
    expect(again.status).toBe(400);
  });
  it('locks MFA guessing after 5 wrong codes', async () => {
    await mkUser('operator', 'op4@test.example');
    await signIn('op4@test.example', '10.9.8.1');
    const login = (await R('auth/login')).POST;
    const verify = (await R('auth/mfa/verify')).POST;
    const c = cookieOf((await call(login, req('POST', '/api/auth/login', { body: { email: 'op4@test.example', password: PW }, ip: '10.9.8.2' }))).setCookie);
    let last = 0;
    for (let i = 0; i < 7; i++) last = (await call(verify, req('POST', '/api/auth/mfa/verify', { cookie: c, body: { code: String(100000 + i) } }))).status;
    expect(last).toBe(429);
  });
  it('encrypts the TOTP seed at rest', async () => {
    const rows = await (await getDb()).q<{ mfa_secret_enc: string }>(`select mfa_secret_enc from users where email = 'op@test.example'`);
    expect(rows[0].mfa_secret_enc.startsWith('v1.')).toBe(true);
  });
  it('TOTP verification follows RFC 6238 and rejects bad input', () => {
    // RFC 6238 test vector (SHA-1, secret "12345678901234567890"), time 59 s, last 6 digits of 94287082
    const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    expect(totpAt(secret, Math.floor(59 / 30))).toBe('287082');
    expect(verifyTotp(secret, '287082', 59_000)).toBe(1);
    expect(verifyTotp(secret, '000000', 59_000)).toBeNull();
    expect(verifyTotp(newTotpSecret(), 'abcdef')).toBeNull();
  });
});

describe('cross-site and input protection', () => {
  it('blocks state-changing requests from another origin or without origin information', async () => {
    const post = (await R('bookings')).POST;
    expect((await call(post, req('POST', '/api/bookings', { cookie: cookies.clientA, body: bookingBody, origin: 'https://evil.example' }))).status).toBe(403);
    expect((await call(post, req('POST', '/api/bookings', { cookie: cookies.clientA, body: bookingBody, origin: null }))).status).toBe(403);
  });
  it('requires JSON, rejects oversized bodies, bad JSON and unknown keys', async () => {
    const post = (await R('bookings')).POST;
    expect((await call(post, req('POST', '/api/bookings', { cookie: cookies.clientA, raw: 'a=b', ct: 'text/plain' }))).status).toBe(415);
    expect((await call(post, req('POST', '/api/bookings', { cookie: cookies.clientA, raw: '{"a":"' + 'x'.repeat(40_000) + '"}' }))).status).toBe(413);
    expect((await call(post, req('POST', '/api/bookings', { cookie: cookies.clientA, raw: '{not json' }))).status).toBe(400);
    expect((await call(post, req('POST', '/api/bookings', { cookie: cookies.clientA, body: { ...bookingBody, status: 'confirmed' } }))).status).toBe(400);
    expect((await call(post, req('POST', '/api/bookings', { cookie: cookies.clientA, body: { ...bookingBody, clientId: ids.clientB } }))).status).toBe(400);
    expect((await call(post, req('POST', '/api/bookings', { cookie: cookies.clientA, body: { ...bookingBody, services: ['armed'] } }))).status).toBe(400);
    expect((await call(post, req('POST', '/api/bookings', { cookie: cookies.clientA, body: { ...bookingBody, guardsRequested: '2' } }))).status).toBe(400);
    // site pin: both coordinates or neither, and within range
    expect((await call(post, req('POST', '/api/bookings', { cookie: cookies.clientA, body: { ...bookingBody, siteLat: -15.4 } }))).status).toBe(400);
    expect((await call(post, req('POST', '/api/bookings', { cookie: cookies.clientA, body: { ...bookingBody, siteLat: 95, siteLng: 28 } }))).status).toBe(400);
    expect((await call(post, req('POST', '/api/bookings', { cookie: cookies.clientA, body: { ...bookingBody, siteLat: '-15.4', siteLng: 28 } }))).status).toBe(400);
  });
  it('treats SQL metacharacters as plain data', async () => {
    const post = (await R('bookings')).POST;
    const r = await call(post, req('POST', '/api/bookings', { cookie: cookies.clientA, body: { ...bookingBody, siteName: "x'); drop table bookings;--" } }));
    expect(r.status).toBe(201);
    expect((await (await getDb()).q('select 1 from bookings limit 1')).length).toBeGreaterThan(0);
    expect(r.body.data.siteName).toBe("x'); drop table bookings;--");
  });
  it('does not leak internals in errors', async () => {
    const r = await call((await R('bookings/[id]/transition')).POST, req('POST', '/api/bookings/not-a-uuid/transition', { cookie: cookies.operator, body: { action: 'confirm' } }), { id: 'not-a-uuid' });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).not.toMatch(/stack|node_modules|select |postgres/i);
  });
  it('rejects the health endpoint leaking versions', async () => {
    const r = await (await R('health')).GET();
    expect(JSON.stringify(await r.json())).toBe('{"status":"ok"}');
  });
});

describe('authorization on the server', () => {
  it('requires a session for every protected endpoint', async () => {
    for (const [p, m] of [['bookings', 'GET'], ['alerts', 'GET'], ['guards', 'GET'], ['ops/overview', 'GET'], ['audit', 'GET'], ['admin/users', 'GET'], ['reports/summary', 'GET']] as const) {
      const h = (await R(p))[m];
      expect((await call(h, req(m, '/api/' + p))).status, p).toBe(401);
    }
  });
  it('clients cannot read other clients bookings (no IDOR) and cannot see all of them', async () => {
    const post = (await R('bookings')).POST;
    const mine = await call(post, req('POST', '/api/bookings', { cookie: cookies.clientA, body: bookingBody }));
    const list = await call((await R('bookings')).GET, req('GET', '/api/bookings', { cookie: cookies.clientB }));
    expect(list.body.data.every((b: any) => b.id !== mine.body.data.id)).toBe(true);
    const t = (await R('bookings/[id]/transition')).POST;
    const cancel = await call(t, req('POST', '/x', { cookie: cookies.clientB, body: { action: 'cancel' } }), { id: mine.body.data.id });
    expect(cancel.status).toBe(404);
    const confirm = await call(t, req('POST', '/x', { cookie: cookies.clientA, body: { action: 'confirm' } }), { id: mine.body.data.id });
    expect(confirm.status).toBe(403);
    const own = await call(t, req('POST', '/x', { cookie: cookies.clientA, body: { action: 'cancel' } }), { id: mine.body.data.id });
    expect(own.status).toBe(200);
  });
  it('clients cannot reach staff endpoints; operators cannot manage users, guards or audit', async () => {
    expect((await call((await R('ops/overview')).GET, req('GET', '/x', { cookie: cookies.clientA }))).status).toBe(403);
    expect((await call((await R('guards')).GET, req('GET', '/x', { cookie: cookies.clientA }))).status).toBe(403);
    expect((await call((await R('admin/users')).GET, req('GET', '/x', { cookie: cookies.operator }))).status).toBe(403);
    expect((await call((await R('audit')).GET, req('GET', '/x', { cookie: cookies.supervisor }))).status).toBe(403);
    expect((await call((await R('guards')).POST, req('POST', '/x', { cookie: cookies.operator, body: { fullName: 'Nope Nope', phone: '+260970009999', role: 'patrol' } }))).status).toBe(403);
    expect((await call((await R('alerts/[id]/transition')).POST, req('POST', '/x', { cookie: cookies.clientA, body: { action: 'acknowledge' } }), { id: '00000000-0000-4000-8000-000000000000' })).status).toBe(403);
  });
  it('only supervisors and admins can export; every export is audited', async () => {
    expect((await call((await R('reports/bookings')).GET, req('GET', '/x', { cookie: cookies.operator }))).status).toBe(403);
    const res = await (await R('reports/bookings')).GET(req('GET', '/api/reports/bookings', { cookie: cookies.supervisor }));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/text\/csv/);
    const n = (await (await getDb()).q<{ n: number }>(`select count(*) n from audit_log where action = 'report.exported'`))[0].n;
    expect(n).toBeGreaterThan(0);
  });
  it('spreadsheet formulas in exported text are neutralised', () => {
    expect(csvCell('=HYPERLINK("http://evil")')).toBe(`"'=HYPERLINK(""http://evil"")"`);
    expect(csvCell('+1+1')).toBe("'+1+1");
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(csvCell('plain')).toBe('plain');
  });
  it('an admin cannot disable their own account; disabling a user ends their sessions', async () => {
    const patch = (await R('admin/users/[id]')).PATCH;
    expect((await call(patch, req('PATCH', '/x', { cookie: cookies.admin, body: { status: 'disabled' } }), { id: ids.admin })).status).toBe(400);
    const victim = await mkUser('client', 'victim@test.example');
    const c = (await signIn('victim@test.example', '10.9.9.1')).cookie;
    expect((await call((await R('bookings')).GET, req('GET', '/x', { cookie: c }))).status).toBe(200);
    expect((await call(patch, req('PATCH', '/x', { cookie: cookies.admin, body: { status: 'disabled' } }), { id: victim })).status).toBe(200);
    expect((await call((await R('bookings')).GET, req('GET', '/x', { cookie: c }))).status).toBe(401);
  });
  it('rejects mass assignment of privileged fields when staff are created', async () => {
    const post = (await R('admin/users')).POST;
    const r = await call(post, req('POST', '/x', { cookie: cookies.admin, body: { fullName: 'Sneaky Staff', email: 's@test.example', role: 'operator', mfaEnabledAt: '2020-01-01', status: 'active' } }));
    expect(r.status).toBe(400);
    const ok = await call(post, req('POST', '/x', { cookie: cookies.admin, body: { fullName: 'Honest Staff', email: 'h@test.example', role: 'operator' } }));
    expect(ok.status).toBe(201);
    expect(ok.body.data.temporaryPassword.length).toBeGreaterThanOrEqual(20);
    const row = (await (await getDb()).q<{ must_change_password: boolean }>(`select must_change_password from users where email = 'h@test.example'`))[0];
    expect(row.must_change_password).toBe(true);
  });
  it('a user who must change their password cannot use the app until they do', async () => {
    const login = (await R('auth/login')).POST;
    const db = await getDb();
    await mkUser('client', 'mc@test.example');
    await db.q(`update users set must_change_password = true where email = 'mc@test.example'`);
    const l = await call(login, req('POST', '/x', { body: { email: 'mc@test.example', password: PW }, ip: '10.9.10.1' }));
    expect(l.body.data.next).toBe('change_password');
    const c = cookieOf(l.setCookie);
    expect((await call((await R('bookings')).GET, req('GET', '/x', { cookie: c }))).status).toBe(403);
    const ch = await call((await R('auth/change-password')).POST, req('POST', '/x', { cookie: c, body: { currentPassword: PW, newPassword: 'Another-Strong-Pass-77' } }));
    expect(ch.status).toBe(200);
    expect((await call((await R('bookings')).GET, req('GET', '/x', { cookie: c }))).status).toBe(200);
  });
});

describe('sessions', () => {
  it('expire after the idle limit and after logout', async () => {
    const db = await getDb();
    await mkUser('client', 'idle@test.example');
    const c = (await signIn('idle@test.example', '10.9.11.1')).cookie;
    expect((await call((await R('bookings')).GET, req('GET', '/x', { cookie: c }))).status).toBe(200);
    await db.q(`update sessions set last_seen_at = now(6) - interval 25 hour where user_id = (select id from users where email = 'idle@test.example')`);
    expect((await call((await R('bookings')).GET, req('GET', '/x', { cookie: c }))).status).toBe(401);
    const c2 = (await signIn('idle@test.example', '10.9.11.2')).cookie;
    expect((await call((await R('auth/logout')).POST, req('POST', '/x', { cookie: c2 }))).status).toBe(200);
    expect((await call((await R('bookings')).GET, req('GET', '/x', { cookie: c2 }))).status).toBe(401);
  });
  it('rejects forged or malformed cookies', async () => {
    for (const bad of ['gf_session=', 'gf_session=abc', 'gf_session=' + 'A'.repeat(43), 'gf_session=' + 'x'.repeat(500)])
      expect((await call((await R('bookings')).GET, req('GET', '/x', { cookie: bad }))).status).toBe(401);
  });
  it('a password change signs out other sessions', async () => {
    await mkUser('client', 'pc@test.example');
    const a = (await signIn('pc@test.example', '10.9.12.1')).cookie;
    const b = (await signIn('pc@test.example', '10.9.12.2')).cookie;
    const ch = await call((await R('auth/change-password')).POST, req('POST', '/x', { cookie: a, body: { currentPassword: PW, newPassword: 'Brand-New-Strong-Pass-1' } }));
    expect(ch.status).toBe(200);
    expect((await call((await R('bookings')).GET, req('GET', '/x', { cookie: b }))).status).toBe(401);
    expect((await call((await R('bookings')).GET, req('GET', '/x', { cookie: a }))).status).toBe(200);
  });
});

describe('bookings workflow', () => {
  it('follows Requested, Confirmed, Assigned, In progress, Done and refuses skipped steps', async () => {
    const mk = await call((await R('bookings')).POST, req('POST', '/x', { cookie: cookies.clientA, body: { ...bookingBody, guardsRequested: 1 } }));
    const id = mk.body.data.id;
    const t = (await R('bookings/[id]/transition')).POST;
    const go = (cookie: string, body: object) => call(t, req('POST', '/x', { cookie, body }), { id });
    expect((await go(cookies.operator, { action: 'start' })).status).toBe(409);
    expect((await go(cookies.operator, { action: 'assign', guardId })).status).toBe(409);
    expect((await go(cookies.operator, { action: 'confirm' })).body.data.status).toBe('confirmed');
    expect((await go(cookies.operator, { action: 'assign' })).status).toBe(400);
    expect((await go(cookies.operator, { action: 'assign', guardId: '00000000-0000-4000-8000-000000000000' })).status).toBe(400);
    const a = await go(cookies.operator, { action: 'assign', guardId });
    expect(a.body.data.status).toBe('assigned'); expect(a.body.data.guard.id).toBe(guardId);
    expect((await go(cookies.operator, { action: 'cancel' })).status).toBe(403); // only supervisors and admins cancel
    expect((await go(cookies.operator, { action: 'start' })).body.data.status).toBe('in_progress');
    expect((await go(cookies.operator, { action: 'complete' })).body.data.status).toBe('done');
    expect((await go(cookies.supervisor, { action: 'cancel' })).status).toBe(409);
  });
  it('rejects bad dates and is capped per client per hour', async () => {
    const post = (await R('bookings')).POST;
    expect((await call(post, req('POST', '/x', { cookie: cookies.clientB, body: { ...bookingBody, endDate: '2026-01-01' } }))).status).toBe(400);
    let last = 0;
    for (let i = 0; i < 12; i++) last = (await call(post, req('POST', '/x', { cookie: cookies.clientB, body: bookingBody }))).status;
    expect(last).toBe(429);
  });
});

describe('emergency alerts', () => {
  it('a client alert reaches the control room, staff handle it, and times are recorded', async () => {
    const db = await getDb();
    await db.q(`update alerts set status = 'resolved', resolved_at = now(6) where status in ('triggered','acknowledged','dispatched')`);
    const create = (await R('alerts')).POST;
    const a = await call(create, req('POST', '/x', { cookie: cookies.clientA, body: { type: 'panic', lat: -15.4, lng: 28.3 } }));
    expect(a.status).toBe(201);
    const dup = await call(create, req('POST', '/x', { cookie: cookies.clientA, body: { type: 'panic' } }));
    expect(dup.status).toBe(200); expect(dup.body.data.id).toBe(a.body.data.id); // no flood of duplicates
    const ops = await call((await R('ops/overview')).GET, req('GET', '/x', { cookie: cookies.operator }));
    expect(ops.body.data.alerts.some((x: any) => x.id === a.body.data.id && x.client.phone)).toBe(true);
    expect(ops.body.data.kpis.openAlerts).toBeGreaterThan(0);
    const t = (await R('alerts/[id]/transition')).POST;
    const id = a.body.data.id;
    const go = (body: object) => call(t, req('POST', '/x', { cookie: cookies.operator, body }), { id });
    expect((await go({ action: 'resolve' })).status).toBe(409);
    expect((await go({ action: 'acknowledge' })).body.data.status).toBe('acknowledged');
    expect((await go({ action: 'acknowledge' })).status).toBe(409);
    expect((await go({ action: 'dispatch' })).status).toBe(400);
    expect((await go({ action: 'dispatch', guardId })).body.data.status).toBe('dispatched');
    const done = await go({ action: 'resolve', note: 'Guard arrived, all clear' });
    expect(done.body.data.status).toBe('resolved'); expect(done.body.data.ackSeconds).not.toBeNull();
    const mine = await call((await R('alerts')).GET, req('GET', '/x', { cookie: cookies.clientA }));
    expect(mine.body.data[0].client).toBeUndefined(); // clients never receive other people's contact details
  });
  it('a client cannot read or act on another clients alerts', async () => {
    const db = await getDb();
    await db.q(`update alerts set status = 'resolved', resolved_at = now(6) where status in ('triggered','acknowledged','dispatched')`);
    const a = await call((await R('alerts')).POST, req('POST', '/x', { cookie: cookies.clientA, body: { type: 'fire' } }));
    const list = await call((await R('alerts')).GET, req('GET', '/x', { cookie: cookies.clientB }));
    expect(list.body.data.some((x: any) => x.id === a.body.data.id)).toBe(false);
  });
  it('escalates an unacknowledged alert after 60 seconds by SMS to on-call supervisors, once', async () => {
    const db = await getDb();
    await db.q(`update alerts set status = 'resolved', resolved_at = now(6) where status in ('triggered','acknowledged','dispatched')`);
    const a = await call((await R('alerts')).POST, req('POST', '/x', { cookie: cookies.clientB, body: { type: 'intruder' } }));
    const { escalateOverdueAlerts } = await import('@/server/services/alerts');
    expect(await escalateOverdueAlerts()).toBe(0); // not yet
    await db.q(`update alerts set triggered_at = now(6) - interval 61 second where id = $1`, [a.body.data.id]);
    expect(await escalateOverdueAlerts()).toBe(1);
    expect(await escalateOverdueAlerts()).toBe(0); // only once
    const sms = await db.q<{ to_phone: string; status: string }>(`select to_phone, status from sms_outbox where related_id = $1`, [a.body.data.id]);
    expect(sms.map((s) => s.to_phone)).toEqual(['+260970002000']);
    expect(sms[0].status).toBe('sent');
  });
  it('the internal escalation endpoint needs the secret', async () => {
    const h = (await R('internal/escalate')).POST;
    const r = await h(req('POST', '/api/internal/escalate', { origin: null }));
    expect(r.status).toBe(401);
    const r2 = await h(new (await import('next/server')).NextRequest('http://localhost:3000/api/internal/escalate', { method: 'POST', headers: { authorization: 'Bearer ' + 'a'.repeat(40) } }));
    expect(r2.status).toBe(401);
  });
});

describe('audit log', () => {
  it('records sign-ins, changes and failures without secrets', async () => {
    const rows = await (await getDb()).q<{ action: string; meta: unknown }>('select action, meta from audit_log');
    const actions = new Set(rows.map((r) => r.action));
    for (const a of ['auth.login', 'auth.login_failed', 'auth.rate_limited', 'booking.created', 'alert.triggered', 'alert.escalated']) expect(actions.has(a), a).toBe(true);
    expect(JSON.stringify(rows)).not.toContain(PW);
  });
  it('cannot be edited, deleted or truncated, even with direct database access', async () => {
    const db = await getDb();
    await expect(db.q(`update audit_log set action = 'x'`)).rejects.toThrow(/append-only/);
    await expect(db.q(`delete from audit_log`)).rejects.toThrow(/append-only/);
    await expect(db.q(`truncate audit_log`)).rejects.toThrow(/foreign key/); // refused because a table refers to it
  });
  it('admins can read it', async () => {
    const r = await call((await R('audit')).GET, req('GET', '/x', { cookie: cookies.admin }));
    expect(r.status).toBe(200); expect(r.body.data.length).toBeGreaterThan(5);
  });
});
