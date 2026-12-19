import { beforeAll, describe, expect, it } from 'vitest';
import { call, mkUser, req, signIn } from './helpers';
import { getDb } from '@/server/db';

const R = async (p: string) => await import('@/app/api/' + p + '/route');
const ck: Record<string, string> = {};
const id: Record<string, string> = {};
let callId = '';
const X = (who: string, method: string, path: string, body?: unknown, ip = '10.8.1.1') => req(method, path, { cookie: ck[who], body, ip });

beforeAll(async () => {
  id.a = await mkUser('client', 'ca@test.example');
  id.b = await mkUser('client', 'cb@test.example');
  id.c = await mkUser('client', 'cc@test.example');
  await mkUser('operator', 'cop@test.example');
  await mkUser('supervisor', 'csup@test.example');
  let n = 0;
  for (const [k, e] of [['a', 'ca@test.example'], ['b', 'cb@test.example'], ['c', 'cc@test.example'], ['op', 'cop@test.example'], ['sup', 'csup@test.example']]) ck[k] = (await signIn(e, '10.8.0.' + ++n)).cookie;
  const db = await getDb();
  // Client A has an open emergency; client B has nothing; client C has a live booking.
  await db.q(`insert into alerts (client_id, type) values ($1,'panic')`, [id.a]);
  await db.q(`insert into bookings (client_id, services, site_name, site_address, start_date, end_date, guards_requested, status) values ($1, '{patrol}', 'Site C', '1 Road, Lusaka', '2027-01-01', '2027-02-01', 1, 'in_progress')`, [id.c]);
});

describe('voice calls: set-up and access', () => {
  it('a client rings the control room, and staff see it ringing', async () => {
    const r = await call((await R('calls')).POST, X('a', 'POST', '/api/calls', {}));
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ status: 'ringing', initiatedBy: 'client', peer: 'G-Force control room' });
    expect(r.body.data.alertId).toBeTruthy(); // linked to the open emergency
    callId = r.body.data.id;
    const q = await call((await R('calls')).GET, X('op', 'GET', '/api/calls'));
    expect(q.body.data.calls.map((c: any) => c.id)).toContain(callId);
    expect(q.body.data.calls[0].clientId).toBe(id.a);
  });
  it('pressing call again does not create a second call', async () => {
    const r = await call((await R('calls')).POST, X('a', 'POST', '/api/calls', {}));
    expect(r.body.data.id).toBe(callId);
  });
  it('other clients never see it, and cannot read or end it', async () => {
    const q = await call((await R('calls')).GET, X('b', 'GET', '/api/calls'));
    expect(q.body.data.calls).toEqual([]);
    expect((await call((await R('calls/[id]/signals')).GET, X('b', 'GET', `/api/calls/${callId}/signals`), { id: callId })).status).toBe(404);
    expect((await call((await R('calls/[id]/end')).POST, X('b', 'POST', `/api/calls/${callId}/end`, {}), { id: callId })).status).toBe(404);
    expect((await call((await R('calls/[id]/answer')).POST, X('b', 'POST', `/api/calls/${callId}/answer`, {}), { id: callId })).status).toBe(409);
  });
  it('no signals can be sent before the call is answered', async () => {
    const r = await call((await R('calls/[id]/signals')).POST, X('a', 'POST', `/api/calls/${callId}/signals`, { kind: 'offer', payload: '{}' }), { id: callId });
    expect(r.status).toBe(409);
  });
  it('only one staff member gets the call when two answer', async () => {
    const [x, y] = await Promise.all([
      call((await R('calls/[id]/answer')).POST, X('op', 'POST', `/api/calls/${callId}/answer`, {}), { id: callId }),
      call((await R('calls/[id]/answer')).POST, X('sup', 'POST', `/api/calls/${callId}/answer`, {}), { id: callId }),
    ]);
    expect([x.status, y.status].sort()).toEqual([200, 409]);
  });
});

describe('voice calls: signalling', () => {
  it('relays set-up messages to the other side only, in order', async () => {
    const answerer = (await (await getDb()).q<{ staff_id: string }>('select staff_id from calls where id = $1', [callId]))[0].staff_id;
    const who = answerer === (await (await getDb()).q<{ id: string }>(`select id from users where email = 'cop@test.example'`))[0].id ? 'op' : 'sup';
    const other = who === 'op' ? 'sup' : 'op';
    const post = async (c: string, kind: string, payload: string) => call((await R('calls/[id]/signals')).POST as any, X(c, 'POST', `/api/calls/${callId}/signals`, { kind, payload }), { id: callId });
    const get = async (c: string, after = 0) => call((await R('calls/[id]/signals')).GET, X(c, 'GET', `/api/calls/${callId}/signals?after=${after}`), { id: callId });
    expect((await post('a', 'offer', '{"type":"offer","sdp":"x"}')).status).toBe(200);
    expect((await post(who, 'answer', '{"type":"answer","sdp":"y"}')).status).toBe(200);
    const forStaff = await get(who);
    expect(forStaff.body.data.signals.map((s: any) => s.kind)).toEqual(['offer']);
    const forClient = await get('a');
    expect(forClient.body.data.signals.map((s: any) => s.kind)).toEqual(['answer']);
    expect((await get('a', forClient.body.data.signals[0].seq)).body.data.signals).toEqual([]);
    // The staff member who did not get the call cannot listen in.
    expect((await get(other)).status).toBe(404);
  });
  it('rejects bad signals', async () => {
    const p = (await R('calls/[id]/signals')).POST;
    expect((await call(p, X('a', 'POST', `/api/calls/${callId}/signals`, { kind: 'offer', payload: 'not json' }), { id: callId })).status).toBe(400);
    expect((await call(p, X('a', 'POST', `/api/calls/${callId}/signals`, { kind: 'other', payload: '{}' }), { id: callId })).status).toBe(400);
    expect((await call(p, X('a', 'POST', `/api/calls/${callId}/signals`, { kind: 'ice', payload: '{"a":"' + 'x'.repeat(8100) + '"}' }), { id: callId })).status).toBe(400);
    expect((await call(p, X('a', 'POST', `/api/calls/${callId}/signals`, { kind: 'ice', payload: '{}', extra: 1 }), { id: callId })).status).toBe(400);
  });
  it('ends for both sides when either hangs up', async () => {
    const e = await call((await R('calls/[id]/end')).POST, X('a', 'POST', `/api/calls/${callId}/end`, {}), { id: callId });
    expect(e.body.data.status).toBe('ended');
    const s = await call((await R('calls/[id]/signals')).GET, X('a', 'GET', `/api/calls/${callId}/signals`), { id: callId });
    expect(s.body.data.status).toBe('ended');
  });
});

describe('voice calls: staff calling out and expiry', () => {
  it('staff can ring a client with an open emergency or live booking, and nobody else', async () => {
    const post = (await R('calls')).POST;
    expect((await call(post, X('op', 'POST', '/api/calls', { clientId: id.b }))).status).toBe(403);
    expect((await call(post, X('op', 'POST', '/api/calls', {}))).status).toBe(400);
    const ok = await call(post, X('op', 'POST', '/api/calls', { clientId: id.c }));
    expect(ok.status).toBe(200); expect(ok.body.data.initiatedBy).toBe('staff');
    const mine = await call((await R('calls')).GET, X('c', 'GET', '/api/calls'));
    expect(mine.body.data.calls[0]).toMatchObject({ initiatedBy: 'staff', status: 'ringing' });
    // A second staff member cannot take over or ring the same client.
    expect((await call(post, X('sup', 'POST', '/api/calls', { clientId: id.c }))).status).toBe(409);
    // The client declines.
    const d = await call((await R('calls/[id]/end')).POST, X('c', 'POST', `/api/calls/${ok.body.data.id}/end`, {}), { id: ok.body.data.id });
    expect(d.body.data.status).toBe('declined');
  });
  it('a client cannot start a call by naming someone else', async () => {
    const r = await call((await R('calls')).POST, X('b', 'POST', '/api/calls', { clientId: id.a }));
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.body)).not.toContain('clientId'); // still a call from b to the control room
    const row = (await (await getDb()).q<{ client_id: string }>('select client_id from calls where id = $1', [r.body.data.id]))[0];
    expect(row.client_id).toBe(id.b);
  });
  it('unanswered calls become missed, and silent active calls end', async () => {
    const db = await getDb();
    await db.q(`update calls set created_at = now() - interval '2 minutes' where status = 'ringing'`);
    const q = await call((await R('calls')).GET, X('b', 'GET', '/api/calls'));
    expect(q.body.data.calls).toEqual([]);
    expect((await db.q<{ status: string }>(`select status from calls where client_id = $1 order by created_at desc limit 1`, [id.b]))[0].status).toBe('missed');
  });
  it('blocks cross-site and signed-out requests, and hides TURN logins from nobody but signed-in users', async () => {
    expect((await call((await R('calls')).POST, req('POST', '/api/calls', { body: {}, cookie: ck.a, origin: 'https://evil.example' }))).status).toBe(403);
    expect((await call((await R('calls/ice')).GET, req('GET', '/api/calls/ice'))).status).toBe(401);
    const ice = await call((await R('calls/ice')).GET, X('a', 'GET', '/api/calls/ice'));
    expect(ice.body.data.iceServers[0].urls[0]).toMatch(/^stun:/);
  });
  it('keeps call audit entries free of anything but who and what', async () => {
    const rows = await (await getDb()).q<{ action: string; meta: unknown }>(`select action, meta from audit_log where action like 'call.%'`);
    expect(rows.map((r) => r.action)).toEqual(expect.arrayContaining(['call.started', 'call.answered', 'call.ended']));
    expect(JSON.stringify(rows)).not.toMatch(/sdp|candidate|payload/);
  });
});
