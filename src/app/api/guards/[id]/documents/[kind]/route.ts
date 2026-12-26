import { z } from 'zod';
import { route } from '@/server/http';
import { guardDocument } from '@/server/services/onboarding';
import { uuid } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const GET = route<{ id: string; kind: string }>({ mode: 'authed', cap: 'guard:read' }, async ({ params, session, ip }) => {
  const kind = z.enum(['portrait', 'id']).parse(params.kind);
  const { data, mime } = await guardDocument(session, uuid.parse(params.id), kind, ip);
  // A PDF is downloaded rather than opened inside our own origin.
  const disposition = mime === 'application/pdf' ? 'attachment; filename="guard-id.pdf"' : 'inline';
  return new Response(new Uint8Array(data), { status: 200, headers: { 'Content-Type': mime, 'Content-Disposition': disposition, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
});
