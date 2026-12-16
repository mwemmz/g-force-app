import { route, readJson } from '@/server/http';
import { mfaEnable } from '@/server/auth';
import { mfaEnableBody } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const POST = route({ mode: 'pending' }, async ({ req, session, ip }) => {
  const b = await readJson(req, mfaEnableBody);
  return mfaEnable(session, b.code, ip);
});
