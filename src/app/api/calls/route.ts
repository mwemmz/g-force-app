import { route, readJson } from '@/server/http';
import { currentCalls, startCall } from '@/server/services/calls';
import { callStartBody } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed', cap: 'call:use' }, async ({ session }) => currentCalls(session));
export const POST = route({ mode: 'authed', cap: 'call:use' }, async ({ req, session, ip }) => startCall(session, await readJson(req, callStartBody), ip));
