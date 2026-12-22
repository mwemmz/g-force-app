import { route, readJson, json } from '@/server/http';
import { createGroup, listGroups } from '@/server/services/chat';
import { chatGroupCreateBody } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed', cap: 'chat:read' }, async ({ session }) => listGroups(session));
export const POST = route({ mode: 'authed', cap: 'chat:manage' }, async ({ req, session, ip, requestId }) =>
  json(await createGroup(session, await readJson(req, chatGroupCreateBody), ip), { status: 201, requestId }));
