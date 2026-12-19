import { route } from '@/server/http';
import { iceConfig } from '@/server/services/calls';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed', cap: 'call:use' }, async ({ session }) => iceConfig(session));
