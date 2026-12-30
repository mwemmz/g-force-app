import { route } from '@/server/http';
import { guardRoute } from '@/server/services/tracking';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed', cap: 'location:share' }, async ({ session }) => guardRoute(session));
