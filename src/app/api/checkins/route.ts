import { route, readJson, parseQuery, json } from '@/server/http';
import { checkIn, listCheckins } from '@/server/services/checkins';
import { checkinBody, checkinListQuery } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed', cap: 'checkin:read' }, async ({ req }) => listCheckins(parseQuery(req, checkinListQuery)));
export const POST = route({ mode: 'authed', cap: 'checkin:create' }, async ({ req, session, ip, requestId }) =>
  json(await checkIn(session, await readJson(req, checkinBody), ip), { status: 201, requestId }));
