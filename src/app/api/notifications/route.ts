import { route } from '@/server/http';
import { feed } from '@/server/services/notifications';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed', cap: 'notify:read' }, async ({ session }) => feed(session));
