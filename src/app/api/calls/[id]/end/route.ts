import { route } from '@/server/http';
import { endCall } from '@/server/services/calls';
import { uuid } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const POST = route<{ id: string }>({ mode: 'authed', cap: 'call:use' }, async ({ params, session, ip }) => endCall(session, uuid.parse(params.id), ip));
