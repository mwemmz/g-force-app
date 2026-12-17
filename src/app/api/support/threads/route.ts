import { route, parseQuery } from '@/server/http';
import { listThreads } from '@/server/services/support';
import { supportListQuery } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed', cap: 'support:handle' }, async ({ req }) => listThreads(parseQuery(req, supportListQuery).status));
