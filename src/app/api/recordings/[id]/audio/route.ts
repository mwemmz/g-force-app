import { route } from '@/server/http';
import { getAudio } from '@/server/services/recordings';
import { uuid } from '@/server/validators';

export const dynamic = 'force-dynamic';

// Streams the audio with Range support, which Safari and Chrome both need to play and seek.
export const GET = route<{ id: string }>({ mode: 'authed', cap: 'recording:read' }, async ({ req, params, session, ip }) => {
  const range = req.headers.get('range');
  const m = range?.match(/^bytes=(\d*)-(\d*)$/);
  const { audio, mime } = await getAudio(session, uuid.parse(params.id), ip, !m || m[1] === '' || m[1] === '0');
  const base = { 'Content-Type': mime, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, no-store', 'Content-Disposition': 'inline', 'X-Content-Type-Options': 'nosniff' };
  const size = audio.length;
  if (m && (m[1] || m[2])) {
    let start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { ...base, 'Content-Range': `bytes */${size}` } });
    start = Math.max(0, start);
    return new Response(new Uint8Array(audio.subarray(start, end + 1)), { status: 206, headers: { ...base, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) } });
  }
  return new Response(new Uint8Array(audio), { status: 200, headers: { ...base, 'Content-Length': String(size) } });
});
