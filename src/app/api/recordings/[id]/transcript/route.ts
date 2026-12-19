import { route, readJson } from '@/server/http';
import { setTranscript } from '@/server/services/recordings';
import { transcriptBody, uuid } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const POST = route<{ id: string }>({ mode: 'authed', cap: 'recording:read' }, async ({ req, params, session, ip }) =>
  setTranscript(session, uuid.parse(params.id), (await readJson(req, transcriptBody)).transcript, ip));
