import { route, readJson, parseQuery } from '@/server/http';
import { getSignals, postSignal } from '@/server/services/calls';
import { callSignalBody, callSignalQuery, uuid } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const GET = route<{ id: string }>({ mode: 'authed', cap: 'call:use' }, async ({ req, params, session }) => getSignals(session, uuid.parse(params.id), parseQuery(req, callSignalQuery).after));
export const POST = route<{ id: string }>({ mode: 'authed', cap: 'call:use' }, async ({ req, params, session }) => {
  const b = await readJson(req, callSignalBody);
  return postSignal(session, uuid.parse(params.id), b.kind, b.payload);
});
