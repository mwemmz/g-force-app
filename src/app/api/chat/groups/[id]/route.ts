import { route, readJson, parseQuery } from '@/server/http';
import { getGroup, updateGroup } from '@/server/services/chat';
import { chatGroupUpdateBody, chatReadQuery, uuid } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const GET = route<{ id: string }>({ mode: 'authed', cap: 'chat:read' }, async ({ req, params, session }) =>
  getGroup(session, uuid.parse(params.id), parseQuery(req, chatReadQuery).after));
export const PATCH = route<{ id: string }>({ mode: 'authed', cap: 'chat:manage' }, async ({ req, params, session, ip }) =>
  updateGroup(session, uuid.parse(params.id), await readJson(req, chatGroupUpdateBody), ip));
