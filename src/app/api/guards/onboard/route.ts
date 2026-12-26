import { NextRequest } from 'next/server';
import { route, json, HttpError } from '@/server/http';
import { onboardGuard, MAX_DOC_BYTES } from '@/server/services/onboarding';
import { guardOnboardBody } from '@/server/validators';

export const dynamic = 'force-dynamic';

// multipart/form-data: `data` (JSON), `portrait` and `id` (files).
export const POST = route({ mode: 'authed', cap: 'guard:write' }, async ({ req, session, ip, requestId }) => {
  if (Number(req.headers.get('content-length') ?? '0') > MAX_DOC_BYTES * 2 + 64 * 1024) throw new HttpError(413, 'too_large', 'Those files are too large.');
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('multipart/form-data')) throw new HttpError(415, 'unsupported_media_type', 'Send the form with its files.');
  const form = await (req as NextRequest).formData();
  const raw = form.get('data'), portrait = form.get('portrait'), id = form.get('id');
  if (!(portrait instanceof File) || !(id instanceof File)) throw new HttpError(400, 'validation', 'Add the portrait photo and the ID document.');
  if (typeof raw !== 'string' || raw.length > 4000) throw new HttpError(400, 'validation', 'Some details are not valid.');
  let data: unknown;
  try { data = JSON.parse(raw); } catch { throw new HttpError(400, 'bad_json', 'Invalid details.'); }
  const files = { portrait: Buffer.from(await portrait.arrayBuffer()), id: Buffer.from(await id.arrayBuffer()) };
  return json(await onboardGuard(session, guardOnboardBody.parse(data), files, ip), { status: 201, requestId });
});
