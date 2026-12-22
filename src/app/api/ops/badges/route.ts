import { route } from '@/server/http';
import { badges } from '@/server/services/notifications';

export const dynamic = 'force-dynamic';
// Small counts for the menu badges; no personal data.
export const GET = route({ mode: 'authed', cap: 'ops:read' }, async ({ session }) => badges(session));
