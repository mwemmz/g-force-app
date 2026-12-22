import { route, readJson, json } from '@/server/http';
import { addClientNote } from '@/server/services/clients';
import { clientNoteBody, uuid } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const POST = route<{ id: string }>({ mode: 'authed', cap: 'client:read' }, async ({ req, params, session, ip, requestId }) =>
  json(await addClientNote(session, uuid.parse(params.id), (await readJson(req, clientNoteBody)).body, ip), { status: 201, requestId }));
