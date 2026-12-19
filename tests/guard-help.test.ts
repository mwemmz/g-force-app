import { beforeAll, describe, expect, it } from 'vitest';
import { call, ctx, mkUser, req, signIn } from './helpers';
import { getDb } from '@/server/db';

const R = async (p: string) => await import('@/app/api/' + p + '/route');
const ck: Record<string, string> = {};
const id: Record<string, string> = {};
const X = (who: string, method: string, path: string, body?: unknown) => req(method, path, { cookie: ck[who], body, ip: '10.8.2.1' });
let alertId = '', callId = '';

beforeAll(async () => {
  const db = await getDb();
  const g = await db.q<{ id: string }>(`insert into guards (full_name, phone, site) values ('Help Guard', '+260970008888', 'Woodlands Depot') returning id`);
  id.g = await mkUser('guard', 'hg@test.example', { guardId: g[0].id });
  id.g2 = await mkUser('guard', 'hg2@test.example');
  id.c = await mkUser('client', 'hc@test.example');
  id.op = await mkUser('operator', 'hop@test.example');
  let n = 0;
  for (const [k, e] of [['g', 'hg@test.example'], ['g2', 'hg2@test.example'], ['c', 'hc@test.example'], ['op', 'hop@test.example']]) ck[k] = (await signIn(e, '10.8.0.' + ++n)).cookie;
});

describe('guards asking for backup', () => {
  it('a guard can only send a backup request, and a client cannot', async () => {
    const post = async (who: string, type: string) => call((await R('alerts')).POST, X(who, 'POST', '/api/alerts', { type }));
    expect((await post('g', 'panic')).status).toBe(400);
    expect((await post('c', 'backup')).status).toBe(400);
    const ok = await post('g', 'backup');
    expect(ok.status).toBe(201);
    expect(ok.body.data).toMatchObject({ type: 'backup', status: 'triggered', addressText: 'Woodlands Depot' });
    alertId = ok.body.data.id;
  });
  it('a second press returns the same open request', async () => {
    const r = await call((await R('alerts')).POST, X('g', 'POST', '/api/alerts', { type: 'backup' }));
    expect(r.status).toBe(200);
    expect(r.body.data.id).toBe(alertId);
  });
  it('the control room sees who asked and where', async () => {
    const r = await call((await R('alerts')).GET, X('op', 'GET', '/api/alerts?status=open'));
    const a = r.body.data.find((x: any) => x.id === alertId);
    expect(a).toMatchObject({ type: 'backup', addressText: 'Woodlands Depot' });
    expect(a.client.name).toBe('Test guard');
  });
  it('a guard sees only their own requests', async () => {
    const mine = await call((await R('alerts')).GET, X('g', 'GET', '/api/alerts?status=open'));
    expect(mine.body.data.map((x: any) => x.id)).toEqual([alertId]);
    const other = await call((await R('alerts')).GET, X('g2', 'GET', '/api/alerts?status=open'));
    expect(other.body.data).toEqual([]);
  });
});

describe('guards calling the control room', () => {
  it('a guard can ring the control room, and the call is linked to their open request', async () => {
    const r = await call((await R('calls')).POST, X('g', 'POST', '/api/calls', {}));
    expect(r.status).toBe(200);
    callId = r.body.data.id;
    const staff = await call((await R('calls')).GET, X('op', 'GET', '/api/calls'));
    expect(staff.body.data.calls.find((c: any) => c.id === callId)).toMatchObject({ status: 'ringing', peer: 'Test guard' });
  });
  it('a guard with no login link or alert still cannot reach staff-only features', async () => {
    expect((await call((await R('admin/users')).GET, X('g', 'GET', '/api/admin/users'))).status).toBe(403);
    expect((await call((await R('recordings')).GET, X('c', 'GET', '/api/recordings'))).status).toBe(403);
  });
  it('the control room can ring a guard back only while they have an open request', async () => {
    const op = ck.op;
    await call((await R('calls/[id]/answer')).POST as any, req('POST', `/api/calls/${callId}/answer`, { cookie: op, body: {}, ip: '10.8.2.2' }), { id: callId });
    await call((await R('calls/[id]/end')).POST as any, req('POST', `/api/calls/${callId}/end`, { cookie: op, body: {}, ip: '10.8.2.2' }), { id: callId });
    const withAlert = await call((await R('calls')).POST, req('POST', '/api/calls', { cookie: op, body: { clientId: id.g, alertId }, ip: '10.8.2.3' }));
    expect(withAlert.status).toBe(200);
    const noAlert = await call((await R('calls')).POST, req('POST', '/api/calls', { cookie: op, body: { clientId: id.g2 }, ip: '10.8.2.4' }));
    expect(noAlert.status).toBe(403);
  });
});
