// Runs once when the server starts. Hosts that only run `next build` (such as Hostinger) set
// MIGRATE_ON_START=true so database changes apply themselves. Render runs db:migrate in its start command instead.
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.MIGRATE_ON_START === 'true') {
    const { getDb, migrate } = await import('./server/db');
    await migrate(await getDb());
    console.log(JSON.stringify({ level: 'info', msg: 'db.migrated' }));
  }
}
