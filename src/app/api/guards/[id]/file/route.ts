import { route } from '@/server/http';
import { guardFile } from '@/server/services/onboarding';
import { uuid } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const GET = route<{ id: string }>({ mode: 'authed', cap: 'guard:read' }, async ({ params, session, ip }) => guardFile(session, uuid.parse(params.id), ip));
