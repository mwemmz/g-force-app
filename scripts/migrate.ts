// Applies database migrations to DATABASE_URL. Run once per deploy: npm run db:migrate
import { getDb, migrate } from '../src/server/db';

(async () => {
  if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL first');
  await migrate(await getDb());
  console.log('migrations applied');
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
