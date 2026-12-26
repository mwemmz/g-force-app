import { beforeAll, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { mkUser, req, signIn } from './helpers';
import { getDb } from '@/server/db';

const R = async (p: string) => await import('@/app/api/' + p + '/route');
const ck: Record<string, string> = {};
const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 7)]);
const pdf = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(300, 32)]);
const details = { fullName: 'Test Guard', nationalId: '123456/10/1', phone: '+260971234567', role: 'patrol', emergencyName: 'Test Kin', emergencyPhone: '+260961234567' };

async function send(who: string | null, data: unknown, files: { portrait?: Buffer; id?: Buffer }, origin?: string) {
  const f = new FormData();
  f.set('data', JSON.stringify(data));
  if (files.portrait) f.set('portrait', new File([new Uint8Array(files.portrait)], 'p.jpg'));
  if (files.id) f.set('id', new File([new Uint8Array(files.id)], 'id.pdf'));
  const base = req('POST', '/api/guards/onboard', { cookie: who ? ck[who] : undefined, ip: '10.9.3.1' });
  const headers = new Headers(base.headers);
  headers.delete('content-type');
  if (origin) headers.set('origin', origin);
  const { POST } = await R('guards/onboard');
  return POST(new NextRequest(base.url, { method: 'POST', headers, body: f }), { params: Promise.resolve({}) });
}
const get = async (who: string, path: string, params: Record<string, string>, route: string) =>
  (await R(route)).GET(req('GET', path, { cookie: ck[who], ip: '10.9.3.1' }), { params: Promise.resolve(params) });

beforeAll(async () => {
  for (const role of ['client', 'operator', 'supervisor', 'admin'] as const) {
    const u = await mkUser(role, `onb-${role}@test.local`);
    ck[role] = (await signIn(`onb-${role}@test.local`)).cookie;
  }
}, 60000);

describe('guard onboarding', () => {
  let id = '';
  it('only lets supervisors and admins register', async () => {
    for (const who of ['client', 'operator']) expect((await send(who, details, { portrait: jpg, id: pdf })).status).toBe(403);
    expect((await send(null, details, { portrait: jpg, id: pdf })).status).toBe(401);
    expect((await send('supervisor', details, { portrait: jpg, id: pdf }, 'https://evil.test')).status).toBe(403);
  });
  it('refuses bad files and bad details', async () => {
    expect((await send('supervisor', details, { portrait: jpg })).status).toBe(400);
    expect((await send('supervisor', details, { portrait: pdf, id: pdf })).status).toBe(400);
    expect((await send('supervisor', details, { portrait: jpg, id: Buffer.from('<html><script>alert(1)</script></html>'.repeat(9)) })).status).toBe(400);
    expect((await send('supervisor', { ...details, dateOfBirth: '2015-01-01' }, { portrait: jpg, id: pdf })).status).toBe(400);
    expect((await send('supervisor', { ...details, status: 'inactive' }, { portrait: jpg, id: pdf })).status).toBe(400);
  });
  it('saves the guard with the ID number and files encrypted', async () => {
    const r = await send('supervisor', details, { portrait: jpg, id: pdf });
    expect(r.status).toBe(201);
    id = (await r.json()).data.id;
    const db = await getDb();
    const [p] = await db.q<any>('select national_id_enc from guard_profiles where guard_id = $1', [id]);
    expect(p.national_id_enc).not.toContain('123456');
    const [d] = await db.q<any>(`select data from guard_documents where guard_id = $1 and kind = 'id'`, [id]);
    expect(Buffer.from(d.data).includes('%PDF')).toBe(false);
  });
  it('refuses the same ID number twice, however it is spaced', async () => {
    expect((await send('admin', { ...details, nationalId: '123456 10 1' }, { portrait: jpg, id: pdf })).status).toBe(409);
  });
  it('hides identity details from operators and clients', async () => {
    const op = (await (await get('operator', `/api/guards/${id}/file`, { id }, 'guards/[id]/file')).json()).data;
    expect(op.fullName).toBe('Test Guard');
    expect(op.nationalId).toBeUndefined();
    expect((await get('operator', `/api/guards/${id}/documents/id`, { id, kind: 'id' }, 'guards/[id]/documents/[kind]')).status).toBe(403);
    expect((await get('client', `/api/guards/${id}/documents/portrait`, { id, kind: 'portrait' }, 'guards/[id]/documents/[kind]')).status).toBe(403);
  });
  it('gives a supervisor the original file and logs the look', async () => {
    const r = await get('supervisor', `/api/guards/${id}/documents/id`, { id, kind: 'id' }, 'guards/[id]/documents/[kind]');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-disposition')).toContain('attachment');
    expect(Buffer.from(await r.arrayBuffer()).equals(pdf)).toBe(true);
    const db = await getDb();
    const log = await db.q<any>(`select 1 from audit_log where action = 'guard.id_viewed' and entity_id = $1`, [id]);
    expect(log.length).toBe(1);
  });
  it('lets only an admin delete documents, and only once the guard is inactive', async () => {
    const del = async (who: string) => (await R('guards/[id]/documents')).DELETE(req('DELETE', `/api/guards/${id}/documents`, { cookie: ck[who], ip: '10.9.3.1' }), { params: Promise.resolve({ id }) });
    expect((await del('supervisor')).status).toBe(403);
    expect((await del('admin')).status).toBe(409);
    await (await getDb()).q(`update guards set status = 'inactive' where id = $1`, [id]);
    expect((await del('admin')).status).toBe(200);
    expect((await get('admin', `/api/guards/${id}/documents/id`, { id, kind: 'id' }, 'guards/[id]/documents/[kind]')).status).toBe(404);
  });
});
