import { route, readJson, json } from '@/server/http';
import { sendMessage } from '@/server/services/chat';
import { chatSendBody, uuid } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const POST = route<{ id: string }>({ mode: 'authed', cap: 'chat:read' }, async ({ req, params, session, ip, requestId }) =>
  json(await sendMessage(session, uuid.parse(params.id), await readJson(req, chatSendBody), ip), { status: 201, requestId }));
