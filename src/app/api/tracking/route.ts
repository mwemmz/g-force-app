import { route } from '@/server/http';
import { clientTracking } from '@/server/services/tracking';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed', cap: 'alert:read_own' }, async ({ session }) => clientTracking(session));
