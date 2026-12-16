import { route, readJson } from '@/server/http';
import { updateGuard } from '@/server/services/guards';
import { guardUpdateBody, uuid } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const PATCH = route<{ id: string }>({ mode: 'authed', cap: 'guard:write' }, async ({ req, params, session, ip }) =>
  updateGuard(session, uuid.parse(params.id), await readJson(req, guardUpdateBody), ip));
