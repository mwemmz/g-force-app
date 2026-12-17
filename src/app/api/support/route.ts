import { route, readJson } from '@/server/http';
import { clientSend, clientThread } from '@/server/services/support';
import { supportSendBody } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed', cap: 'support:use' }, async ({ session }) => clientThread(session));
export const POST = route({ mode: 'authed', cap: 'support:use' }, async ({ req, session, ip }) => clientSend(session, (await readJson(req, supportSendBody)).body, ip));
