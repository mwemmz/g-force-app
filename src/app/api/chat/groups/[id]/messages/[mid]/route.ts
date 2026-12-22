import { route } from '@/server/http';
import { deleteMessage } from '@/server/services/chat';
import { uuid } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const DELETE = route<{ id: string; mid: string }>({ mode: 'authed', cap: 'chat:manage' }, async ({ params, session, ip }) =>
  deleteMessage(session, uuid.parse(params.id), uuid.parse(params.mid), ip));
