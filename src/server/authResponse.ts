import 'server-only';
import { NextResponse } from 'next/server';
import { cookieOptions, SESSION_COOKIE } from './auth';

const H = { 'Cache-Control': 'no-store' };
export function withSession(data: unknown, token: string, expires: Date, status = 200) {
  const res = NextResponse.json({ data }, { status, headers: H });
  res.cookies.set(SESSION_COOKIE, token, cookieOptions(expires));
  return res;
}
export function clearSession(data: unknown) {
  const res = NextResponse.json({ data }, { headers: H });
  res.cookies.set(SESSION_COOKIE, '', { ...cookieOptions(new Date(0)), maxAge: 0 });
  return res;
}
