import { api } from '@/lib/api';

export type SentAlert = { id: string; type: string; status: string; triggeredAt: string; lat: number | null; guard: { name: string } | null; duplicate: boolean };

// Location is only read when the person raises an alert. A refused or unanswered permission prompt must never hold the alert back.
export async function sendSos(type: string): Promise<SentAlert> {
  const pos = await new Promise<GeolocationPosition | null>((res) => {
    if (!navigator.geolocation) return res(null);
    const giveUp = setTimeout(() => res(null), 6000);
    const done = (p: GeolocationPosition | null) => { clearTimeout(giveUp); res(p); };
    navigator.geolocation.getCurrentPosition(done, () => done(null), { enableHighAccuracy: true, timeout: 5000, maximumAge: 10000 });
  });
  // A weak connection must end in a clear failure the person can act on, not a spinner. Sending again is safe: one open alert per client.
  return api<SentAlert>('/alerts', { body: { type, ...(pos ? { lat: pos.coords.latitude, lng: pos.coords.longitude } : {}) }, timeoutMs: 15000, keepPage: true });
}
