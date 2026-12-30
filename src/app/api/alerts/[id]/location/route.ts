import { route, readJson } from '@/server/http';
import { addAlertLocation } from '@/server/services/alerts';
import { alertLocationBody, uuid } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const POST = route<{ id: string }>({ mode: 'authed', cap: 'alert:create' }, async ({ req, params, session, ip }) =>
  addAlertLocation(session, uuid.parse(params.id), await readJson(req, alertLocationBody), ip));
