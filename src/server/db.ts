import 'server-only';
import { env } from './env';
import { MIGRATIONS } from './schema';

export type Q = <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>;
export interface Db {
  q: Q;
  tx<T>(fn: (q: Q) => Promise<T>): Promise<T>;
}

declare global {
  // eslint-disable-next-line no-var
  var __gfDb: Promise<Db> | undefined;
}

async function connect(): Promise<Db> {
  let db: Db;
  if (env.databaseUrl) {
    const { Pool } = await import('pg');
    const pool = new Pool({
      connectionString: env.databaseUrl,
      ssl: env.databaseSsl === 'require' ? { rejectUnauthorized: true } : undefined,
      max: 10,
      statement_timeout: 10_000,
      idle_in_transaction_session_timeout: 15_000,
      connectionTimeoutMillis: 15_000, // Neon may need a few seconds to wake from auto-suspend
    });
    // An idle connection dropped by the database must not crash the process.
    pool.on('error', () => undefined);
    db = {
      q: async (sql, params) => (await pool.query(sql, params as unknown[])).rows,
      tx: async (fn) => {
        const c = await pool.connect();
        try {
          await c.query('BEGIN');
          const out = await fn(async (sql, params) => (await c.query(sql, params as unknown[])).rows as never);
          await c.query('COMMIT');
          return out;
        } catch (e) {
          await c.query('ROLLBACK').catch(() => undefined);
          throw e;
        } finally {
          c.release();
        }
      },
    };
  } else {
    // Embedded Postgres (WASM) for local development and tests only. Production requires DATABASE_URL.
    if (env.isProd) throw new Error('DATABASE_URL is required in production');
    const { PGlite } = await import('@electric-sql/pglite');
    const dir = process.env.VITEST === 'true' ? undefined : '.data/pglite';
    if (dir) (await import('node:fs')).mkdirSync(dir, { recursive: true });
    const lite = new PGlite(dir);
    await lite.waitReady;
    db = {
      q: async (sql, params) => (await lite.query(sql, params as unknown[])).rows as never,
      tx: (fn) =>
        lite.transaction(async (t) => fn(async (sql, params) => (await t.query(sql, params as unknown[])).rows as never)),
    };
    await migrate(db);
    if (env.seedDemo) {
      const { seedDemo } = await import('./seed');
      await seedDemo(db);
    }
  }
  return db;
}

/** Applies pending migrations. Used automatically for the embedded dev database, and by `npm run db:migrate`. */
export async function migrate(db: Db): Promise<void> {
  // The same lock guards creating this table, so two processes starting on an empty database do not collide.
  await db.tx(async (q) => {
    await q('select pg_advisory_xact_lock(727001)');
    await q('create table if not exists schema_migrations (id text primary key, applied_at timestamptz not null default now())');
  });
  for (const m of MIGRATIONS) {
    const done = await db.q('select 1 from schema_migrations where id = $1', [m.id]);
    if (done.length) continue;
    await db.tx(async (q) => {
      // Two server processes can start at once: only one applies each migration, the other waits and skips it.
      await q('select pg_advisory_xact_lock(727001)');
      if ((await q('select 1 from schema_migrations where id = $1', [m.id])).length) return;
      for (const stmt of m.statements) await q(stmt);
      await q('insert into schema_migrations (id) values ($1)', [m.id]);
    });
  }
}

export function getDb(): Promise<Db> {
  if (!globalThis.__gfDb) {
    globalThis.__gfDb = connect().catch((e) => {
      globalThis.__gfDb = undefined;
      throw e;
    });
  }
  return globalThis.__gfDb;
}
