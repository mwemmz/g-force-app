import 'server-only';
import { env } from './env';

// Route between two points. Only the two coordinates are ever sent to the routing service: no names, ids or addresses.
export type Point = { lat: number; lng: number };
/** A turn on the way: `at` is the point of the route where it happens. */
export type Step = { at: number; text: string; maneuver: string };
export type Route = { points: [number, number][]; distanceM: number; durationS: number; approximate: boolean; source?: 'google'; steps?: Step[] };

export function metres(a: Point, b: Point): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 12_742_000 * Math.asin(Math.sqrt(h));
}

// No router: a straight line, and a time guessed from 25 km/h over a road about 1.3 times as long. Always labelled as rough.
const rough = (a: Point, b: Point): Route => {
  const d = metres(a, b);
  return { points: [[a.lat, a.lng], [b.lat, b.lng]], distanceM: Math.round(d), durationS: Math.round((d * 1.3) / (25 / 3.6)), approximate: true };
};

const cache = new Map<string, { at: number; route: Route }>();
let calls: number[] = [];
function mayCall(now: number) {
  calls = calls.filter((t) => now - t < 60_000);
  if (calls.length >= 30) return false;
  calls.push(now);
  return true;
}

export type Trip = { walk?: boolean; stops?: Point[] };

/** The written turns of a route, each tied to the nearest point of its line. */
function readSteps(legs: any, points: [number, number][]): Step[] {
  const steps: Step[] = [];
  let from = 0;
  for (const s of (Array.isArray(legs) ? legs : []).flatMap((l: any) => (Array.isArray(l?.steps) ? l.steps : [])).slice(0, 400)) {
    const text = s?.navigationInstruction?.instructions;
    const lat = s?.startLocation?.latLng?.latitude, lng = s?.startLocation?.latLng?.longitude;
    if (typeof text !== 'string' || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    // Turns come in order, so each is looked for from the one before.
    let best = from, gap = Infinity;
    for (let i = from; i < points.length; i++) {
      const d = metres({ lat, lng }, { lat: points[i][0], lng: points[i][1] });
      if (d < gap) { gap = d; best = i; }
    }
    from = best;
    steps.push({ at: best, text: text.slice(0, 200), maneuver: String(s.navigationInstruction.maneuver ?? '') });
  }
  return steps;
}

/** Google's reply, checked before any of it is used. The first route is the recommended one. */
export function readGoogleRoutes(j: any): Route[] {
  const list: any[] = Array.isArray(j?.routes) ? j.routes.slice(0, 3) : [];
  return list.flatMap((r): Route[] => {
    const line = r?.polyline?.geoJsonLinestring?.coordinates;
    const seconds = Number.parseFloat(r?.duration);
    if (!Array.isArray(line) || line.length < 2 || line.length > 20_000 || !Number.isFinite(r?.distanceMeters) || !Number.isFinite(seconds)) return [];
    const points = line.map((c: number[]) => [Number(c[1]), Number(c[0])] as [number, number]);
    if (points.some((p) => !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) return [];
    return [{ points, distanceM: Math.round(r.distanceMeters), durationS: Math.round(seconds), approximate: false, source: 'google', steps: readSteps(r.legs, points) }];
  });
}

/** What Google is asked. It takes no traffic setting for walking, and offers no other routes when there are stops. */
export function googleBody(a: Point, b: Point, { walk = false, stops = [] }: Trip = {}, choices = false) {
  const at = (p: Point) => ({ location: { latLng: { latitude: p.lat, longitude: p.lng } } });
  return {
    origin: at(a), destination: at(b), polylineEncoding: 'GEO_JSON_LINESTRING',
    ...(walk ? { travelMode: 'WALK' } : { travelMode: 'DRIVE', routingPreference: 'TRAFFIC_AWARE' }),
    ...(stops.length ? { intermediates: stops.map(at) } : choices ? { computeAlternativeRoutes: true } : {}),
  };
}

async function fromGoogle(a: Point, b: Point, key: string, trip: Trip = {}, choices = false): Promise<Route[]> {
  const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration,routes.polyline.geoJsonLinestring,routes.legs.steps.navigationInstruction,routes.legs.steps.startLocation' },
    body: JSON.stringify(googleBody(a, b, trip, choices)),
    signal: AbortSignal.timeout(4000), cache: 'no-store',
  });
  if (!res.ok) throw new Error(`routing ${res.status}`);
  return readGoogleRoutes(await res.json());
}

/**
 * What is left of a road route from where the guard is now, or null when they have left it. A moving guard then
 * does not need a new (paid for) route every few seconds.
 */
export function remaining(route: Route, from: Point): Route | null {
  let best = 0, gap = Infinity;
  route.points.forEach(([lat, lng], i) => { const d = metres(from, { lat, lng }); if (d < gap) { gap = d; best = i; } });
  if (gap > 120) return null;
  const points: [number, number][] = [[from.lat, from.lng], ...route.points.slice(best + 1)];
  if (points.length < 2) points.push(route.points[route.points.length - 1]);
  const along = (list: [number, number][]) => list.slice(1).reduce((sum, [lat, lng], i) => sum + metres({ lat: list[i][0], lng: list[i][1] }, { lat, lng }), 0);
  const share = Math.min(1, along(points) / Math.max(1, along(route.points)));
  return { ...route, points, steps: route.steps?.map((s) => ({ ...s, at: s.at - best })).filter((s) => s.at > 0), distanceM: Math.round(route.distanceM * share), durationS: Math.round(route.durationS * share) };
}

async function fromService(a: Point, b: Point): Promise<Route | null> {
  const { googleKey, orsKey, osrmUrl } = env.routing;
  if (googleKey) return (await fromGoogle(a, b, googleKey))[0] ?? null;
  if (!orsKey && !osrmUrl) return null;
  const url = orsKey
    ? `https://api.heigit.org/openrouteservice/v2/directions/driving-car?start=${a.lng},${a.lat}&end=${b.lng},${b.lat}`
    : `${osrmUrl}/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=full&geometries=geojson`;
  const res = await fetch(url, { headers: orsKey ? { Authorization: orsKey } : undefined, signal: AbortSignal.timeout(4000), cache: 'no-store' });
  if (!res.ok) throw new Error(`routing ${res.status}`);
  const j = await res.json();
  const line = orsKey ? j?.features?.[0]?.geometry?.coordinates : j?.routes?.[0]?.geometry?.coordinates;
  const sum = orsKey ? j?.features?.[0]?.properties?.summary : j?.routes?.[0];
  if (!Array.isArray(line) || line.length < 2 || line.length > 20_000 || !Number.isFinite(sum?.distance) || !Number.isFinite(sum?.duration)) return null;
  const points = line.map((c: number[]) => [Number(c[1]), Number(c[0])] as [number, number]);
  if (points.some((p) => !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) return null;
  return { points, distanceM: Math.round(sum.distance), durationS: Math.round(sum.duration), approximate: false };
}

// The last road route to each destination from each starting area, for following a moving guard.
const followed = new Map<string, { at: number; route: Route }>();

export async function getRoute(from: Point, to: Point): Promise<Route> {
  // Positions are rounded to about 100 m for the cache, so a screen polling every few seconds does not use up the service's limit.
  const key = [from.lat, from.lng, to.lat, to.lng].map((n) => n.toFixed(3)).join();
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && now - hit.at < 60_000) return hit.route;
  const dest = `${to.lat.toFixed(4)},${to.lng.toFixed(4)}`;
  for (const [k, f] of followed) {
    if (!k.startsWith(dest) || now - f.at >= 120_000) continue;
    const left = remaining(f.route, from);
    if (left) return left;
  }
  if (!mayCall(now)) return rough(from, to);
  try {
    const r = (await fromService(from, to)) ?? rough(from, to);
    if (cache.size > 500) cache.clear();
    cache.set(key, { at: now, route: r });
    if (!r.approximate) {
      if (followed.size > 200) followed.clear();
      followed.set(`${dest}|${key}`, { at: now, route: r });
    }
    return r;
  } catch (e) {
    unavailable(e);
    return rough(from, to);
  }
}
const unavailable = (e: unknown) => console.error(JSON.stringify({ level: 'warn', msg: 'routing unavailable', err: (e as Error).message.slice(0, 120) }));

export type Choice = Route & { id: string };
const offered = new Map<string, { at: number; start: string; routes: Choice[] }>();
let nextId = 0;

/**
 * The ways a guard can take: up to three by car, or one on foot or through their stops. Each keeps its id while it is
 * being followed, so the one they picked stays picked. Without Google there is only the one ordinary route.
 */
export async function getChoices(from: Point, to: Point, trip: Trip = {}): Promise<Choice[]> {
  const key = env.routing.googleKey;
  if (!key) return [{ ...(await getRoute(from, to)), id: 'only' }];
  const stops = trip.stops ?? [];
  const wanted = [to, ...stops].map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join(';') + (trip.walk ? ' walk' : '');
  const start = `${from.lat.toFixed(3)},${from.lng.toFixed(3)}`;
  const now = Date.now();
  const hit = offered.get(wanted);
  if (hit) {
    // Standing still, or a failed request: do not ask again for a minute.
    if (now - hit.at < 60_000 && hit.start === start) return hit.routes;
    if (now - hit.at < 120_000) {
      const left = hit.routes.flatMap((r) => { const rest = r.approximate ? null : remaining(r, from); return rest ? [{ ...rest, id: r.id }] : []; });
      if (left.length) return left;
    }
  }
  const guess = (): Choice => {
    const r = rough(from, to);
    return { ...r, durationS: trip.walk ? Math.round((r.distanceM * 1.3) / (5 / 3.6)) : r.durationS, id: 'guess' };
  };
  if (!mayCall(now)) return [guess()];
  let routes: Choice[] = [];
  try { routes = (await fromGoogle(from, to, key, trip, true)).map((r) => ({ ...r, id: `r${++nextId}` })); } catch (e) { unavailable(e); }
  if (!routes.length) routes = [guess()];
  if (offered.size > 200) offered.clear();
  offered.set(wanted, { at: now, start, routes });
  return routes;
}
