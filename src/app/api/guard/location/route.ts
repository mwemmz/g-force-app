import { route, readJson } from '@/server/http';
import { myJob, saveLocation } from '@/server/services/tracking';
import { guardLocationBody } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed', cap: 'location:share' }, async ({ session }) => myJob(session));
export const POST = route({ mode: 'authed', cap: 'location:share' }, async ({ req, session }) => saveLocation(session, await readJson(req, guardLocationBody)));
