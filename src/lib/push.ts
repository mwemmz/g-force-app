import { api } from './api';

// The browser side of alerts. The choice is remembered per person, so a shared phone never carries it to someone else.
const KEY = 'gf.push';
const remembered = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const remember = (v: string | null) => { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch { /* private mode */ } };

export type PushState = 'on' | 'off' | 'blocked' | 'needs-home-screen' | 'unsupported';

const supported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isIPhone = () => /iPad|iPhone|iPod/.test(navigator.userAgent);

const toBytes = (b64: string) => {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

async function current() {
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

export async function pushState(owner: string): Promise<PushState> {
  if (!supported()) return typeof navigator !== 'undefined' && isIPhone() ? 'needs-home-screen' : 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  return remembered() === owner && Notification.permission === 'granted' && (await current()) ? 'on' : 'off';
}

async function save(owner: string, publicKey: string) {
  await navigator.serviceWorker.register('/sw.js');
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(publicKey) }));
  const j = sub.toJSON();
  await api('/push', { body: { endpoint: sub.endpoint, keys: { p256dh: j.keys!.p256dh, auth: j.keys!.auth } } });
  remember(owner);
}

export const fetchPushKey = () => api<{ publicKey: string }>('/push').then((r) => r.publicKey);

/** Must run straight from a tap: phones only show the permission question then. */
export async function turnOn(owner: string, publicKey: string): Promise<PushState> {
  const answer = await Notification.requestPermission();
  if (answer !== 'granted') return answer === 'denied' ? 'blocked' : 'off';
  await save(owner, publicKey);
  return 'on';
}

export async function turnOff() {
  remember(null);
  if (!supported()) return;
  const sub = await current();
  if (!sub) return;
  await api('/push', { method: 'DELETE', body: { endpoint: sub.endpoint } }).catch(() => null);
  await sub.unsubscribe();
}

/** After signing in again, reconnect a phone that this same person had already turned on. */
export async function reconnect(owner: string) {
  if (!supported() || remembered() !== owner || Notification.permission !== 'granted') return;
  await save(owner, await fetchPushKey());
}
