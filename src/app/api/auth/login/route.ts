import { route, readJson } from '@/server/http';
import { login } from '@/server/auth';
import { withSession } from '@/server/authResponse';
import { loginBody } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const POST = route({ mode: 'public' }, async ({ req, ip }) => {
  const b = await readJson(req, loginBody);
  const r = await login(b.email, b.password, ip, req.headers.get('user-agent'));
  return withSession({ role: r.role, next: r.next, fullName: r.fullName }, r.token, r.expires);
});
