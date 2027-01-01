import { route, readJson } from '@/server/http';
import { guardRoute } from '@/server/services/tracking';
import { guardRouteBody } from '@/server/validators';

export const dynamic = 'force-dynamic';
// A POST so that the stops a guard picks are not written into web addresses and server logs.
export const POST = route({ mode: 'authed', cap: 'location:share' }, async ({ req, session }) => guardRoute(session, await readJson(req, guardRouteBody)));
