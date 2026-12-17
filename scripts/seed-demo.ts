// Adds clearly marked TEST data (guards, bookings, alerts) to ONE existing client account, so the screens have something to show.
// Usage:  npm run seed:demo -- --email client@example.com --yes
// Remove: npm run seed:demo -- --email client@example.com --remove --yes
// Every row it creates carries the note "TEST DATA" (guards use the fake numbers +2609700000xx), so removal is exact.
// Use test accounts only. Real client data must not go into a database hosted outside Zambia before the legal review.
import { getDb } from '../src/server/db';

const arg = (n: string) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : undefined; };
const flag = (n: string) => process.argv.includes('--' + n);
const MARK = 'TEST DATA';
const GUARDS: [string, string, string, string][] = [
  ['Mwansa Chanda', '+260970000011', 'patrol', 'Kabulonga'], ['Bwalya Mulenga', '+260970000012', 'access', 'Manda Hill'],
  ['Thandiwe Banda', '+260970000013', 'cctv', 'Control room'], ['Kondwani Phiri', '+260970000014', 'k9', 'Roma'],
  ['Mutale Zulu', '+260970000015', 'patrol', 'Woodlands'], ['Chola Tembo', '+260970000016', 'supervisor', 'Lusaka CBD'],
];

(async () => {
  if (!process.env.DATABASE_URL && !flag('dev')) throw new Error('Set DATABASE_URL first (or add --dev for the embedded development database)');
  const email = arg('email')?.trim().toLowerCase();
  if (!email || !flag('yes')) throw new Error('Usage: --email <client email> --yes   (add --remove to delete the test data again)');
  const db = await getDb();
  const u = (await db.q<{ id: string; role: string }>('select id, role from users where email = $1', [email]))[0];
  if (!u || u.role !== 'client') throw new Error('No client account with that email. Sign up in the app first, then run this.');

  if (flag('remove')) {
    const a = await db.q('delete from alerts where client_id = $1 and resolution_note = $2 returning id', [u.id, MARK]);
    const b = await db.q('delete from bookings where client_id = $1 and notes = $2 returning id', [u.id, MARK]);
    const g = await db.q(`delete from guards g where g.phone = any($1::text[]) and not exists (select 1 from bookings b where b.assigned_guard_id = g.id) and not exists (select 1 from alerts a where a.assigned_guard_id = g.id) returning id`, [GUARDS.map((x) => x[1])]);
    await db.q(`insert into audit_log (action, entity, meta) values ('seed.removed_cli', 'user', $1::jsonb)`, [JSON.stringify({ alerts: a.length, bookings: b.length, guards: g.length })]);
    console.log(`Removed ${a.length} alerts, ${b.length} bookings, ${g.length} guards of test data.`);
    process.exit(0);
  }

  const gid: string[] = [];
  for (const g of GUARDS) {
    const ex = await db.q<{ id: string }>('select id from guards where phone = $1', [g[1]]);
    gid.push(ex[0]?.id ?? (await db.q<{ id: string }>('insert into guards (full_name, phone, role, site) values ($1,$2,$3,$4) returning id', g))[0].id);
  }
  const bk = (status: string, services: string[], site: string, addr: string, off: number, days: number, guard: string | null, n: number, lat: number, lng: number) =>
    db.q(`insert into bookings (client_id, status, services, site_name, site_address, start_date, end_date, guards_requested, assigned_guard_id, notes, created_at, site_lat, site_lng)
          values ($1,$2,$3::text[],$4,$5, current_date + $6::int, current_date + $6::int + $7::int, $8, $9, $10, now() - interval '2 days', $11, $12)`, [u.id, status, services, site, addr, off, days, n, guard, MARK, lat, lng]);
  await bk('in_progress', ['patrol'], 'Kabulonga residence', 'Kabulonga Road, Lusaka', -10, 30, gid[0], 1, -15.4010, 28.3340);
  await bk('confirmed', ['patrol', 'cctv'], 'Roma home', 'Roma, Lusaka', 5, 30, null, 2, -15.3920, 28.3150);
  await bk('requested', ['access'], 'Woodlands office', 'Woodlands, Lusaka', 9, 14, null, 1, -15.4350, 28.3000);
  await bk('done', ['patrol'], 'Kabulonga residence', 'Kabulonga Road, Lusaka', -60, 30, gid[0], 1, -15.4010, 28.3340);
  await bk('cancelled', ['k9'], 'Makeni plot', 'Makeni, Lusaka', -20, 7, null, 1, -15.4700, 28.2600);

  // type, status, minutes ago, seconds to first response, seconds to resolve, guard index
  const al: [string, string, number, number, number, number | null][] = [
    ['panic', 'resolved', 60 * 24 * 26, 48, 900, 0], ['intruder', 'resolved', 60 * 24 * 19, 33, 1200, 4], ['fire', 'false_alarm', 60 * 24 * 14, 70, 400, null],
    ['medical', 'resolved', 60 * 24 * 10, 25, 1500, 4], ['panic', 'resolved', 60 * 24 * 6, 55, 700, 0], ['intruder', 'resolved', 60 * 24 * 3, 21, 840, 1],
    ['medical', 'resolved', 60 * 26, 38, 1100, 4], ['panic', 'resolved', 60 * 5, 18, 600, 0],
  ];
  for (const [type, status, mins, ack, res, g] of al) {
    await db.q(`insert into alerts (client_id, type, status, address_text, triggered_at, acknowledged_at, resolved_at, assigned_guard_id, dispatched_at, resolution_note, lat, lng)
                values ($1,$2,$3,'Lusaka (test)', now() - ($4 || ' minutes')::interval,
                  now() - ($4 || ' minutes')::interval + ($5 || ' seconds')::interval, now() - ($4 || ' minutes')::interval + ($6 || ' seconds')::interval,
                  $7, case when $7::uuid is not null then now() - ($4 || ' minutes')::interval + (($5::int + 20) || ' seconds')::interval end, $8, $9, $10)`,
      [u.id, type, status, String(mins), String(ack), String(res), g === null ? null : gid[g], MARK, -15.4010 + ((mins % 7) - 3) * 0.004, 28.3340 + ((mins % 5) - 2) * 0.005]);
  }
  await db.q(`insert into audit_log (action, entity, meta) values ('seed.demo_cli', 'user', $1::jsonb)`, [JSON.stringify({ bookings: 5, alerts: al.length })]);
  console.log(`Added test data for ${email}: 5 bookings, ${al.length} alerts, ${GUARDS.length} guards (all marked TEST DATA).`);
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
