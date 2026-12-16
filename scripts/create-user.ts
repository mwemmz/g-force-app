// Creates the first admin (or any staff account) in the database named by DATABASE_URL.
// Usage: npm run user:create -- --email you@example.com --name "Your Name" --role admin
// A random one-time password is printed once. The person must change it and set up two-step sign-in at first login.
import { getDb } from '../src/server/db';
import { hashPassword } from '../src/server/auth';
import { randomPassword } from '../src/server/crypto';

const arg = (n: string) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : undefined; };
(async () => {
  if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL first');
  const email = arg('email')?.trim().toLowerCase(), name = arg('name'), role = arg('role') ?? 'admin';
  if (!email || !name || !['operator', 'supervisor', 'admin'].includes(role)) throw new Error('Usage: --email --name --role operator|supervisor|admin');
  const pw = randomPassword();
  const db = await getDb();
  await db.q('insert into users (email, full_name, role, password_hash, must_change_password) values ($1,$2,$3,$4,true)', [email, name, role, await hashPassword(pw)]);
  await db.q(`insert into audit_log (action, entity, meta) values ('user.created_cli', 'user', $1::jsonb)`, [JSON.stringify({ role })]);
  console.log(`Created ${role} ${email}\nOne-time password (shown once): ${pw}`);
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
