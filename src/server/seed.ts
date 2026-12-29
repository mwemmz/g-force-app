
import { mkdirSync, writeFileSync } from 'node:fs';
import type { Db } from './db';
import { hashPassword } from './auth';
import { randomPassword } from './crypto';

// TEST DATA ONLY. This runs only against the embedded development database (never when DATABASE_URL is set).
// Passwords are random per database and written to .data/dev-credentials.txt (git-ignored). None are hard-coded.
export async function seedDemo(db: Db): Promise<void> {
  const has = await db.q<{ n: number }>('select count(*)::int as n from users');
  if (has[0].n > 0) return;
  const accounts = [
    { email: 'admin@gforce.example', name: 'Demo Admin', role: 'admin', phone: '+260970000001' },
    { email: 'supervisor@gforce.example', name: 'Demo Supervisor', role: 'supervisor', phone: '+260970000002', onCall: true },
    { email: 'operator@gforce.example', name: 'Demo Operator', role: 'operator', phone: '+260970000003' },
    { email: 'client@gforce.example', name: 'Demo Client', role: 'client', phone: '+260970000004', type: 'individual' },
    { email: 'corporate@gforce.example', name: 'Demo Corporate Contact', role: 'client', phone: '+260970000005', type: 'corporate', company: 'Demo Mall Ltd' },
  ];
  const lines = ['G-Force development accounts (test data only). Staff accounts set up two-step sign-in at first login.', ''];
  const ids: Record<string, string> = {};
  for (const a of accounts) {
    const pw = randomPassword();
    const r = await db.q<{ id: string }>(
      `insert into users (email, full_name, phone, role, client_type, company_name, password_hash, on_call, consent_at, consent_version)
       values ($1,$2,$3,$4,$5,$6,$7,$8, case when $4 = 'client' then now() end, case when $4 = 'client' then 'v1-2026-12' end) returning id`,
      [a.email, a.name, a.phone, a.role, a.type ?? null, a.company ?? null, await hashPassword(pw), !!a.onCall],
    );
    ids[a.email] = r[0].id;
    lines.push(`${a.role.padEnd(10)} ${a.email}   ${pw}`);
  }
  const guards = [
    ['Mwansa Chanda', '+260970000011', 'patrol', 'Kabulonga'], ['Bwalya Mulenga', '+260970000012', 'access', 'Manda Hill'],
    ['Thandiwe Banda', '+260970000013', 'cctv', 'Control room'], ['Kondwani Phiri', '+260970000014', 'k9', 'Roma'],
    ['Mutale Zulu', '+260970000015', 'patrol', 'Woodlands'], ['Chola Tembo', '+260970000016', 'supervisor', 'Lusaka CBD'],
  ];
  const gid: string[] = [];
  for (const g of guards) gid.push((await db.q<{ id: string }>('insert into guards (full_name, phone, role, site) values ($1,$2,$3,$4) returning id', g))[0].id);
  // A sign-in for the first demo guard, so the guard screens can be tried.
  const gpw = randomPassword();
  await db.q(`insert into users (email, full_name, phone, role, guard_id, password_hash) values ($1,$2,$3,'guard',$4,$5)`, ['guard@gforce.example', 'Mwansa Chanda', '+260970000011', gid[0], await hashPassword(gpw)]);
  lines.push(`${'guard'.padEnd(10)} guard@gforce.example   ${gpw}`);

  const c1 = ids['client@gforce.example'];
  const c2 = ids['corporate@gforce.example'];
  const bk = (client: string, status: string, services: string[], site: string, addr: string, off: number, guard: string | null, guards: number, lat: number, lng: number) =>
    db.q(
      `insert into bookings (client_id, status, services, site_name, site_address, start_date, end_date, guards_requested, assigned_guard_id, created_at, site_lat, site_lng)
       values ($1,$2,$3::text[],$4,$5, current_date + $6::int, current_date + $6::int + 30, $8, $7, now() - ($6::int * -1 || ' days')::interval, $9, $10)`,
      [client, status, services, site, addr, off, guard, guards, lat, lng],
    );
  await bk(c1, 'in_progress', ['patrol'], 'Kabulonga residence', 'Kabulonga Road, Lusaka', -10, gid[0], 1, -15.4010, 28.3340);
  await bk(c2, 'assigned', ['access', 'cctv'], 'Demo Mall, east entrance', 'Great East Road, Lusaka', -2, gid[1], 4, -15.3985, 28.3300);
  await bk(c2, 'requested', ['patrol', 'access'], 'Demo Mall, parking level B', 'Great East Road, Lusaka', 3, null, 6, -15.3990, 28.3310);
  await bk(c1, 'confirmed', ['patrol'], 'Roma home', 'Roma, Lusaka', 5, null, 1, -15.3920, 28.3150);
  await bk(c1, 'done', ['patrol'], 'Kabulonga residence', 'Kabulonga Road, Lusaka', -45, gid[0], 1, -15.4010, 28.3340);
  await db.q('insert into booking_guards (booking_id, guard_id) select id, assigned_guard_id from bookings where assigned_guard_id is not null');

  const al = (client: string, type: string, status: string, minsAgo: number, ack: number | null, res: number | null, guard: string | null, addr: string, lat: number, lng: number) =>
    db.q(
      `insert into alerts (client_id, type, status, address_text, triggered_at, acknowledged_at, resolved_at, assigned_guard_id, dispatched_at, lat, lng)
       values ($1,$2,$3,$4, now() - ($5 || ' minutes')::interval,
         case when $6::int is not null then now() - ($5 || ' minutes')::interval + ($6::int || ' seconds')::interval end,
         case when $7::int is not null then now() - ($5 || ' minutes')::interval + ($7::int || ' seconds')::interval end,
         $8, case when $8::uuid is not null then now() - ($5 || ' minutes')::interval + (coalesce($6::int, 30) + 20 || ' seconds')::interval end, $9, $10)`,
      [client, type, status, addr, String(minsAgo), ack, res, guard, lat, lng],
    );
  await al(c2, 'intruder', 'resolved', 60 * 24 * 3, 42, 900, gid[1], 'Great East Road, Lusaka', -15.3988, 28.3306);
  await al(c1, 'panic', 'resolved', 60 * 24 * 2, 25, 600, gid[0], 'Kabulonga Road, Lusaka', -15.4012, 28.3338);
  await al(c2, 'fire', 'false_alarm', 60 * 20, 70, 400, null, 'Great East Road, Lusaka', -15.3982, 28.3298);
  await al(c1, 'medical', 'resolved', 60 * 5, 18, 1200, gid[4], 'Roma, Lusaka', -15.3921, 28.3148);

  mkdirSync('.data', { recursive: true });
  writeFileSync('.data/dev-credentials.txt', lines.join('\n') + '\n', { mode: 0o600 });
  console.log('[dev] Demo database created. Login details are in .data/dev-credentials.txt');
}
