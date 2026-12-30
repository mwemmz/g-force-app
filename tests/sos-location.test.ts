import { beforeAll, describe, expect, it } from 'vitest';
import { call, mkUser, req, signIn } from './helpers';
import { getDb } from '@/server/db';

const R = async (p: string) => import(`@/app/api/${p}/route`);
const cookies: Record<string, string> = {};
let id = '';
const post = async (who: string, path: string, body: object, params: Record<string, string> = {}) =>
  call((await R(path)).POST, req('POST', '/api/x', { cookie: cookies[who], body }), params);
const locate = (who: string, lat = -15.4, lng = 28.3, alert = id) => post(who, 'alerts/[id]/location', { lat, lng }, { id: alert });
const saved = async () => (await (await getDb()).q<{ lat: number | null }>('select lat from alerts where id = $1', [id]))[0].lat;

beforeAll(async () => {
  let ip = 1;
  for (const [n, role] of [['la', 'client'], ['lb', 'client'], ['lop', 'operator']] as const) {
    await mkUser(role, `${n}@test.example`);
    cookies[n] = (await signIn(`${n}@test.example`, `10.9.0.${ip++}`)).cookie;
  }
  id = (await post('la', 'alerts', { type: 'panic' })).body.data.id;
});

describe('adding a location to an alert that went without one', () => {
  it('refuses another client, staff, and bad coordinates', async () => {
    expect((await locate('lb')).status).toBe(404);
    expect((await locate('lop')).status).toBe(403);
    expect((await locate('la', 200, 28.3)).status).toBe(400);
    expect(await saved()).toBeNull();
  });
  it('saves it for the owner once, and never moves it afterwards', async () => {
    expect((await locate('la')).body.data.saved).toBe(true);
    expect((await locate('la', -12, 28)).body.data.saved).toBe(false);
    expect(await saved()).toBeCloseTo(-15.4);
  });
});
