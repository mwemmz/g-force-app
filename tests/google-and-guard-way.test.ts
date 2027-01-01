import { beforeAll, describe, expect, it } from 'vitest';
import { call, mkUser, req, signIn } from './helpers';
import { getDb } from '@/server/db';
import { googleBody, readGoogleRoutes, remaining } from '@/server/routing';

const R = async (p: string) => import(`@/app/api/${p}/route`);
const cookies: Record<string, string> = {};
let alertId = '';
const post = async (who: string, path: string, body: object, params: Record<string, string> = {}) =>
  call((await R(path)).POST, req('POST', '/api/x', { cookie: cookies[who], body }), params);
const get = async (who: string, path: string) => call((await R(path)).GET, req('GET', '/api/x', { cookie: cookies[who] }), {});

describe('Google routes', () => {
  const reply = { routes: [{ distanceMeters: 2000, duration: '300s', polyline: { geoJsonLinestring: { coordinates: [[28.30, -15.40], [28.31, -15.40], [28.32, -15.40]] } } }] };
  it('reads a good reply and refuses a broken one', () => {
    expect(readGoogleRoutes(reply)[0]).toMatchObject({ distanceM: 2000, durationS: 300, source: 'google', points: [[-15.4, 28.3], [-15.4, 28.31], [-15.4, 28.32]] });
    for (const bad of [{}, { routes: [] }, { routes: [{ ...reply.routes[0], duration: 'soon' }] }]) expect(readGoogleRoutes(bad)).toEqual([]);
  });
  it('asks for other routes only by car with no stops, and for traffic only by car', () => {
    const a = { lat: -15.4, lng: 28.3 }, b = { lat: -15.41, lng: 28.32 };
    expect(googleBody(a, b, {}, true)).toMatchObject({ travelMode: 'DRIVE', routingPreference: 'TRAFFIC_AWARE', computeAlternativeRoutes: true });
    const stopped = googleBody(a, b, { stops: [a] }, true);
    expect(stopped).toHaveProperty('intermediates');
    expect(stopped).not.toHaveProperty('computeAlternativeRoutes');
    expect(googleBody(a, b, { walk: true })).not.toHaveProperty('routingPreference');
    expect(googleBody(a, b)).not.toHaveProperty('computeAlternativeRoutes');
    expect(readGoogleRoutes({ routes: Array(5).fill(reply.routes[0]) })).toHaveLength(3);
  });
  it('reads the turns and moves them along with the guard', () => {
    const turn = (lng: number, text: string) => ({ startLocation: { latLng: { latitude: -15.4, longitude: lng } }, navigationInstruction: { maneuver: 'TURN_LEFT', instructions: text } });
    const [r] = readGoogleRoutes({ routes: [{ ...reply.routes[0], legs: [{ steps: [turn(28.30, 'Head east'), turn(28.31, 'Turn left'), { bad: true }, turn(28.32, 'Arrive')] }] }] });
    expect(r.steps!.map((s) => [s.at, s.text])).toEqual([[0, 'Head east'], [1, 'Turn left'], [2, 'Arrive']]);
    expect(remaining(r, { lat: -15.4, lng: 28.31 })!.steps!.map((s) => [s.at, s.text])).toEqual([[1, 'Arrive']]);
  });
  it('shortens the route as the guard moves along it, and gives up when they leave it', () => {
    const r = readGoogleRoutes(reply)[0];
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
    expect((await post('wg', 'guard/route', {})).body.data.routes[0].points.length).toBeGreaterThan(1);
    expect((await post('wg2', 'guard/route', {})).body.data.routes).toEqual([]);
    expect((await post('wc', 'guard/route', {})).status).toBe(403);
    const spot = { lat: -15.4, lng: 28.3 };
    for (const bad of [{ stops: [spot, spot, spot, spot] }, { stops: [{ lat: 200, lng: 0 }] }, { to: spot }]) {
      expect((await post('wg', 'guard/route', bad)).status).toBe(400);
    }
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
