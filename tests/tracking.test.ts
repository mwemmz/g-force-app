import { beforeAll, describe, expect, it } from 'vitest';
import { call, mkUser, req, signIn } from './helpers';
import { getDb } from '@/server/db';

const R = async (p: string) => import(`@/app/api/${p}/route`);
const cookies: Record<string, string> = {};
const guards: string[] = [];
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lusaka' }).format(new Date());
const inDays = (n: number) => new Date(Date.parse(day) + n * 86400_000).toISOString().slice(0, 10);
const guardJobBody = { services: ['guard'], siteName: 'Plot 5 Leopards Hill', siteAddress: 'Plot 5 Leopards Hill Road', startDate: inDays(3), startTime: '18:00', durationHours: 12, guardsRequested: 2, siteLat: -15.43, siteLng: 28.34 };

async function post(cookie: string, path: string, body: object, params: Record<string, string> = {}) {
  return call((await R(path)).POST, req('POST', '/api/x', { cookie, body }), params);
}
async function get(cookie: string, path: string, params: Record<string, string> = {}) {
  return call((await R(path)).GET, req('GET', '/api/x', { cookie }), params);
}
const move = (who: string) => post(cookies[who], 'guard/location', { lat: -15.41, lng: 28.31, accuracy: 10 });
const tracking = async (who: string) => (await get(cookies[who], 'tracking')).body.data;

beforeAll(async () => {
  const db = await getDb();
  for (let i = 0; i < 3; i++) guards.push((await db.q<{ id: string }>(`insert into guards (full_name, phone, role) values ($1,$2,'patrol') returning id`, [`Track Guard ${i}`, `+26097000020${i}`]))[0].id);
  const users: [string, 'client' | 'operator' | 'guard', string?][] = [['ta', 'client'], ['tb', 'client'], ['top', 'operator'], ['tg0', 'guard', guards[0]], ['tg1', 'guard', guards[1]]];
  let ip = 1;
  for (const [n, role, guardId] of users) {
    await mkUser(role, `${n}@test.example`, { guardId });
    cookies[n] = (await signIn(`${n}@test.example`, `10.7.0.${ip++}`)).cookie;
  }
});

describe('guard bookings', () => {
  it('validates the guard request on the server', async () => {
    const bad = [
      { guardsRequested: 0 }, { guardsRequested: 1.5 }, { startTime: undefined }, { startTime: '25:00' }, { durationHours: undefined },
      { durationHours: 0 }, { durationHours: 721 }, { startDate: inDays(-2) }, { startDate: '2027-02-30' }, { services: ['guard', 'cctv'] }, { siteAddress: 'x' }, { endDate: inDays(5) },
    ];
    for (const change of bad) expect((await post(cookies.ta, 'bookings', { ...guardJobBody, ...change })).status, JSON.stringify(change)).toBe(400);
  });
  it('saves it, works out the end date, and needs exactly that many guards', async () => {
    const r = await post(cookies.ta, 'bookings', guardJobBody);
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({ guardsRequested: 2, startTime: '18:00', durationHours: 12, startDate: inDays(3), endDate: inDays(4) });
    const id = r.body.data.id;
    const go = (body: object) => post(cookies.top, 'bookings/[id]/transition', body, { id });
    await go({ action: 'confirm' });
    expect((await go({ action: 'assign', guardId: guards[0] })).status).toBe(400);
    expect((await go({ action: 'assign', guardIds: [guards[0], guards[0]] })).status).toBe(400);
    expect((await go({ action: 'assign', guardIds: guards })).status).toBe(400);
    const a = await go({ action: 'assign', guardIds: [guards[0], guards[1]] });
    expect(a.body.data.guards.map((g: { name: string }) => g.name).sort()).toEqual(['Track Guard 0', 'Track Guard 1']);
  });
});

describe('who can see where a guard is', () => {
  it('stores nothing for a guard whose booking has not started, and shows the client no position', async () => {
    expect((await move('tg0')).body.data.sharing).toBe(false);
    const t = await tracking('ta');
    expect(t.guards).toHaveLength(2);
    expect(t.guards.every((g: any) => g.position === null && g.hidden === 'not_started')).toBe(true);
    expect((await tracking('tb')).guards).toHaveLength(0);
  });
  it('shares during the emergency with that client only, then stops', async () => {
    const alert = (await post(cookies.tb, 'alerts', { type: 'panic', lat: -15.42, lng: 28.33 })).body.data;
    const go = (body: object) => post(cookies.top, 'alerts/[id]/transition', body, { id: alert.id });
    expect((await go({ action: 'dispatch', guardId: guards[0] })).status).toBe(200);
    expect((await tracking('tb')).guards[0]).toMatchObject({ name: 'Track Guard 0', position: null, hidden: 'no_signal' });
    expect((await move('tg0')).body.data.sharing).toBe(true);
    const mine = (await tracking('tb')).guards[0];
    expect(mine.position).toMatchObject({ lat: -15.41, lng: 28.31, live: true });
    expect(mine.route.approximate).toBe(true);
    expect(mine.route.durationS).toBeGreaterThan(0);
    // Client A books the same guard for later, and must not learn that they are at client B's.
    expect((await tracking('ta')).guards.every((g: any) => g.position === null)).toBe(true);
    const staff = (await get(cookies.top, 'tracking/alert/[id]', { id: alert.id })).body.data;
    expect(staff.guard.position.live).toBe(true);
    expect(staff.available.some((g: any) => g.id === guards[0])).toBe(false);
    await go({ action: 'resolve' });
    expect((await tracking('tb')).guards).toHaveLength(0);
    expect((await move('tg0')).body.data.sharing).toBe(false);
    expect(await (await getDb()).q('select 1 from guard_locations where guard_id = $1', [guards[0]])).toHaveLength(0);
  });
  it('hides a position from one client while the guard answers another, even with an active booking', async () => {
    const db = await getDb();
    await db.q(`update bookings set status = 'in_progress' where client_id = (select id from users where email = 'ta@test.example')`);
    await move('tg1');
    expect((await tracking('ta')).guards.find((g: any) => g.name === 'Track Guard 1').position).not.toBeNull();
    const alert = (await post(cookies.tb, 'alerts', { type: 'fire' })).body.data;
    await post(cookies.top, 'alerts/[id]/transition', { action: 'dispatch', guardId: guards[1] }, { id: alert.id });
    await move('tg1');
    expect((await tracking('ta')).guards.find((g: any) => g.name === 'Track Guard 1')).toMatchObject({ position: null, hidden: 'other_call', route: null });
    expect((await tracking('tb')).guards[0].destination).toBeNull();
    await post(cookies.top, 'alerts/[id]/transition', { action: 'resolve' }, { id: alert.id });
  });
  it('stops showing an old position as live, then drops it', async () => {
    const db = await getDb();
    const find = async () => (await tracking('ta')).guards.find((g: any) => g.name === 'Track Guard 1');
    await move('tg1');
    await db.q(`update guard_locations set at = now() - interval '3 minutes'`);
    expect(await find()).toMatchObject({ position: { live: false }, route: null });
    await db.q(`update guard_locations set at = now() - interval '20 minutes'`);
    expect(await find()).toMatchObject({ position: null, hidden: 'no_signal' });
  });
  it('keeps the other roles out', async () => {
    expect((await move('ta')).status).toBe(403);
    expect((await get(cookies.tg0, 'tracking')).status).toBe(403);
    expect((await get(cookies.ta, 'tracking/alert/[id]', { id: guards[0] })).status).toBe(403);
    expect((await get(cookies.top, 'tracking')).status).toBe(403);
    expect((await get('', 'tracking')).status).toBe(401);
  });
});

describe('the control-room map and the route to an emergency', () => {
  const look = async (id: string, from?: string) => call((await R('tracking/alert/[id]')).GET, req('GET', `/api/x${from ? `?from=${from}` : ''}`, { cookie: cookies.top }), { id });
  const raise = async () => (await post(cookies.tb, 'alerts', { type: 'panic', lat: -15.42, lng: 28.33 })).body.data.id as string;
  const resolve = (id: string) => post(cookies.top, 'alerts/[id]/transition', { action: 'false_alarm' }, { id });

  it('draws a route before anyone is dispatched: nearest free guard, or the one the operator picks', async () => {
    const db = await getDb();
    await db.q(`insert into guard_checkins (guard_id, user_id, kind, lat, lng) select $1, id, 'in', -15.421, 28.331 from users where email = 'tg0@test.example'`, [guards[0]]);
    await db.q(`insert into guard_checkins (guard_id, user_id, kind, lat, lng) select $1, id, 'in', -15.50, 28.40 from users where email = 'tg1@test.example'`, [guards[1]]);
    const id = await raise();
    const first = (await look(id)).body.data;
    expect(first.origin).toMatchObject({ kind: 'nearest', name: 'Track Guard 0' });
    expect(first.route.points[0]).toEqual([-15.421, 28.331]);
    expect(first.route.points.at(-1)).toEqual([-15.42, 28.33]);
    expect((await look(id, guards[1])).body.data.origin).toMatchObject({ kind: 'chosen', name: 'Track Guard 1' });
    expect((await look(id, 'not-a-uuid')).status).toBe(400);
    await post(cookies.top, 'alerts/[id]/transition', { action: 'acknowledge' }, { id });
    await post(cookies.top, 'alerts/[id]/transition', { action: 'dispatch', guardId: guards[1] }, { id });
    expect((await look(id, guards[0])).body.data.origin).toMatchObject({ kind: 'assigned', name: 'Track Guard 1' });
    await post(cookies.top, 'alerts/[id]/transition', { action: 'resolve' }, { id });
    const closed = (await look(id)).body.data;
    expect(closed.route).toBeNull();
    expect(closed.available).toHaveLength(0);
  });
  it('gives the fleet to staff only', async () => {
    const fleet = (await get(cookies.top, 'tracking/fleet')).body.data;
    expect(fleet.guards.find((g: any) => g.id === guards[0])).toMatchObject({ source: 'checkin', position: { lat: -15.421, lng: 28.331 } });
    expect((await get(cookies.ta, 'tracking/fleet')).status).toBe(403);
    expect((await get(cookies.tg0, 'tracking/fleet')).status).toBe(403);
    expect((await get('', 'tracking/fleet')).status).toBe(401);
  });
  it('has no route when the client sent no location', async () => {
    const id = (await post(cookies.ta, 'alerts', { type: 'panic' })).body.data.id;
    const d = (await look(id)).body.data;
    expect(d.route).toBeNull();
    expect(d.origin).toBeNull();
    await resolve(id);
  });
});
