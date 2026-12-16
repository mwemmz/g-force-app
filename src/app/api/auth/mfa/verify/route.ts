import { route, readJson } from '@/server/http';
import { mfaVerifyLogin } from '@/server/auth';
import { mfaVerifyBody } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const POST = route({ mode: 'pending' }, async ({ req, session, ip }) => {
  const b = await readJson(req, mfaVerifyBody);
  await mfaVerifyLogin(session, b.code, ip);
  return { ok: true };
});
