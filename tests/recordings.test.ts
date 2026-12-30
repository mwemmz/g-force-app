import { beforeAll, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { call, ctx, mkUser, req, signIn, ORIGIN } from './helpers';
import { getDb } from '@/server/db';
import { formatShiftReport, flaggedSentences, tidyTranscript } from '@/lib/report';

const R = async (p: string) => await import('@/app/api/' + p + '/route');
const ck: Record<string, string> = {};
const id: Record<string, string> = {};
const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(400, 7)]);

const upload = (who: string, meta: unknown, audio: Buffer = WEBM, ip = '10.9.1.1') => {
  const f = new FormData();
  f.set('audio', new File([new Uint8Array(audio)], 'x.webm', { type: 'audio/webm' }));
  f.set('meta', JSON.stringify(meta));
  return new NextRequest('http://localhost:3000/api/recordings', { method: 'POST', headers: { origin: ORIGIN, cookie: ck[who], 'x-forwarded-for': ip }, body: f });
};
const X = (who: string, method: string, path: string, body?: unknown) => req(method, path, { cookie: ck[who], body, ip: '10.9.2.1' });
let missedCall = '', okCall = '', vm = '', note = '';

beforeAll(async () => {
  const db = await getDb();
  const g = await db.q<{ id: string }>(`insert into guards (full_name, phone, site) values ('Test Guard', '+260970009999', 'Kabulonga') returning id`);
  await db.q(`insert into guards (full_name, phone, site) values ('Other Guard', '+260970009998', 'Roma')`);
  id.c = await mkUser('client', 'rc@test.example');
  id.c2 = await mkUser('client', 'rc2@test.example');
  id.g = await mkUser('guard', 'rg@test.example', { guardId: g[0].id });
  id.gNoLink = await mkUser('guard', 'rgx@test.example');
  id.op = await mkUser('operator', 'rop@test.example');
  id.op2 = await mkUser('operator', 'rop2@test.example');
  id.sup = await mkUser('supervisor', 'rsup@test.example');
  id.ad = await mkUser('admin', 'rad@test.example');
  let n = 0;
  for (const [k, e] of [['c', 'rc@test.example'], ['c2', 'rc2@test.example'], ['g', 'rg@test.example'], ['gx', 'rgx@test.example'], ['op', 'rop@test.example'], ['op2', 'rop2@test.example'], ['sup', 'rsup@test.example'], ['ad', 'rad@test.example']]) ck[k] = (await signIn(e, '10.9.0.' + ++n)).cookie;
  const m = await db.q<{ id: string }>(`insert into calls (client_id, initiated_by, status, ended_at, end_reason) values ($1,'client','missed', now(6), 'no_answer') returning id`, [id.c]);
  missedCall = m[0].id;
  const o = await db.q<{ id: string }>(`insert into calls (client_id, staff_id, initiated_by, status, recorded, answered_at) values ($1,$2,'client','active', true, now(6)) returning id`, [id.c2, id.op]);
  okCall = o[0].id;
});

describe('guard accounts', () => {
  it('sign in with a password only and land on the guard screens, with no control-room powers', async () => {
    const login = (await import('@/app/api/auth/login/route')).POST;
    const r = await call(login, req('POST', '/api/auth/login', { body: { email: 'rg@test.example', password: 'Correct-Horse-Battery-9' }, ip: '10.9.5.1' }));
    expect(r.body.data).toMatchObject({ role: 'guard', next: 'done' });
    expect((await call((await R('recordings')).GET, X('g', 'GET', '/api/recordings'))).status).toBe(200); // a guard sees only their own shift notes
    expect((await call((await R('recordings')).POST, X('g', 'POST', '/api/recordings', {}))).status).not.toBe(200);
    expect((await call((await R('admin/users')).GET, X('g', 'GET', '/api/admin/users'))).status).toBe(403);
    expect((await call((await R('guards')).GET, X('g', 'GET', '/api/guards'))).status).toBe(403);
  });
});

describe('voicemail', () => {
  it('a client can leave a message only for a call that went unanswered', async () => {
    const bad = await call((await R('recordings')).POST, upload('c', { kind: 'voicemail', durationSeconds: 5, callId: okCall }));
    expect(bad.status).toBe(400);
    const ok = await call((await R('recordings')).POST, upload('c', { kind: 'voicemail', durationSeconds: 12, callId: missedCall }));
    expect(ok.status).toBe(201);
    vm = ok.body.data.id;
  });
  it('rejects files that are not audio, whatever the browser says', async () => {
    const r = await call((await R('recordings')).POST, upload('c', { kind: 'voicemail', durationSeconds: 5 }, Buffer.from('%PDF-1.7 this is not audio at all, just text')));
    expect(r.status).toBe(400);
  });
  it('rejects extra fields, long messages and cross-site uploads', async () => {
    expect((await call((await R('recordings')).POST, upload('c', { kind: 'voicemail', durationSeconds: 5, owner: 'x' }))).status).toBe(400);
    expect((await call((await R('recordings')).POST, upload('c', { kind: 'voicemail', durationSeconds: 600 }))).status).toBe(400);
    const f = new FormData(); f.set('audio', new File([new Uint8Array(WEBM)], 'x.webm')); f.set('meta', '{}');
    const cross = new NextRequest('http://localhost:3000/api/recordings', { method: 'POST', headers: { origin: 'https://evil.example', cookie: ck.c }, body: f });
    expect((await call((await R('recordings')).POST, cross)).status).toBe(403);
  });
  it('clients cannot list or play recordings, and staff can', async () => {
    expect((await call((await R('recordings')).GET, X('c', 'GET', '/api/recordings'))).status).toBe(403);
    const l = await call((await R('recordings')).GET, X('op', 'GET', '/api/recordings'));
    expect(l.body.data.recordings.map((r: any) => r.id)).toContain(vm);
    const a = await (await R('recordings/[id]/audio')).GET(X('op', 'GET', `/api/recordings/${vm}/audio`), ctx({ id: vm }));
    expect(a.status).toBe(200);
    expect(a.headers.get('content-type')).toBe('audio/webm');
    expect((await a.arrayBuffer()).byteLength).toBe(WEBM.length);
  });
  it('supports byte ranges for playback', async () => {
    const r = new NextRequest(`http://localhost:3000/api/recordings/${vm}/audio`, { headers: { cookie: ck.op, range: 'bytes=0-9' } });
    const a = await (await R('recordings/[id]/audio')).GET(r, ctx({ id: vm }));
    expect(a.status).toBe(206);
    expect(a.headers.get('content-range')).toBe(`bytes 0-9/${WEBM.length}`);
  });
  it('a transcript can be added once, by staff', async () => {
    const t = async (who: string) => call((await R('recordings/[id]/transcript')).POST as any, X(who, 'POST', `/api/recordings/${vm}/transcript`, { transcript: 'Please call me back about the gate.' }), { id: vm });
    expect((await t('c')).status).toBe(403);
    expect((await t('op')).status).toBe(200);
    expect((await t('op2')).status).toBe(409);
    const l = await call((await R('recordings')).GET, X('op', 'GET', '/api/recordings'));
    expect(l.body.data.recordings.find((r: any) => r.id === vm)).toMatchObject({ transcriptStatus: 'done', transcript: 'Please call me back about the gate.' });
  });
});

describe('guard shift notes', () => {
  it('needs a guard record linked to the login', async () => {
    const r = await call((await R('recordings')).POST, upload('gx', { kind: 'shift_note', shift: 'start', durationSeconds: 20 }));
    expect(r.status).toBe(409);
  });
  it('is saved with a formatted report built on the server from the guard record', async () => {
    const r = await call((await R('recordings')).POST, upload('g', { kind: 'shift_note', shift: 'end', durationSeconds: 60, transcript: 'all quiet on the east gate. we saw a suspicious car near the fence at ten' }));
    expect(r.status).toBe(201);
    note = r.body.data.id;
    const l = await call((await R('recordings')).GET, X('g', 'GET', '/api/recordings'));
    const mine = l.body.data.recordings.find((x: any) => x.id === note);
    expect(mine.report).toContain('End-of-shift report');
    expect(mine.report).toContain('Guard: Test Guard');
    expect(mine.report).toContain('Site: Kabulonga');
    expect(mine.report).toMatch(/For the supervisor to check\n- We saw a suspicious car/);
  });
  it('a client cannot record a shift note and a guard cannot leave voicemail', async () => {
    expect((await call((await R('recordings')).POST, upload('c', { kind: 'shift_note', shift: 'start', durationSeconds: 5 }))).status).toBe(403);
    expect((await call((await R('recordings')).POST, upload('g', { kind: 'voicemail', durationSeconds: 5 }))).status).toBe(403);
  });
  it('only supervisors, admins and the guard who made it can see it', async () => {
    const ids = async (who: string) => (await call((await R('recordings')).GET, X(who, 'GET', '/api/recordings'))).body.data.recordings.map((r: any) => r.id);
    expect(await ids('sup')).toContain(note);
    expect(await ids('ad')).toContain(note);
    expect(await ids('g')).toContain(note);
    expect(await ids('op')).not.toContain(note);
    expect(await ids('gx')).not.toContain(note);
    const play = async (who: string) => (await R('recordings/[id]/audio')).GET(X(who, 'GET', `/api/recordings/${note}/audio`), ctx({ id: note }));
    expect((await play('op')).status).toBe(404);
    expect((await play('gx')).status).toBe(404);
    expect((await play('sup')).status).toBe(200);
  });
  it('a guard sees only their own notes', async () => {
    const db = await getDb();
    const other = await db.q<{ id: string }>(`select id from guards where full_name = 'Other Guard'`);
    const og = await mkUser('guard', 'rg2@test.example', { guardId: other[0].id });
    ck.g2 = (await signIn('rg2@test.example', '10.9.0.50')).cookie;
    expect((await call((await R('recordings')).GET, X('g2', 'GET', '/api/recordings'))).body.data.recordings).toEqual([]);
    expect(og).toBeTruthy();
  });
});

describe('call recordings', () => {
  it('only the staff member on a recorded call can attach a recording, once', async () => {
    const meta = { kind: 'call', durationSeconds: 90, callId: okCall };
    expect((await call((await R('recordings')).POST, upload('op2', meta))).status).toBe(403);
    expect((await call((await R('recordings')).POST, upload('c2', meta))).status).toBe(403);
    expect((await call((await R('recordings')).POST, upload('op', meta))).status).toBe(201);
    expect((await call((await R('recordings')).POST, upload('op', meta))).status).toBe(409);
  });
  it('a call that was not marked as recorded cannot get a recording', async () => {
    const db = await getDb();
    const c = await db.q<{ id: string }>(`insert into calls (client_id, staff_id, initiated_by, status, recorded, answered_at) values ($1,$2,'client','ended', false, now(6)) returning id`, [id.c, id.op]);
    expect((await call((await R('recordings')).POST, upload('op', { kind: 'call', durationSeconds: 30, callId: c[0].id }))).status).toBe(403);
  });
});

describe('housekeeping', () => {
  it('only admins can delete', async () => {
    expect((await call((await R('recordings/[id]')).DELETE as any, X('sup', 'DELETE', `/api/recordings/${vm}`), { id: vm })).status).toBe(403);
    expect((await call((await R('recordings/[id]')).DELETE as any, X('ad', 'DELETE', `/api/recordings/${vm}`), { id: vm })).status).toBe(200);
  });
  it('the audit log never holds what was said', async () => {
    const db = await getDb();
    const rows = await db.q<{ meta: unknown }>(`select meta from audit_log where entity = 'recording'`);
    expect(rows.length).toBeGreaterThan(2);
    expect(JSON.stringify(rows)).not.toMatch(/suspicious|gate|transcript/i);
  });
});

describe('shift report formatting', () => {
  it('tidies spoken text into sentences and paragraphs', () => {
    const p = tidyTranscript('  all quiet   tonight , the east gate was locked at nine .  i checked the generator. fuel is low! please refill it  ');
    expect(p).toHaveLength(2);
    expect(p[0]).toBe('All quiet tonight, the east gate was locked at nine. I checked the generator. Fuel is low!');
    expect(p[1]).toBe('Please refill it.');
  });
  it('flags sentences a supervisor should read', () => {
    expect(flaggedSentences('Quiet night. A man tried to climb the fence. The alarm went off at two.')).toEqual(['The alarm went off at two.']);
  });
  it('builds a labelled report and states what it was made from', () => {
    const r = formatShiftReport({ guardName: 'A B', site: null, shift: 'start', at: new Date('2027-01-05T06:00:00Z'), transcript: '' });
    expect(r).toContain('Start-of-shift report');
    expect(r).toContain('Site: Not recorded');
    expect(r).toContain('No spoken notes were written out.');
    expect(r).toContain('written from a voice note');
  });
});
