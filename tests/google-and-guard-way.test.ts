import { beforeAll, describe, expect, it } from 'vitest';
import { call, mkUser, req, signIn } from './helpers';
import { getDb } from '@/server/db';
import { readGoogleRoute, remaining } from '@/server/routing';

const R = async (p: string) => import(`@/app/api/${p}/route`);
const cookies: Record<string, string> = {};
let alertId = '';
const post = async (who: string, path: string, body: object, params: Record<string, string> = {}) =>
  call((await R(path)).POST, req('POST', '/api/x', { cookie: cookies[who], body }), params);
const get = async (who: string, path: string) => call((await R(path)).GET, req('GET', '/api/x', { cookie: cookies[who] }), {});

describe('Google routes', () => {
  const reply = { routes: [{ distanceMeters: 2000, duration: '300s', polyline: { geoJsonLinestring: { coordinates: [[28.30, -15.40], [28.31, -15.40], [28.32, -15.40]] } } }] };
  it('reads a good reply and refuses a broken one', () => {
    expect(readGoogleRoute(reply)).toMatchObject({ distanceM: 2000, durationS: 300, source: 'google', points: [[-15.4, 28.3], [-15.4, 28.31], [-15.4, 28.32]] });
    for (const bad of [{}, { routes: [] }, { routes: [{ ...reply.routes[0], duration: 'soon' }] }]) expect(readGoogleRoute(bad)).toBeNull();
  });
  it('shortens the route as the guard moves along it, and gives up when they leave it', () => {
    const r = readGoogleRoute(reply)!;
    const left = remaining(r, { lat: -15.4, lng: 28.31 })!;
    expect(left.distanceM).toBeGreaterThan(900);
    expect(left.distanceM).toBeLessThan(1100);
    expect(remaining(r, { lat: -15.41, lng: 28.31 })).toBeNull();
  });
});

describe('the guard on the way', () => {
  beforeAll(async () => {
    const db = await getDb();
    const guard = (await db.q<{ id: string }>(`insert into guards (full_name, phone, role) values ('Way Guard','+260970000301','patrol') returning id`))[0].id;
    const other = (await db.q<{ id: string }>(`insert into guards (full_name, phone, role) values ('Other Guard','+260970000302','patrol') returning id`))[0].id;
    let ip = 1;
    for (const [n, role, guardId] of [['wc', 'client'], ['wop', 'operator'], ['wg', 'guard', guard], ['wg2', 'guard', other]] as const) {
      await mkUser(role, `${n}@test.example`, { guardId });
      cookies[n] = (await signIn(`${n}@test.example`, `10.11.0.${ip++}`)).cookie;
    }
    alertId = (await post('wc', 'alerts', { type: 'panic', lat: -15.41, lng: 28.32 })).body.data.id;
    await post('wop', 'alerts/[id]/transition', { action: 'dispatch', guardId: guard }, { id: alertId });
  });
  const arrivals = async () => (await (await getDb()).q(`select 1 from audit_log where action = 'alert.arrived' and entity_id = $1`, [alertId])).length;

  it('gives only the sent guard a way there', async () => {
    await post('wg', 'guard/location', { lat: -15.40, lng: 28.31, accuracy: 10 });
    expect((await get('wg', 'guard/route')).body.data.route.points.length).toBeGreaterThan(1);
    expect((await get('wg2', 'guard/route')).body.data.route).toBeNull();
    expect((await get('wc', 'guard/route')).status).toBe(403);
  });
  it('records arrival once, and only from the guard who was sent', async () => {
    expect((await post('wg2', 'guard/arrived', {})).status).toBe(409);
    expect((await post('wc', 'guard/arrived', {})).status).toBe(403);
    expect((await post('wg', 'guard/arrived', {})).status).toBe(200);
    expect((await post('wg', 'guard/arrived', {})).status).toBe(200);
    expect(await arrivals()).toBe(1);
    expect((await get('wg', 'guard/location')).body.data.job.arrived).toBe(true);
  });
});
