import { route, parseQuery } from '@/server/http';
import { listClients } from '@/server/services/clients';
import { clientListQuery } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed', cap: 'client:read' }, async ({ req }) => listClients(parseQuery(req, clientListQuery)));
