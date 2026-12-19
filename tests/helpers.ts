import { NextRequest } from 'next/server';
import { getDb } from '@/server/db';
import { hashPassword } from '@/server/auth';
import { currentStep, totpAt } from '@/server/crypto';

export const ORIGIN = 'http://localhost:3000';
export const PW = 'Correct-Horse-Battery-9';

export function req(method: string, path: string, o: { body?: unknown; cookie?: string; origin?: string | null; ip?: string; raw?: string; ct?: string } = {}) {
  const headers: Record<string, string> = { 'x-forwarded-for': o.ip ?? '10.0.0.1' };
  if (o.origin !== null) headers.origin = o.origin ?? ORIGIN;
  if (o.cookie) headers.cookie = o.cookie;
  const hasBody = o.body !== undefined || o.raw !== undefined;
  if (hasBody) headers['content-type'] = o.ct ?? 'application/json';
  return new NextRequest('http://localhost:3000' + path, { method, headers, body: hasBody ? (o.raw ?? JSON.stringify(o.body)) : undefined });
}
export const ctx = <P>(params: P) => ({ params: Promise.resolve(params) });

export async function call(handler: (r: NextRequest, c?: any) => Promise<Response>, r: NextRequest, params: Record<string, string> = {}) {
  const res = await handler(r, ctx(params));
  const j = await res.json().catch(() => null);
  return { status: res.status, body: j, headers: res.headers, setCookie: res.headers.get('set-cookie') };
}

export const cookieOf = (setCookie: string | null) => (setCookie ?? '').split(';')[0];

export async function mkUser(role: 'client' | 'operator' | 'supervisor' | 'admin' | 'guard', email: string, extra: { clientType?: string; phone?: string; onCall?: boolean; guardId?: string } = {}) {
  const db = await getDb();
  const r = await db.q<{ id: string }>(
    `insert into users (email, full_name, phone, role, client_type, password_hash, on_call, guard_id) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
    [email, 'Test ' + role, extra.phone ?? '+260970001000', role, role === 'client' ? extra.clientType ?? 'individual' : null, await hashPassword(PW), !!extra.onCall, extra.guardId ?? null],
  );
  return r[0].id;
}

/** Signs in through the real handlers and returns a session cookie. Staff are taken through MFA setup. */
export async function signIn(email: string, ip = '10.0.1.1') {
  const login = (await import('@/app/api/auth/login/route')).POST;
  const r = await call(login, req('POST', '/api/auth/login', { body: { email, password: PW }, ip }));
  if (r.status !== 200) throw new Error('login failed: ' + JSON.stringify(r.body));
  let cookie = cookieOf(r.setCookie);
  if (r.body.data.next === 'mfa_enroll') {
    const setup = (await import('@/app/api/auth/mfa/setup/route')).POST;
    const enable = (await import('@/app/api/auth/mfa/enable/route')).POST;
    const s = await call(setup, req('POST', '/api/auth/mfa/setup', { cookie }));
    const e = await call(enable, req('POST', '/api/auth/mfa/enable', { cookie, body: { code: totpAt(s.body.data.secret, currentStep()) } }));
    if (e.status !== 200) throw new Error('mfa enable failed ' + JSON.stringify(e.body));
    return { cookie, secret: s.body.data.secret as string, recovery: e.body.data.recoveryCodes as string[] };
  }
  return { cookie, secret: '', recovery: [] as string[] };
}
