import { api } from '@/lib/api';

export type SentAlert = { id: string; type: string; status: string; triggeredAt: string; lat: number | null; guard: { name: string } | null; duplicate: boolean };

/** One try at the phone's position. Never rejects and never waits longer than `ms`: a refused or unanswered prompt gives null. */
function position(ms: number, precise: boolean): Promise<GeolocationPosition | null> {
  return new Promise((res) => {
    if (!navigator.geolocation) return res(null);
    const giveUp = setTimeout(() => res(null), ms + 1000);
    const done = (p: GeolocationPosition | null) => { clearTimeout(giveUp); res(p); };
    navigator.geolocation.getCurrentPosition(done, () => done(null), { enableHighAccuracy: precise, timeout: ms, maximumAge: precise ? 10000 : 120000 });
  });
}

// Location is only read when the person raises an alert. A refused or unanswered permission prompt must never hold the alert back.
export async function sendSos(type: string): Promise<SentAlert> {
  const pos = await position(5000, true);
  // A weak connection must end in a clear failure the person can act on, not a spinner. Sending again is safe: one open alert per client.
  const sent = await api<SentAlert>('/alerts', { body: { type, ...(pos ? { lat: pos.coords.latitude, lng: pos.coords.longitude } : {}) }, timeoutMs: 15000, keepPage: true });
  // Pressing again on an alert that went without a location adds the one just found.
  if (sent.lat === null && pos) return (await post(sent.id, pos)) ? { ...sent, lat: pos.coords.latitude } : sent;
  return sent;
}

async function post(id: string, p: GeolocationPosition): Promise<boolean> {
  try {
    await api(`/alerts/${id}/location`, { body: { lat: p.coords.latitude, lng: p.coords.longitude }, timeoutMs: 15000, keepPage: true });
    return true;
  } catch { return false; }
}

/**
 * For an alert that went without a location (indoors, or the permission prompt was answered late): keep looking and add it.
 * A rough position from Wi-Fi or masts is tried first because it arrives indoors, where GPS often does not.
 */
export async function addLocation(id: string): Promise<boolean> {
  const pos = (await position(15000, false)) ?? (await position(20000, true));
  return pos ? post(id, pos) : false;
}
