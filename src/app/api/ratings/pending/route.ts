import { route } from '@/server/http';
import { pendingRatings } from '@/server/services/ratings';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed', cap: 'rating:create' }, async ({ session }) => pendingRatings(session));
