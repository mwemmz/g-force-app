import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { env } from '@/server/env';
import { escalateOverdueAlerts } from '@/server/services/alerts';
import { purgeOldRecordings } from '@/server/services/recordings';

export const dynamic = 'force-dynamic';
// Called by a scheduler (for example every minute). Protected by a bearer secret, never by a browser session.
export async function POST(req: NextRequest) {
  const given = Buffer.from((req.headers.get('authorization') ?? '').replace(/^Bearer /, ''));
  const want = Buffer.from(env.cronSecret ?? '');
  const ok = want.length >= 32 && given.length === want.length && timingSafeEqual(given, want);
  if (!ok) return NextResponse.json({ error: { code: 'unauthenticated', message: 'Not allowed.' } }, { status: 401 });
  const escalated = await escalateOverdueAlerts();
  await purgeOldRecordings().catch(() => 0);
  return NextResponse.json({ data: { escalated } }, { headers: { 'Cache-Control': 'no-store' } });
}
