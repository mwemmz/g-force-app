import 'server-only';
import { getDb } from '../db';
import { audit } from '../audit';
import type { Session } from '../auth';
import { HttpError, forbidden, notFound } from '../http';
import { isStaff } from '../authz';
import { env } from '../env';
import { formatShiftReport } from '@/lib/report';

type Row = Record<string, any>;
export const MAX_AUDIO_BYTES = 8 * 1024 * 1024;

export type RecordingMeta = { kind: 'voicemail' | 'call' | 'shift_note'; durationSeconds: number; callId?: string; shift?: 'start' | 'end'; transcript?: string };

/** The real type comes from the file's first bytes, never from what the browser claims. */
export function sniffAudio(b: Buffer): 'audio/webm' | 'audio/ogg' | 'audio/mp4' | null {
  if (b.length < 12) return null;
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'audio/webm';
  if (b.toString('latin1', 0, 4) === 'OggS') return 'audio/ogg';
  if (b.toString('latin1', 4, 8) === 'ftyp') return 'audio/mp4';
  return null;
}

const LIST_COLS = `r.id, r.kind, r.shift, r.site, r.duration_s, r.mime, r.size_bytes, r.transcript, r.report, r.transcript_status, r.created_at, r.call_id, u.full_name as owner_name, u.company_name, g.full_name as guard_name, cu.full_name as call_client_name, cu.company_name as call_client_company`;
const LIST_FROM = `from recordings r join users u on u.id = r.owner_id left join guards g on g.id = r.guard_id left join calls cl on cl.id = r.call_id left join users cu on cu.id = cl.client_id`;
const shape = (r: Row) => ({
  id: r.id as string, kind: r.kind as string, shift: r.shift as string | null, site: r.site as string | null, durationSeconds: r.duration_s as number,
  transcript: r.transcript as string | null, report: r.report as string | null, transcriptStatus: r.transcript_status as string, createdAt: r.created_at,
  from: (r.guard_name ?? (r.kind === 'call' ? (r.call_client_company ?? r.call_client_name) : null) ?? r.company_name ?? r.owner_name) as string, callId: r.call_id as string | null,
});

/** Who may see which kinds. Operators handle calls and voicemail; shift notes are for supervisors, admins and the guard who made them. */
function visibleKinds(s: Session): string[] {
  if (s.role === 'guard') return ['shift_note'];
  if (s.role === 'operator') return ['voicemail', 'call'];
  if (s.role === 'supervisor' || s.role === 'admin') return ['voicemail', 'call', 'shift_note'];
  return [];
}

export async function createRecording(s: Session, m: RecordingMeta, audio: Buffer, ip: string) {
  const mime = sniffAudio(audio);
  if (!mime) throw new HttpError(400, 'validation', 'That is not a supported audio recording.');
  if (audio.length > MAX_AUDIO_BYTES) throw new HttpError(413, 'too_large', 'That recording is too large.');
  const db = await getDb();
  let guardId: string | null = null, site: string | null = null, callId: string | null = null, guardName = s.fullName;

  if (m.kind === 'voicemail') {
    if (s.role !== 'client') throw forbidden();
    if (m.durationSeconds > 180) throw new HttpError(400, 'validation', 'Voice messages can be up to 3 minutes.');
    if (m.callId) {
      const c = await db.q<Row>(`select id from calls where id = $1 and client_id = $2 and status = 'missed'`, [m.callId, s.userId]);
      if (!c[0]) throw new HttpError(400, 'validation', 'That call is not one you can leave a message for.');
      callId = m.callId;
    }
    const n = await db.q<{ n: number }>(`select count(*) as n from recordings where kind = 'voicemail' and owner_id = $1 and created_at > now(6) - interval 1 day`, [s.userId]);
    if (n[0].n >= 10) throw new HttpError(429, 'rate_limited', 'Too many voice messages today. Please call or try again later.');
  } else if (m.kind === 'shift_note') {
    if (s.role !== 'guard') throw forbidden();
    if (!m.shift) throw new HttpError(400, 'validation', 'Say whether this is a start-of-shift or end-of-shift note.');
    if (m.durationSeconds > 900) throw new HttpError(400, 'validation', 'Shift notes can be up to 15 minutes.');
    const g = await db.q<Row>(`select g.id, g.full_name, g.site from users u join guards g on g.id = u.guard_id where u.id = $1`, [s.userId]);
    if (!g[0]) throw new HttpError(409, 'conflict', 'Your login is not linked to a guard record yet. Ask the control room.');
    guardId = g[0].id; site = g[0].site; guardName = g[0].full_name;
    const n = await db.q<{ n: number }>(`select count(*) as n from recordings where kind = 'shift_note' and owner_id = $1 and created_at > now(6) - interval 1 day`, [s.userId]);
    if (n[0].n >= 6) throw new HttpError(429, 'rate_limited', 'Too many shift notes today.');
  } else {
    if (!isStaff(s.role) || !env.recording.calls) throw forbidden();
    if (!m.callId) throw new HttpError(400, 'validation', 'A call recording needs its call.');
    const c = await db.q<Row>(`select id from calls where id = $1 and staff_id = $2 and recorded = true and status in ('active','ended')`, [m.callId, s.userId]);
    if (!c[0]) throw forbidden();
    callId = m.callId;
  }

  const transcript = m.transcript?.trim() || null;
  const report = m.kind === 'shift_note' && transcript ? formatShiftReport({ guardName, site, shift: m.shift!, at: new Date(), transcript }) : null;
  try {
    const r = await db.tx(async (q) => {
      const made = await q<Row>(
        `insert into recordings (kind, owner_id, guard_id, call_id, shift, site, duration_s, mime, size_bytes, audio, transcript, report, transcript_status)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`,
        [m.kind, s.userId, guardId, callId, m.kind === 'shift_note' ? m.shift : null, site, m.durationSeconds, mime, audio.length, audio, transcript, report, transcript ? 'done' : 'pending']);
      if (m.kind === 'call') await q('insert into call_recordings (call_id, recording_id) values ($1,$2)', [callId, made[0].id]);
      return made;
    });
    // The audit log records that a recording exists, never what is in it.
    await audit(db.q, { actor: { id: s.userId, role: s.role }, action: 'recording.created', entity: 'recording', entityId: r[0].id, ip, meta: { kind: m.kind, seconds: m.durationSeconds } });
    return { id: r[0].id as string };
  } catch (e) {
    if ((e as { code?: string }).code === '23505') throw new HttpError(409, 'conflict', 'This call already has a recording.');
    throw e;
  }
}

export async function listRecordings(s: Session, q: { kind?: string; limit: number }) {
  const kinds = visibleKinds(s).filter((k) => !q.kind || k === q.kind);
  if (!kinds.length) return { recordings: [] };
  const db = await getDb();
  const own = s.role === 'guard';
  const rows = await db.q<Row>(
    `select ${LIST_COLS} ${LIST_FROM} where r.kind in ($1) ${own ? 'and r.owner_id = $3' : ''} order by r.created_at desc limit $2`,
    own ? [kinds, q.limit, s.userId] : [kinds, q.limit]);
  return { recordings: rows.map(shape) };
}

async function loadVisible(s: Session, id: string, cols: string): Promise<Row> {
  const db = await getDb();
  const rows = await db.q<Row>(`select ${cols}, r.kind, r.owner_id from recordings r where r.id = $1`, [id]);
  const r = rows[0];
  if (!r || !visibleKinds(s).includes(r.kind) || (s.role === 'guard' && r.owner_id !== s.userId)) throw notFound();
  return r;
}

export async function getAudio(s: Session, id: string, ip: string, logPlay: boolean) {
  const r = await loadVisible(s, id, 'r.audio, r.mime');
  if (logPlay) { const db = await getDb(); await audit(db.q, { actor: { id: s.userId, role: s.role }, action: 'recording.played', entity: 'recording', entityId: id, ip }); }
  return { audio: r.audio as Buffer, mime: r.mime as string };
}

/** The transcript is made on a device (never on this server) and can be set once, by staff who can see the recording or by the guard who made it. */
export async function setTranscript(s: Session, id: string, transcript: string, ip: string) {
  const r = await loadVisible(s, id, 'r.transcript_status, r.shift, r.site, r.created_at, r.guard_id');
  if (r.transcript_status !== 'pending') throw new HttpError(409, 'conflict', 'This recording already has a transcript.');
  const db = await getDb();
  let report: string | null = null;
  if (r.kind === 'shift_note') {
    const g = r.guard_id ? await db.q<Row>('select full_name from guards where id = $1', [r.guard_id]) : [];
    report = formatShiftReport({ guardName: g[0]?.full_name ?? 'Guard', site: r.site, shift: r.shift, at: new Date(r.created_at), transcript });
  }
  const u = await db.q<Row>(`update recordings set transcript = $2, report = $3, transcript_status = 'done' where id = $1 and transcript_status = 'pending'`, [id, transcript, report]);
  if (!u[0]) throw new HttpError(409, 'conflict', 'This recording already has a transcript.');
  await audit(db.q, { actor: { id: s.userId, role: s.role }, action: 'recording.transcribed', entity: 'recording', entityId: id, ip });
  return { ok: true };
}

export async function deleteRecording(s: Session, id: string, ip: string) {
  const db = await getDb();
  const r = await db.q<Row>('delete from recordings where id = $1 returning id', [id]);
  if (!r[0]) throw notFound();
  await audit(db.q, { actor: { id: s.userId, role: s.role }, action: 'recording.deleted', entity: 'recording', entityId: id, ip });
  return { ok: true };
}

/** Removes recordings older than the retention period. Called by the scheduler that already runs every minute. */
export async function purgeOldRecordings() {
  const db = await getDb();
  if (Math.random() > 0.02) return 0;
  const r = await db.q<Row>(`delete from recordings where created_at < now(6) - interval $1 day returning id`, [env.recording.retentionDays]);
  return r.length;
}
