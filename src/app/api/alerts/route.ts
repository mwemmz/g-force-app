import { route, readJson, parseQuery, json } from '@/server/http';
import { createAlert, listAlerts } from '@/server/services/alerts';
import { alertCreateBody, listQuery } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed' }, async ({ req, session }) => listAlerts(session, parseQuery(req, listQuery)));
export const POST = route({ mode: 'authed', cap: 'alert:create' }, async ({ req, session, ip, requestId }) => {
  const r = await createAlert(session, await readJson(req, alertCreateBody), ip);
  return json(r, { status: r.duplicate ? 200 : 201, requestId });
});
