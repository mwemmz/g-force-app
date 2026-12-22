import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { call, mkUser, req, signIn } from './helpers';
import { getDb } from '@/server/db';
import { isPushEndpoint, pushSettled, setPushSender } from '@/server/push';

const R = async (p: string) => await import('@/app/api/' + p + '/route');
const ck: Record<string, string> = {};
const id: Record<string, string> = {};
const X = (who: string, method: string, path: string, body?: unknown) => req(method, path, { cookie: ck[who], body, ip: '10.8.2.1' });
const sent: { endpoint: string; payload: any }[] = [];
let failWith: number | null = null;
const sub = (n: string) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } });
const subscribe = async (who: string, body: unknown) => call((await R('push')).POST, X(who, 'POST', '/api/push', body));
let groupId = '';

beforeAll(async () => {
  id.a = await mkUser('client', 'pa@test.example', { clientType: 'corporate' });
  id.b = await mkUser('client', 'pb@test.example', { clientType: 'individual' });
  await mkUser('supervisor', 'psup@test.example');
  for (const [k, e, n] of [['a', 'pa@test.example', 1], ['b', 'pb@test.example', 2], ['sup', 'psup@test.example', 3]] as const) ck[k] = (await signIn(e, '10.8.0.' + n)).cookie;
  const g = await call((await R('chat/groups')).POST, X('sup', 'POST', '/api/chat/groups', { name: 'Push corporate', kind: 'all_corporate', posting: 'everyone' }));
  groupId = g.body.data.id;
  setPushSender(async (s, payload) => {
    if (failWith) throw Object.assign(new Error('gone'), { statusCode: failWith });
    sent.push({ endpoint: s.endpoint, payload: JSON.parse(payload) });
  });
});
beforeEach(() => { sent.length = 0; failWith = null; });

const post = async (who: string, body: string) => {
  const r = await call((await R('chat/groups/[id]/messages')).POST, X(who, 'POST', `/api/chat/groups/${groupId}/messages`, { body }), { id: groupId });
  await pushSettled();
  return r;
};

describe('push alerts', () => {
  it('accepts only real push services', () => {
    expect(isPushEndpoint('https://web.push.apple.com/abc')).toBe(true);
    expect(isPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(true);
    for (const bad of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'https://fcm.googleapis.com.evil.example/x', 'https://169.254.169.254/', 'https://localhost/x', 'https://evilpush.apple.com.example/x', 'nonsense']) expect(isPushEndpoint(bad)).toBe(false);
  });
  it('gives clients a public key and stores their device; staff and bad addresses are refused', async () => {
    const k = await call((await R('push')).GET, X('a', 'GET', '/api/push'));
    expect(k.status).toBe(200);
    expect(k.body.data.publicKey.length).toBeGreaterThan(80);
    expect(Object.keys(k.body.data)).toEqual(['publicKey']);
    const again = await call((await R('push')).GET, X('b', 'GET', '/api/push'));
    expect(again.body.data.publicKey).toBe(k.body.data.publicKey);
    expect((await subscribe('a', sub('a1'))).status).toBe(200);
    expect((await subscribe('a', sub('a1'))).status).toBe(200);
    expect((await subscribe('b', sub('b1'))).status).toBe(200);
    expect((await subscribe('a', { ...sub('x'), endpoint: 'https://internal.example/x' })).status).toBe(400);
    expect((await subscribe('sup', sub('s1'))).status).toBe(403);
    const n = await (await getDb()).q<{ n: number }>('select count(*)::int as n from push_subscriptions');
    expect(n[0].n).toBe(2);
  });
  it('alerts group members when G-Force posts, without the message text or group name', async () => {
    expect((await post('sup', 'Gate code changes on Friday')).status).toBe(201);
    expect(sent.map((s) => s.endpoint)).toEqual([sub('a1').endpoint]); // b is not corporate
    expect(JSON.stringify(sent[0].payload)).not.toMatch(/Gate code|Push corporate/);
  });
  it('does not alert anyone when a client writes', async () => {
    expect((await post('a', 'Thank you')).status).toBe(201);
    expect(sent).toEqual([]);
  });
  it('cannot remove another person\u2019s device', async () => {
    await call((await R('push')).DELETE, X('b', 'DELETE', '/api/push', { endpoint: sub('a1').endpoint }));
    await post('sup', 'still there');
    expect(sent.length).toBe(1);
  });
  it('still saves the message when the push service fails, and drops dead devices', async () => {
    failWith = 500;
    expect((await post('sup', 'one')).status).toBe(201);
    failWith = 410;
    expect((await post('sup', 'two')).status).toBe(201);
    failWith = null;
    await post('sup', 'three');
    expect(sent).toEqual([]);
  });
  it('alerts the client when staff answer their private question', async () => {
    await subscribe('b', sub('b1'));
    const t = await call((await R('support')).POST, X('b', 'POST', '/api/support', { body: 'Can a person help me?' }));
    expect(t.status).toBeLessThan(300);
    const th = (await (await getDb()).q<{ id: string }>('select id from support_threads where client_id = $1', [id.b]))[0];
    const { staffReply } = await import('@/server/services/support');
    const sup = (await (await getDb()).q<{ id: string }>(`select id from users where email = 'psup@test.example'`))[0];
    await staffReply({ userId: sup.id, role: 'supervisor' } as any, th.id, 'Yes, we can.', false, '10.8.2.1');
    await pushSettled();
    expect(sent.map((s) => s.payload.url)).toEqual(['/client-dashboard/ask']);
  });
  it('stops alerting a device once that person signs out', async () => {
    await subscribe('a', sub('a2'));
    expect((await call((await R('auth/logout')).POST, X('a', 'POST', '/api/auth/logout', {}))).status).toBe(200);
    await post('sup', 'after sign out');
    expect(sent).toEqual([]);
  });
});
