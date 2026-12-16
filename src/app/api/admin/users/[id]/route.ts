import { route, readJson } from '@/server/http';
import { updateUser } from '@/server/services/users';
import { staffUpdateBody, uuid } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const PATCH = route<{ id: string }>({ mode: 'authed', cap: 'user:manage' }, async ({ req, params, session, ip }) =>
  updateUser(session, uuid.parse(params.id), await readJson(req, staffUpdateBody), ip));
