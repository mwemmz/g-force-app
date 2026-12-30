import { beforeAll, describe, expect, it } from 'vitest';
import { call, mkUser, req, signIn } from './helpers';
import { getDb } from '@/server/db';

const R = async (p: string) => await import('@/app/api/' + p + '/route');
const ck: Record<string, string> = {};
const id: Record<string, string> = {};
const X = (who: string, method: string, path: string, body?: unknown) => req(method, path, { cookie: ck[who], body, ip: '10.9.2.1' });
let bookingId = '', guardId = '', groupId = '', specialId = '';

beforeAll(async () => {
  const db = await getDb();
  const g = await db.q<{ id: string }>(`insert into guards (full_name, phone, site) values ('Check Guard', '+260970007777', 'Kabulonga Post') returning id`);
  guardId = g[0].id;
  id.g = await mkUser('guard', 'sg@test.example', { guardId });
  id.ci = await mkUser('client', 'si@test.example', { clientType: 'individual' });
  id.cc = await mkUser('client', 'sc@test.example', { clientType: 'corporate' });
  id.cc2 = await mkUser('client', 'sc2@test.example', { clientType: 'corporate' });
  id.op = await mkUser('operator', 'sop@test.example');
  id.sup = await mkUser('supervisor', 'ssup@test.example');
  let n = 0;
  for (const [k, e] of [['g', 'sg@test.example'], ['ci', 'si@test.example'], ['cc', 'sc@test.example'], ['cc2', 'sc2@test.example'], ['op', 'sop@test.example'], ['sup', 'ssup@test.example']]) ck[k] = (await signIn(e, '10.9.0.' + ++n)).cookie;
  const b = await db.q<{ id: string }>(`insert into bookings (client_id, status, services, site_name, site_address, start_date, end_date, guards_requested, assigned_guard_id)
    values ($1,'done','["static"]','Roma Home','Roma, Lusaka', current_date, current_date, 1, $2) returning id`, [id.ci, guardId]);
  bookingId = b[0].id;
});

describe('client directory', () => {
  it('only control-room staff can list clients', async () => {
    expect((await call((await R('clients')).GET, X('ci', 'GET', '/api/clients'))).status).toBe(403);
    expect((await call((await R('clients')).GET, X('g', 'GET', '/api/clients'))).status).toBe(403);
    const r = await call((await R('clients')).GET, X('op', 'GET', '/api/clients'));
    expect(r.status).toBe(200);
    expect(r.body.data.counts.total).toBeGreaterThanOrEqual(3);
  });
  it('filters by type and searches', async () => {
    const c = await call((await R('clients')).GET, X('op', 'GET', '/api/clients?type=corporate'));
    expect(c.body.data.items.every((x: any) => x.type === 'corporate')).toBe(true);
    const s = await call((await R('clients')).GET, X('op', 'GET', '/api/clients?q=si%40test'));
    expect(s.body.data.items.map((x: any) => x.email)).toEqual(['si@test.example']);
    expect((await call((await R('clients')).GET, X('op', 'GET', '/api/clients?type=bogus'))).status).toBe(400);
  });
  it('shows a client file and keeps staff notes private', async () => {
    const note = await call((await R('clients/[id]/notes')).POST, X('op', 'POST', `/api/clients/${id.ci}/notes`, { body: 'Prefers calls after 6pm' }), { id: id.ci });
    expect(note.status).toBe(201);
    const d = await call((await R('clients/[id]')).GET, X('sup', 'GET', `/api/clients/${id.ci}`), { id: id.ci });
    expect(d.body.data.notes[0].body).toBe('Prefers calls after 6pm');
    expect(d.body.data.bookings[0].siteName).toBe('Roma Home');
    expect((await call((await R('clients/[id]/notes')).POST, X('ci', 'POST', `/api/clients/${id.ci}/notes`, { body: 'x' }), { id: id.ci })).status).toBe(403);
    expect((await call((await R('clients/[id]')).GET, X('op', 'GET', `/api/clients/${id.op}`), { id: id.op })).status).toBe(404); // staff ids are not client files
  });
});

describe('guard check-ins', () => {
  it('a guard checks in, cannot check in twice, and checks out', async () => {
    const P = async (body: unknown) => call((await R('checkins')).POST, X('g', 'POST', '/api/checkins', body));
    expect((await P({ kind: 'out' })).status).toBe(409);
    expect((await P({ kind: 'in', lat: -15.4, lng: 28.3 })).status).toBe(201);
    expect((await P({ kind: 'in' })).status).toBe(409);
    const me = await call((await R('checkins/me')).GET, X('g', 'GET', '/api/checkins/me'));
    expect(me.body.data.checkedIn).toBe(true);
    expect((await P({ kind: 'out' })).status).toBe(201);
  });
  it('rejects bad input and outside roles', async () => {
    expect((await call((await R('checkins')).POST, X('g', 'POST', '/api/checkins', { kind: 'in', lat: 999 }))).status).toBe(400);
    expect((await call((await R('checkins')).POST, X('g', 'POST', '/api/checkins', { kind: 'in', extra: 1 }))).status).toBe(400);
    expect((await call((await R('checkins')).POST, X('ci', 'POST', '/api/checkins', { kind: 'in' }))).status).toBe(403);
  });
  it('staff see who is at their post; guards and clients cannot', async () => {
    const r = await call((await R('checkins')).GET, X('op', 'GET', '/api/checkins'));
    expect(r.status).toBe(200);
    expect(r.body.data.recent.map((x: any) => x.kind)).toEqual(['out', 'in']);
    expect(r.body.data.onSite.find((x: any) => x.guardId === guardId).state).toBe('out');
    expect((await call((await R('checkins')).GET, X('g', 'GET', '/api/checkins'))).status).toBe(403);
  });
});

describe('ratings', () => {
  it('a client rates a finished booking once, and only their own', async () => {
    const pend = await call((await R('ratings/pending')).GET, X('ci', 'GET', '/api/ratings/pending'));
    expect(pend.body.data[0].bookingId).toBe(bookingId);
    expect((await call((await R('ratings')).POST, X('cc', 'POST', '/api/ratings', { bookingId, stars: 5 }))).status).toBe(404);
    expect((await call((await R('ratings')).POST, X('ci', 'POST', '/api/ratings', { bookingId, stars: 6 }))).status).toBe(400);
    expect((await call((await R('ratings')).POST, X('ci', 'POST', '/api/ratings', { bookingId, stars: 4, comment: 'Polite and on time' }))).status).toBe(201);
    expect((await call((await R('ratings')).POST, X('ci', 'POST', '/api/ratings', { bookingId, stars: 5 }))).status).toBe(409);
  });
  it('staff see the scores; clients and guards cannot', async () => {
    const r = await call((await R('ratings')).GET, X('sup', 'GET', '/api/ratings'));
    expect(r.body.data.summary).toMatchObject({ count: 1, average: 4 });
    expect(r.body.data.byGuard[0]).toMatchObject({ guardName: 'Check Guard', average: 4 });
    expect(r.body.data.items[0].comment).toBe('Polite and on time');
    expect((await call((await R('ratings')).GET, X('ci', 'GET', '/api/ratings'))).status).toBe(403);
  });
  it('an unfinished booking cannot be rated', async () => {
    const db = await getDb();
    const b = await db.q<{ id: string }>(`insert into bookings (client_id, status, services, site_name, site_address, start_date, end_date, guards_requested)
      values ($1,'confirmed','["static"]','Open Site','Somewhere, Lusaka', current_date, current_date, 1) returning id`, [id.ci]);
    expect((await call((await R('ratings')).POST, X('ci', 'POST', '/api/ratings', { bookingId: b[0].id, stars: 3 }))).status).toBe(409);
  });
});

describe('client groups', () => {
  it('only a supervisor or admin makes groups', async () => {
    const mk = async (who: string, body: unknown) => call((await R('chat/groups')).POST, X(who, 'POST', '/api/chat/groups', body));
    expect((await mk('op', { name: 'Corporate', kind: 'all_corporate' })).status).toBe(403);
    expect((await mk('ci', { name: 'Mine', kind: 'all_clients' })).status).toBe(403);
    const g = await mk('sup', { name: 'Corporate clients', kind: 'all_corporate', description: 'Notices for companies' });
    expect(g.status).toBe(201);
    groupId = g.body.data.id;
    expect((await mk('sup', { name: 'corporate clients', kind: 'all_corporate' })).status).toBe(409);
    expect((await mk('sup', { name: 'Bad', kind: 'all_corporate', memberIds: [id.cc] })).status).toBe(400);
    const s = await mk('sup', { name: 'Kabulonga VIP', kind: 'special', posting: 'everyone', memberIds: [id.ci, id.cc] });
    specialId = s.body.data.id;
  });
  it('clients only see groups they belong to', async () => {
    const names = async (who: string) => (await call((await R('chat/groups')).GET, X(who, 'GET', '/api/chat/groups'))).body.data.map((g: any) => g.name).sort();
    expect(await names('cc')).toEqual(['Corporate clients', 'Kabulonga VIP']);
    expect(await names('cc2')).toEqual(['Corporate clients']);
    expect(await names('ci')).toEqual(['Kabulonga VIP']);
    expect((await names('op')).length).toBe(2);
    // not a member: the group looks like it does not exist
    expect((await call((await R('chat/groups/[id]')).GET, X('cc2', 'GET', `/api/chat/groups/${specialId}`), { id: specialId })).status).toBe(404);
    expect((await call((await R('chat/groups/[id]')).GET, X('ci', 'GET', `/api/chat/groups/${groupId}`), { id: groupId })).status).toBe(404);
  });
  it('announcement groups are read-only for clients; staff can post', async () => {
    const send = async (who: string, gid: string, body: string) => call((await R('chat/groups/[id]/messages')).POST, X(who, 'POST', `/api/chat/groups/${gid}/messages`, { body }), { id: gid });
    expect((await send('cc', groupId, 'Hello?')).status).toBe(403);
    expect((await send('op', groupId, 'Rates are unchanged for January.')).status).toBe(201);
    const view = await call((await R('chat/groups/[id]')).GET, X('cc', 'GET', `/api/chat/groups/${groupId}`), { id: groupId });
    expect(view.body.data.canPost).toBe(false);
    expect(view.body.data.messages[0]).toMatchObject({ body: 'Rates are unchanged for January.', sender: { name: 'G-Force', staff: true } });
  });
  it('in an open group clients talk, but never see each other\u2019s names', async () => {
    const send = async (who: string, body: string) => call((await R('chat/groups/[id]/messages')).POST, X(who, 'POST', `/api/chat/groups/${specialId}/messages`, { body }), { id: specialId });
    expect((await send('ci', 'Is the gate guard changing?')).status).toBe(201);
    expect((await send('cc2', 'hi')).status).toBe(404);
    const other = await call((await R('chat/groups/[id]')).GET, X('cc', 'GET', `/api/chat/groups/${specialId}`), { id: specialId });
    expect(other.body.data.messages[0].sender).toMatchObject({ name: 'Another member', mine: false });
    const staff = await call((await R('chat/groups/[id]')).GET, X('op', 'GET', `/api/chat/groups/${specialId}`), { id: specialId });
    expect(staff.body.data.messages[0].sender.name).toBe('Test client');
    expect(staff.body.data.members.length).toBe(2);
    expect((await call((await R('chat/groups/[id]/messages')).POST, X('ci', 'POST', `/api/chat/groups/${specialId}/messages`, { body: 'pin me', pinned: true }), { id: specialId })).status).toBe(403);
  });
  it('unread counts go down once a group is opened; staff can remove a message', async () => {
    const list = async (who: string) => (await call((await R('chat/groups')).GET, X(who, 'GET', '/api/chat/groups'))).body.data.find((g: any) => g.id === specialId);
    await call((await R('chat/groups/[id]/messages')).POST, X('ci', 'POST', `/api/chat/groups/${specialId}/messages`, { body: 'Anyone there?' }), { id: specialId });
    expect((await list('cc')).unread).toBe(1);
    await call((await R('chat/groups/[id]')).GET, X('cc', 'GET', `/api/chat/groups/${specialId}`), { id: specialId });
    expect((await list('cc')).unread).toBe(0);
    const v = await call((await R('chat/groups/[id]')).GET, X('op', 'GET', `/api/chat/groups/${specialId}`), { id: specialId });
    const mid = v.body.data.messages[0].id;
    expect((await call((await R('chat/groups/[id]/messages/[mid]')).DELETE, X('op', 'DELETE', `/api/chat/groups/${specialId}/messages/${mid}`), { id: specialId, mid })).status).toBe(403);
    expect((await call((await R('chat/groups/[id]/messages/[mid]')).DELETE, X('sup', 'DELETE', `/api/chat/groups/${specialId}/messages/${mid}`), { id: specialId, mid })).status).toBe(200);
  });
  it('members can be added and removed from special groups only', async () => {
    const patch = async (gid: string, body: unknown) => call((await R('chat/groups/[id]')).PATCH, X('sup', 'PATCH', `/api/chat/groups/${gid}`, body), { id: gid });
    expect((await patch(groupId, { addMembers: [id.ci] })).status).toBe(400);
    expect((await patch(specialId, { addMembers: [id.cc2], removeMembers: [id.ci] })).status).toBe(200);
    const mine = await call((await R('chat/groups')).GET, X('ci', 'GET', '/api/chat/groups'));
    expect(mine.body.data.length).toBe(0);
    expect((await patch(specialId, { archived: true })).status).toBe(200);
    const cc = await call((await R('chat/groups')).GET, X('cc2', 'GET', '/api/chat/groups'));
    expect(cc.body.data.map((g: any) => g.name)).toEqual(['Corporate clients']);
  });
});

describe('notifications and settings', () => {
  it('staff get a feed that clears when seen; others cannot read it', async () => {
    const f = await call((await R('notifications')).GET, X('op', 'GET', '/api/notifications'));
    expect(f.status).toBe(200);
    expect(f.body.data.items.some((i: any) => i.title.includes('rating'))).toBe(true);
    expect(f.body.data.unread).toBeGreaterThan(0);
    expect((await call((await R('notifications/seen')).POST, X('op', 'POST', '/api/notifications/seen', {}))).status).toBe(200);
    expect((await call((await R('notifications')).GET, X('op', 'GET', '/api/notifications'))).body.data.unread).toBe(0);
    expect((await call((await R('notifications')).GET, X('ci', 'GET', '/api/notifications'))).status).toBe(403);
    const b = await call((await R('ops/badges')).GET, X('op', 'GET', '/api/ops/badges'));
    expect(b.body.data).toHaveProperty('pendingBookings');
  });
  it('the settings view never returns secrets', async () => {
    const r = await call((await R('settings')).GET, X('op', 'GET', '/api/settings'));
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.body.data)).not.toMatch(/secret|password|key/i);
    expect((await call((await R('settings')).GET, X('ci', 'GET', '/api/settings'))).status).toBe(403);
  });
});
