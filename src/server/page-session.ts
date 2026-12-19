import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { SESSION_COOKIE, sessionFromToken, type Session } from './auth';
import { isStaff, can, type Capability } from './authz';

export const homeFor = (s: Session) => (isStaff(s.role) ? '/admin-dashboard' : s.role === 'guard' ? '/guard-dashboard' : '/client-dashboard');

export async function currentSession(): Promise<Session | null> {
  return sessionFromToken((await cookies()).get(SESSION_COOKIE)?.value);
}

/** For pages: a signed-in, fully verified user, or redirect. Authorisation is checked here on the server, never in the browser. */
export async function requirePage(opts: { staff?: boolean; client?: boolean; guard?: boolean; cap?: Capability } = {}): Promise<Session> {
  const s = await currentSession();
  if (!s) redirect('/');
  if (!s.full) redirect('/mfa');
  if (opts.staff && !isStaff(s.role)) redirect(homeFor(s));
  if (opts.client && s.role !== 'client') redirect(homeFor(s));
  if (opts.guard && s.role !== 'guard') redirect(homeFor(s));
  if (opts.cap && !can(s.role, opts.cap)) redirect(homeFor(s));
  return s;
}

export type PageUser = { fullName: string; email: string; phone: string | null; role: Session['role']; clientType: Session['clientType']; companyName: string | null; onCall: boolean };
export const pageUser = (s: Session): PageUser => ({ fullName: s.fullName, email: s.email, phone: s.phone, role: s.role, clientType: s.clientType, companyName: s.companyName, onCall: s.onCall });
