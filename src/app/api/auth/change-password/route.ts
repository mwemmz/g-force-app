import { route, readJson } from '@/server/http';
import { changePassword } from '@/server/auth';
import { changePasswordBody } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const POST = route({ mode: 'pending' }, async ({ req, session, ip }) => {
  const b = await readJson(req, changePasswordBody);
  await changePassword(session, b.currentPassword, b.newPassword, ip);
  return { ok: true };
});
