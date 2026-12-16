import { route, readJson, json } from '@/server/http';
import { createStaff, listUsers } from '@/server/services/users';
import { staffCreateBody } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed', cap: 'user:manage' }, async ({ req }) => listUsers(req.nextUrl.searchParams.get('role') === 'client' ? 'client' : 'staff'));
export const POST = route({ mode: 'authed', cap: 'user:manage' }, async ({ req, session, ip, requestId }) =>
  json(await createStaff(session, await readJson(req, staffCreateBody), ip), { status: 201, requestId }));
