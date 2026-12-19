import { NextRequest } from 'next/server';
import { route, json, HttpError } from '@/server/http';
import { createRecording, listRecordings, MAX_AUDIO_BYTES } from '@/server/services/recordings';
import { recordingListQuery, recordingMeta } from '@/server/validators';

export const dynamic = 'force-dynamic';

export const GET = route({ mode: 'authed', cap: 'recording:read' }, async ({ req, session }) => {
  const q = recordingListQuery.parse(Object.fromEntries(req.nextUrl.searchParams));
  return listRecordings(session, q);
});

// multipart/form-data: `audio` (the file) and `meta` (JSON).
export const POST = route({ mode: 'authed', cap: 'recording:create' }, async ({ req, session, ip, requestId }) => {
  const len = Number(req.headers.get('content-length') ?? '0');
  if (len > MAX_AUDIO_BYTES + 64 * 1024) throw new HttpError(413, 'too_large', 'That recording is too large.');
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('multipart/form-data')) throw new HttpError(415, 'unsupported_media_type', 'Send a recording.');
  const form = await (req as NextRequest).formData();
  const file = form.get('audio'), metaRaw = form.get('meta');
  if (!(file instanceof File) || typeof metaRaw !== 'string' || metaRaw.length > 30000) throw new HttpError(400, 'validation', 'Some details are not valid.');
  let meta: unknown;
  try { meta = JSON.parse(metaRaw); } catch { throw new HttpError(400, 'bad_json', 'Invalid details.'); }
  const buf = Buffer.from(await file.arrayBuffer());
  return json(await createRecording(session, recordingMeta.parse(meta), buf, ip), { status: 201, requestId });
});
