import { route, readJson } from '@/server/http';
import { registerClient } from '@/server/auth';
import { withSession } from '@/server/authResponse';
import { registerBody } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const POST = route({ mode: 'public' }, async ({ req, ip }) => {
  const { consent: _consent, ...b } = await readJson(req, registerBody);
  const r = await registerClient(b, ip, req.headers.get('user-agent'));
  return withSession({ role: 'client', next: 'done' }, r.token, r.expires, 201);
});
