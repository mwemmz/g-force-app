import { route } from '@/server/http';
import { logout } from '@/server/auth';
import { clearSession } from '@/server/authResponse';

export const dynamic = 'force-dynamic';
export const POST = route({ mode: 'pending' }, async ({ session, ip }) => {
  await logout(session.sessionId, { id: session.userId, role: session.role }, ip);
  return clearSession({ ok: true });
});
