import { route, readJson } from '@/server/http';
import { transitionAlert } from '@/server/services/alerts';
import { alertTransitionBody, uuid } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const POST = route<{ id: string }>({ mode: 'authed', cap: 'alert:handle' }, async ({ req, params, session, ip }) =>
  transitionAlert(session, uuid.parse(params.id), await readJson(req, alertTransitionBody), ip));
