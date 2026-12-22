import { route } from '@/server/http';
import { myCheckins } from '@/server/services/checkins';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed', cap: 'checkin:create' }, async ({ session }) => myCheckins(session));
