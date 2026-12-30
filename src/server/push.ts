import 'server-only';
import webpush from 'web-push';
import { getDb } from './db';
import { decrypt, encrypt } from './crypto';
import { env } from './env';
import type { Session } from './auth';

// Alerts to a client's phone or browser. The alert never carries message text, names or group names,
// because it can be read on a locked screen.

type Sub = { id: string; endpoint: string; p256dh: string; auth: string };
export type Alert = { body: string; url: string; tag: string };
type Sender = (sub: Sub, payload: string) => Promise<unknown>;

// The server posts to the address a browser hands us, so only the real push services are accepted.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/];
export function isPushEndpoint(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && !u.port && !u.username && !u.password && PUSH_HOSTS.some((h) => h.test(u.hostname));
  } catch { return false; }
}

async function keys(): Promise<{ publicKey: string; privateKey: string }> {
  const db = await getDb();
  const read = async () => (await db.q<{ value: string }>(`select value from app_keys where name = 'vapid'`))[0]?.value;
  let value = await read();
  if (!value) {
    const k = webpush.generateVAPIDKeys();
    await db.q(`insert into app_keys (name, value) values ('vapid', $1) on duplicate key update name = name`, [encrypt(JSON.stringify(k), 'vapid')]);
    value = (await read())!;
  }
  return JSON.parse(decrypt(value, 'vapid'));
}

export const publicKey = async () => ({ publicKey: (await keys()).publicKey });

export async function subscribe(s: Session, b: { endpoint: string; keys: { p256dh: string; auth: string } }) {
  const db = await getDb();
  await db.q(
    `insert into push_subscriptions (user_id, session_id, endpoint, p256dh, auth) values ($1,$2,$3,$4,$5)
     on duplicate key update user_id = values(user_id), session_id = values(session_id), p256dh = values(p256dh), auth = values(auth)`,
    [s.userId, s.sessionId, b.endpoint, b.keys.p256dh, b.keys.auth]);
  // Keep the newest ten devices for one person.
  await db.q(`delete from push_subscriptions where user_id = $1 and id not in (select id from (select id from push_subscriptions where user_id = $1 order by created_at desc limit 10) newest)`, [s.userId]);
  return { ok: true };
}

export async function unsubscribe(s: Session, endpoint: string) {
  const db = await getDb();
  await db.q(`delete from push_subscriptions where user_id = $1 and endpoint = $2`, [s.userId, endpoint]);
  return { ok: true };
}

const defaultSender: Sender = async (sub, payload) => {
  const k = await keys();
  const origin = env.allowedOrigins.find((o) => o.startsWith('https://'));
  return webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, {
    vapidDetails: { subject: origin ?? 'mailto:admin@gforce.example', ...k }, TTL: 24 * 60 * 60, urgency: 'high', timeout: 8000,
  });
};
let sender: Sender = defaultSender;
export const setPushSender = (s: Sender | null) => { sender = s ?? defaultSender; };

const running = new Set<Promise<void>>();
/** For tests: wait until every alert that was started has finished. */
export const pushSettled = () => Promise.all([...running]);

async function deliver(userIds: string[], alert: Alert) {
  const db = await getDb();
  const subs = await db.q<Sub>(
    `select p.id, p.endpoint, p.p256dh, p.auth from push_subscriptions p join users u on u.id = p.user_id
      where p.user_id in ($1) and u.status = 'active'`, [userIds]);
  const payload = JSON.stringify(alert);
  // Fifty at a time, so a large group does not open hundreds of connections at once.
  for (let i = 0; i < subs.length; i += 50) {
    await Promise.all(subs.slice(i, i + 50).map(async (sub) => {
      try { await sender(sub, payload); } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db.q('delete from push_subscriptions where id = $1', [sub.id]); // the phone no longer accepts them
        else console.error('push failed', code ?? (e as Error).name);
      }
    }));
  }
}

/** Starts sending and returns at once: a slow or broken push service must never delay or fail the message itself. */
export function notify(userIds: string[], alert: Alert): void {
  if (!userIds.length) return;
  const job = deliver(userIds, alert).catch((e) => console.error('push failed', (e as Error).name));
  running.add(job);
  void job.finally(() => running.delete(job));
}
