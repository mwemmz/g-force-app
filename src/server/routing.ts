import 'server-only';
import { env } from './env';

// Route between two points. Only the two coordinates are ever sent to the routing service: no names, ids or addresses.
export type Point = { lat: number; lng: number };
export type Route = { points: [number, number][]; distanceM: number; durationS: number; approximate: boolean; source?: 'google' };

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

/** Google's reply, checked before any of it is used. */
export function readGoogleRoute(j: any): Route | null {
  const r = j?.routes?.[0];
  const line = r?.polyline?.geoJsonLinestring?.coordinates;
  const seconds = Number.parseFloat(r?.duration);
  if (!Array.isArray(line) || line.length < 2 || line.length > 20_000 || !Number.isFinite(r?.distanceMeters) || !Number.isFinite(seconds)) return null;
  const points = line.map((c: number[]) => [Number(c[1]), Number(c[0])] as [number, number]);
  if (points.some((p) => !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) return null;
  return { points, distanceM: Math.round(r.distanceMeters), durationS: Math.round(seconds), approximate: false, source: 'google' };
}

async function fromGoogle(a: Point, b: Point, key: string): Promise<Route | null> {
  const at = (p: Point) => ({ location: { latLng: { latitude: p.lat, longitude: p.lng } } });
  const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration,routes.polyline.geoJsonLinestring' },
    body: JSON.stringify({ origin: at(a), destination: at(b), travelMode: 'DRIVE', routingPreference: 'TRAFFIC_AWARE', polylineEncoding: 'GEO_JSON_LINESTRING' }),
    signal: AbortSignal.timeout(4000), cache: 'no-store',
  });
  if (!res.ok) throw new Error(`routing ${res.status}`);
  return readGoogleRoute(await res.json());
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
  return { ...route, points, distanceM: Math.round(route.distanceM * share), durationS: Math.round(route.durationS * share) };
}

async function fromService(a: Point, b: Point): Promise<Route | null> {
  const { googleKey, orsKey, osrmUrl } = env.routing;
  if (googleKey) return fromGoogle(a, b, googleKey);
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
  calls = calls.filter((t) => now - t < 60_000);
  if (calls.length >= 30) return rough(from, to);
  try {
    calls.push(now);
    const r = (await fromService(from, to)) ?? rough(from, to);
    if (cache.size > 500) cache.clear();
    cache.set(key, { at: now, route: r });
    if (!r.approximate) {
      if (followed.size > 200) followed.clear();
      followed.set(`${dest}|${key}`, { at: now, route: r });
    }
    return r;
  } catch (e) {
    console.error(JSON.stringify({ level: 'warn', msg: 'routing unavailable', err: (e as Error).message.slice(0, 120) }));
    return rough(from, to);
  }
}
