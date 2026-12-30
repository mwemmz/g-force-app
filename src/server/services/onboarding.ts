import 'server-only';
import { getDb } from '../db';
import { audit } from '../audit';
import type { Session } from '../auth';
import { can } from '../authz';
import { HttpError, conflict, notFound } from '../http';
import { decrypt, decryptBytes, encrypt, encryptBytes, fingerprint } from '../crypto';
import type { guardOnboardBody } from '../validators';
import type { z } from 'zod';

type Row = Record<string, any>;
export type DocKind = 'portrait' | 'id';
export const MAX_DOC_BYTES = 5 * 1024 * 1024;

/** The file type is read from the file itself; the name and the type the browser claims are ignored. */
export function sniffDocument(b: Buffer): 'image/jpeg' | 'image/png' | 'application/pdf' | null {
  if (b.length < 100) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.toString('latin1', 0, 5) === '%PDF-') return 'application/pdf';
  return null;
}

const aad = (guardId: string, what: string) => `guard:${guardId}:${what}`;

function check(kind: DocKind, b: Buffer) {
  const label = kind === 'portrait' ? 'portrait photo' : 'ID document';
  if (b.length > MAX_DOC_BYTES) throw new HttpError(413, 'too_large', `The ${label} is larger than 5 MB.`);
  const mime = sniffDocument(b);
  if (!mime || (kind === 'portrait' && mime === 'application/pdf')) throw new HttpError(400, 'validation', kind === 'portrait' ? 'The portrait photo must be a JPG or PNG picture.' : 'The ID document must be a JPG, PNG or PDF file.');
  return mime;
}

export async function onboardGuard(s: Session, g: z.infer<typeof guardOnboardBody>, files: Record<DocKind, Buffer>, ip: string) {
  const mimes = { portrait: check('portrait', files.portrait), id: check('id', files.id) };
  const hash = fingerprint(g.nationalId.replace(/[^A-Z0-9]/g, ''), 'national-id');
  const db = await getDb();
  return db.tx(async (q) => {
    const dup = await q<Row>('select 1 from guard_profiles where national_id_hash = $1', [hash]);
    if (dup.length) throw conflict('A guard with this ID or passport number is already registered.');
    const [guard] = await q<Row>('insert into guards (full_name, phone, role, site) values ($1,$2,$3,$4) returning id', [g.fullName, g.phone, g.role, g.site || null]);
    const id = guard.id as string;
    await q(`insert into guard_profiles (guard_id, national_id_enc, national_id_hash, email, gender, date_of_birth, home_address, emergency_name, emergency_phone, start_date, onboarded_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [id, encrypt(g.nationalId, aad(id, 'nid')), hash, g.email ?? null, g.gender ?? null, g.dateOfBirth ?? null, g.homeAddress || null, g.emergencyName, g.emergencyPhone, g.startDate ?? null, s.userId]);
    for (const kind of ['portrait', 'id'] as const) await q('insert into guard_documents (guard_id, kind, mime, data) values ($1,$2,$3,$4)', [id, kind, mimes[kind], encryptBytes(files[kind], aad(id, kind))]);
    await audit(q, { actor: { id: s.userId, role: s.role }, action: 'guard.onboarded', entity: 'guard', entityId: id, ip });
    return { id };
  });
}

/** A guard's file. Identity details are only included for people who may manage guards, and each look is logged. */
export async function guardFile(s: Session, id: string, ip: string) {
  const db = await getDb();
  const full = can(s.role, 'guard:write');
  const [r] = await db.q<Row>(`select g.id, g.full_name, g.phone, g.role, g.site, g.status, p.guard_id as profile, p.national_id_enc, p.email, p.gender,
      date_format(p.date_of_birth,'%Y-%m-%d') as dob, p.home_address, p.emergency_name, p.emergency_phone, date_format(p.start_date,'%Y-%m-%d') as start_date
    from guards g left join guard_profiles p on p.guard_id = g.id where g.id = $1`, [id]);
  if (!r) throw notFound();
  const docs = (await db.q<Row>('select kind from guard_documents where guard_id = $1', [id])).map((d) => d.kind as DocKind);
  const base = { id: r.id, fullName: r.full_name, phone: r.phone, role: r.role, site: r.site, status: r.status, onboarded: !!r.profile,
    hasPortrait: docs.includes('portrait'), emergencyName: r.emergency_name, emergencyPhone: r.emergency_phone, startDate: r.start_date };
  if (!full) return base;
  if (r.profile) await db.tx(async (q) => audit(q, { actor: { id: s.userId, role: s.role }, action: 'guard.file_viewed', entity: 'guard', entityId: id, ip }));
  return { ...base, hasId: docs.includes('id'), nationalId: r.national_id_enc ? decrypt(r.national_id_enc, aad(id, 'nid')) : null, email: r.email, gender: r.gender, dateOfBirth: r.dob, homeAddress: r.home_address };
}

export async function guardDocument(s: Session, id: string, kind: DocKind, ip: string) {
  if (kind === 'id' && !can(s.role, 'guard:write')) throw new HttpError(403, 'forbidden', 'You do not have access to this.');
  const db = await getDb();
  const [r] = await db.q<Row>('select mime, data from guard_documents where guard_id = $1 and kind = $2', [id, kind]);
  if (!r) throw notFound();
  if (kind === 'id') await db.tx(async (q) => audit(q, { actor: { id: s.userId, role: s.role }, action: 'guard.id_viewed', entity: 'guard', entityId: id, ip }));
  return { mime: r.mime as string, data: decryptBytes(Buffer.from(r.data), aad(id, kind)) };
}

/** For a guard who has left: removes the photo, the ID scan and the ID number. The roster entry and history stay. */
export async function deleteGuardDocuments(s: Session, id: string, ip: string) {
  const db = await getDb();
  return db.tx(async (q) => {
    const [g] = await q<Row>('select status from guards where id = $1', [id]);
    if (!g) throw notFound();
    if (g.status === 'active') throw conflict('Deactivate the guard first.');
    await q('delete from guard_documents where guard_id = $1', [id]);
    await q('update guard_profiles set national_id_enc = null, national_id_hash = null where guard_id = $1', [id]);
    await audit(q, { actor: { id: s.userId, role: s.role }, action: 'guard.documents_deleted', entity: 'guard', entityId: id, ip });
    return { ok: true };
  });
}
