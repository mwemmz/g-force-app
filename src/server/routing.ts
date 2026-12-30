import 'server-only';
import { env } from './env';

// Route between two points. Only the two coordinates are ever sent to the routing service: no names, ids or addresses.
export type Point = { lat: number; lng: number };
export type Route = { points: [number, number][]; distanceM: number; durationS: number; approximate: boolean };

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

async function fromService(a: Point, b: Point): Promise<Route | null> {
  const { orsKey, osrmUrl } = env.routing;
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

export async function getRoute(from: Point, to: Point): Promise<Route> {
  // Positions are rounded to about 100 m for the cache, so a screen polling every few seconds does not use up the service's limit.
  const key = [from.lat, from.lng, to.lat, to.lng].map((n) => n.toFixed(3)).join();
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && now - hit.at < 60_000) return hit.route;
  calls = calls.filter((t) => now - t < 60_000);
  if (calls.length >= 30) return rough(from, to);
  try {
    calls.push(now);
    const r = (await fromService(from, to)) ?? rough(from, to);
    if (cache.size > 500) cache.clear();
    cache.set(key, { at: now, route: r });
    return r;
  } catch (e) {
    console.error(JSON.stringify({ level: 'warn', msg: 'routing unavailable', err: (e as Error).message.slice(0, 120) }));
    return rough(from, to);
  }
}
