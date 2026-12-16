import { route, readJson, json } from '@/server/http';
import { createGuard, listGuards } from '@/server/services/guards';
import { guardCreateBody } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed', cap: 'guard:read' }, async () => listGuards());
export const POST = route({ mode: 'authed', cap: 'guard:write' }, async ({ req, session, ip, requestId }) =>
  json(await createGuard(session, await readJson(req, guardCreateBody), ip), { status: 201, requestId }));
