import { route } from '@/server/http';
import { getClient } from '@/server/services/clients';
import { uuid } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const GET = route<{ id: string }>({ mode: 'authed', cap: 'client:read' }, async ({ params }) => getClient(uuid.parse(params.id)));
