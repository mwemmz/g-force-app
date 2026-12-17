import { beforeAll, describe, expect, it, vi } from 'vitest';
import { call, mkUser, req, signIn } from './helpers';
import { getDb } from '@/server/db';

// The assistant is replaced by a stub so these tests never call an outside service.
let modelReply: string | null = null;
let modelSaw = '';
vi.mock('@/server/llm', () => ({ askModel: async (system: string) => { modelSaw = system; return modelReply; } }));

const R = async (p: string) => await import('@/app/api/' + p + '/route');
const ck: Record<string, string> = {};
let threadA = '';

beforeAll(async () => {
  await mkUser('client', 'sa@test.example');
  await mkUser('client', 'sb@test.example');
  await mkUser('operator', 'sop@test.example');
  let n = 0;
  for (const [k, e] of [['a', 'sa@test.example'], ['b', 'sb@test.example'], ['op', 'sop@test.example']]) ck[k] = (await signIn(e, '10.7.0.' + ++n)).cookie;
});

const send = async (who: string, body: unknown, ip = '10.7.1.1') => call((await R('support')).POST, req('POST', '/api/support', { body, cookie: ck[who], ip }));

describe('client chat', () => {
  it('answers from the assistant when it can, and sends only this client\'s own bookings as context', async () => {
    modelReply = 'You can request a guard from the Bookings screen.';
    const r = await send('a', { body: 'How do I request a guard?' });
    expect(r.status).toBe(200);
    const last = r.body.data.messages.at(-1);
    expect(last.sender).toBe('assistant'); expect(last.body).toContain('Bookings');
    expect(r.body.data.status).toBe('open');
    expect(modelSaw).not.toMatch(/\+?\d{9,}/); // no phone numbers in the prompt
  });
  it('hands over to a person when the assistant says it does not know, or is off, or returns a link', async () => {
    for (const out of ['HANDOFF', null, 'Visit https://evil.example now']) {
      modelReply = out;
      const r = await send('a', { body: 'Where do I find the rota template?' });
      expect(r.body.data.messages.at(-1).body).toContain('within 24 hours');
      expect(r.body.data.status).toBe('needs_staff');
      expect(r.body.data.dueAt).toBeTruthy();
    }
  });
  it('never asks the model about emergencies or money, and points to the Emergency button', async () => {
    modelSaw = 'untouched'; modelReply = 'Sure, a refund is fine.';
    const e = await send('b', { body: 'Someone is breaking in, help me' }, '10.7.1.2');
    expect(e.body.data.messages.at(-1).body).toContain('Emergency button');
    const m = await send('b', { body: 'Can I get a refund on my invoice?' }, '10.7.1.2');
    expect(m.body.data.messages.at(-1).body).toContain('within 24 hours');
    expect(modelSaw).toBe('untouched');
  });
  it('rejects unknown keys, empty and oversized messages', async () => {
    expect((await send('a', { body: 'hi', role: 'staff' })).status).toBe(400);
    expect((await send('a', { body: '   ' })).status).toBe(400);
    expect((await send('a', { body: 'x'.repeat(801) })).status).toBe(400);
  });
  it('limits how fast one client can send', async () => {
    modelReply = 'ok';
    await mkUser('client', 'sc@test.example'); ck.c = (await signIn('sc@test.example', '10.7.0.9')).cookie;
    let last = 0;
    for (let i = 0; i < 10; i++) last = (await send('c', { body: 'question ' + i }, '10.7.1.3')).status;
    expect(last).toBe(429);
  });
  it('blocks cross-site posts and signed-out calls', async () => {
    const post = (await R('support')).POST;
    expect((await call(post, req('POST', '/api/support', { body: { body: 'hi' }, cookie: ck.a, origin: 'https://evil.example' }))).status).toBe(403);
    expect((await call(post, req('POST', '/api/support', { body: { body: 'hi' } }))).status).toBe(401);
  });
});

describe('staff inbox', () => {
  it('keeps clients out of the staff routes and staff out of the client chat', async () => {
    expect((await call((await R('support/threads')).GET, req('GET', '/api/support/threads', { cookie: ck.a }))).status).toBe(403);
    expect((await call((await R('support')).GET, req('GET', '/api/support', { cookie: ck.op }))).status).toBe(403);
  });
  it('lists waiting questions, lets staff reply, and the client sees the reply', async () => {
    const list = await call((await R('support/threads')).GET, req('GET', '/api/support/threads?status=needs_staff', { cookie: ck.op }));
    expect(list.status).toBe(200);
    expect(list.body.data.length).toBeGreaterThanOrEqual(2);
    threadA = list.body.data.find((t: any) => t.client.name === 'Test client' && t.lastQuestion)?.id ?? list.body.data[0].id;
    const id = (await (await getDb()).q<{ id: string }>(`select t.id from support_threads t join users u on u.id = t.client_id where u.email = 'sa@test.example'`))[0].id;
    const rep = await call((await R('support/threads/[id]')).POST, req('POST', '/api/support/threads/' + id, { cookie: ck.op, body: { body: 'We will extend it. Thanks.' } }), { id });
    expect(rep.status).toBe(200); expect(rep.body.data.status).toBe('answered');
    const mine = await call((await R('support')).GET, req('GET', '/api/support', { cookie: ck.a }));
    expect(mine.body.data.messages.at(-1)).toMatchObject({ sender: 'staff', body: 'We will extend it. Thanks.' });
  });
  it('never shows one client the other\'s messages', async () => {
    const b = await call((await R('support')).GET, req('GET', '/api/support', { cookie: ck.b }));
    expect(JSON.stringify(b.body)).not.toContain('extend it');
  });
  it('rejects a bad thread id and unknown reply keys', async () => {
    const post = (await R('support/threads/[id]')).POST;
    expect((await call(post, req('POST', '/api/support/threads/not-a-uuid', { cookie: ck.op, body: { body: 'x' } }), { id: 'not-a-uuid' })).status).toBe(400);
    const id = (await (await getDb()).q<{ id: string }>(`select id from support_threads limit 1`))[0].id;
    expect((await call(post, req('POST', '/api/support/threads/' + id, { cookie: ck.op, body: { body: 'x', staff: true } }), { id })).status).toBe(400);
  });
  it('writes no message text into the audit log', async () => {
    const rows = await (await getDb()).q<{ meta: unknown }>(`select meta from audit_log where action like 'support.%'`);
    expect(rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(rows)).not.toContain('refund');
  });
});
