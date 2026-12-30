import { route } from '@/server/http';
import { fleetMap } from '@/server/services/tracking';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed', cap: 'alert:read_all' }, async () => fleetMap());
