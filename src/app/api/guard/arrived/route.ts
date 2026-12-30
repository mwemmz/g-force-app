import { route } from '@/server/http';
import { markArrived } from '@/server/services/tracking';

export const dynamic = 'force-dynamic';
export const POST = route({ mode: 'authed', cap: 'location:share' }, async ({ session, ip }) => markArrived(session, ip));
