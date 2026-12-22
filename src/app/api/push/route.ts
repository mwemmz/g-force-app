import { route, readJson } from '@/server/http';
import { publicKey, subscribe, unsubscribe } from '@/server/push';
import { pushSubscribeBody, pushUnsubscribeBody } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed', cap: 'push:subscribe' }, async () => publicKey());
export const POST = route({ mode: 'authed', cap: 'push:subscribe' }, async ({ req, session }) => subscribe(session, await readJson(req, pushSubscribeBody)));
export const DELETE = route({ mode: 'authed', cap: 'push:subscribe' }, async ({ req, session }) => unsubscribe(session, (await readJson(req, pushUnsubscribeBody)).endpoint));
