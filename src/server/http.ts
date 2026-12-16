import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { ZodError, type ZodTypeAny, type z } from 'zod';
import { env } from './env';
import { AuthError, SESSION_COOKIE, sessionFromToken, type Session } from './auth';
import { can, type Capability } from './authz';

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}
export const forbidden = () => new HttpError(403, 'forbidden', 'You do not have access to this.');
export const notFound = () => new HttpError(404, 'not_found', 'Not found.');
export const conflict = (m: string) => new HttpError(409, 'conflict', m);
export const tooMany = (m = 'Too many requests. Please slow down.') => new HttpError(429, 'rate_limited', m);

export function clientIp(req: NextRequest): string {
  // Behind a proxy (Render, Vercel, Cloudflare) the last X-Forwarded-For entry is the one the proxy appended.
  const xff = req.headers.get('x-forwarded-for');
  if (xff) return xff.split(',').pop()!.trim().slice(0, 64) || 'unknown';
  return 'unknown';
}

/** Cross-site request protection for cookie-authenticated requests that change state. */
function assertSameOrigin(req: NextRequest) {
  const origin = req.headers.get('origin');
  if (origin) {
    if (!env.allowedOrigins.includes(origin)) throw new HttpError(403, 'bad_origin', 'Request blocked.');
    return;
  }
  const site = req.headers.get('sec-fetch-site');
  if (site !== 'same-origin') throw new HttpError(403, 'bad_origin', 'Request blocked.');
}

const MAX_BODY = 32 * 1024;
export async function readJson<S extends ZodTypeAny>(req: NextRequest, schema: S): Promise<z.infer<S>> {
  const ct = req.headers.get('content-type') ?? '';
  if (!ct.toLowerCase().startsWith('application/json')) throw new HttpError(415, 'unsupported_media_type', 'Send JSON.');
  const len = Number(req.headers.get('content-length') ?? '0');
  if (len > MAX_BODY) throw new HttpError(413, 'too_large', 'Request too large.');
  const text = await req.text();
  if (text.length > MAX_BODY) throw new HttpError(413, 'too_large', 'Request too large.');
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new HttpError(400, 'bad_json', 'Invalid JSON.'); }
  return schema.parse(raw);
}

export function parseQuery<S extends ZodTypeAny>(req: NextRequest, schema: S): z.infer<S> {
  const obj: Record<string, string> = {};
  req.nextUrl.searchParams.forEach((v, k) => { obj[k] = v; });
  return schema.parse(obj);
}

export interface Ctx<P> {
  req: NextRequest;
  params: P;
  ip: string;
  requestId: string;
  /** Set for every mode except 'public'. */
  session: Session;
}

type Mode = 'public' | 'pending' | 'authed';
interface Opts { mode: Mode; cap?: Capability; csrf?: boolean }

const baseHeaders = (requestId: string) => ({ 'Cache-Control': 'no-store', 'X-Request-Id': requestId });

export function json(data: unknown, init: { status?: number; requestId?: string } = {}) {
  return NextResponse.json({ data }, { status: init.status ?? 200, headers: baseHeaders(init.requestId ?? randomUUID()) });
}

/**
 * Wraps a route handler with: same-origin check, session + role check, request id, and safe error output.
 * Anything unexpected becomes a generic 500 (the request fails closed); details only go to the server log.
 * 'public': no session needed.  'pending': a session that may still need MFA or a password change.
 * 'authed': a fully signed-in session that also holds `cap`.
 */
export function route<P = Record<string, never>>(opts: Opts, fn: (c: Ctx<P>) => Promise<unknown>) {
  return async (req: NextRequest, rc: { params: Promise<P> }): Promise<Response> => {
    const requestId = randomUUID();
    try {
      const method = req.method.toUpperCase();
      if (opts.csrf !== false && !['GET', 'HEAD', 'OPTIONS'].includes(method)) assertSameOrigin(req);
      let session: Session | null = null;
      if (opts.mode !== 'public') {
        session = await sessionFromToken(req.cookies.get(SESSION_COOKIE)?.value);
        if (!session) throw new HttpError(401, 'unauthenticated', 'Please sign in.');
        if (opts.mode === 'authed') {
          if (!session.full) throw new HttpError(403, 'step_up_required', 'Finish signing in first.');
          if (opts.cap && !can(session.role, opts.cap)) throw forbidden();
        }
      }
      const params = (rc?.params ? await rc.params : {}) as P;
      const out = await fn({ req, params, ip: clientIp(req), requestId, session: session as Session });
      if (out instanceof Response) {
        out.headers.set('X-Request-Id', requestId);
        return out;
      }
      return json(out, { requestId });
    } catch (e) {
      return errorResponse(e, requestId);
    }
  };
}

export function errorResponse(e: unknown, requestId: string): Response {
  let status = 500, code = 'internal', message = 'Something went wrong. Please try again.';
  let issues: { path: string; message: string }[] | undefined;
  if (e instanceof HttpError || e instanceof AuthError) {
    status = e.status; code = e.code; message = e.message;
  } else if (e instanceof ZodError) {
    status = 400; code = 'validation'; message = 'Some details are not valid.';
    issues = e.issues.slice(0, 10).map((i) => ({ path: i.path.join('.'), message: i.message }));
  } else {
    console.error(JSON.stringify({ level: 'error', requestId, err: (e as Error)?.message?.slice(0, 300) }));
  }
  return NextResponse.json({ error: { code, message, requestId, ...(issues ? { issues } : {}) } }, { status, headers: baseHeaders(requestId) });
}
