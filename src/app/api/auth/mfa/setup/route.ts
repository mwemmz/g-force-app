import { route, HttpError } from '@/server/http';
import { mfaBeginSetup } from '@/server/auth';

export const dynamic = 'force-dynamic';
export const POST = route({ mode: 'pending' }, async ({ session }) => {
  if (session.mustChangePassword) throw new HttpError(403, 'step_up_required', 'Change your password first.');
  return mfaBeginSetup(session);
});
