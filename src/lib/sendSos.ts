import { api } from '@/lib/api';

// Location is only read when the person raises an alert. A refused or unanswered permission prompt must never hold the alert back.
export async function sendSos(type: string) {
  const pos = await new Promise<GeolocationPosition | null>((res) => {
    if (!navigator.geolocation) return res(null);
    const giveUp = setTimeout(() => res(null), 6000);
    const done = (p: GeolocationPosition | null) => { clearTimeout(giveUp); res(p); };
    navigator.geolocation.getCurrentPosition(done, () => done(null), { enableHighAccuracy: true, timeout: 5000, maximumAge: 10000 });
  });
  await api('/alerts', { body: { type, ...(pos ? { lat: pos.coords.latitude, lng: pos.coords.longitude } : {}) } });
}
