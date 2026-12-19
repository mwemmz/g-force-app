import { route } from '@/server/http';
import { deleteRecording } from '@/server/services/recordings';
import { uuid } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const DELETE = route<{ id: string }>({ mode: 'authed', cap: 'recording:delete' }, async ({ params, session, ip }) => deleteRecording(session, uuid.parse(params.id), ip));
