import { route } from '@/server/http';
import { markSeen } from '@/server/services/notifications';

export const dynamic = 'force-dynamic';
export const POST = route({ mode: 'authed', cap: 'notify:read' }, async ({ session }) => markSeen(session));
