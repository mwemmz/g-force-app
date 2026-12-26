import { route } from '@/server/http';
import { deleteGuardDocuments } from '@/server/services/onboarding';
import { uuid } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const DELETE = route<{ id: string }>({ mode: 'authed', cap: 'user:manage' }, async ({ params, session, ip }) => deleteGuardDocuments(session, uuid.parse(params.id), ip));
