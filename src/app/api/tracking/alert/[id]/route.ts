import { route } from '@/server/http';
import { alertTracking } from '@/server/services/tracking';
import { uuid } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const GET = route<{ id: string }>({ mode: 'authed', cap: 'alert:read_all' }, async ({ params }) => alertTracking(uuid.parse(params.id)));
