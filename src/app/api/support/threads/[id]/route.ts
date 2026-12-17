import { route, readJson } from '@/server/http';
import { staffReply, staffThread } from '@/server/services/support';
import { supportReplyBody, uuid } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const GET = route<{ id: string }>({ mode: 'authed', cap: 'support:handle' }, async ({ params }) => staffThread(uuid.parse(params.id)));
export const POST = route<{ id: string }>({ mode: 'authed', cap: 'support:handle' }, async ({ req, params, session, ip }) => {
  const b = await readJson(req, supportReplyBody);
  return staffReply(session, uuid.parse(params.id), b.body, !!b.close, ip);
});
