import 'server-only';
import type { PoolConnection } from 'mariadb';
import { env } from './env';
import { MIGRATIONS } from './schema';

/**
 * Runs one statement. Placeholders are written $1, $2 and an array parameter expands to a list, for `in ($1)`.
 * A select, or insert/delete ... returning, gives its rows. Any other write gives one empty entry per row it matched,
 * so `.length` says how many rows were changed.
 */
export type Q = <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>;
export interface Db {
  q: Q;
  tx<T>(fn: (q: Q) => Promise<T>): Promise<T>;
}

declare global {
  // eslint-disable-next-line no-var
  var __gfDb: Promise<Db> | undefined;
}

// Every connection behaves the same way, whatever the host's defaults are.
const SESSION = [
  // Times are stored and compared in UTC.
  "SET time_zone = '+00:00'",
  // Strict: bad values are refused, not cut short. SIMULTANEOUS_ASSIGNMENT: every expression in an UPDATE
  // sees the row as it was before the update. PIPES_AS_CONCAT: || joins text.
  "SET sql_mode = 'STRICT_ALL_TABLES,NO_ENGINE_SUBSTITUTION,ERROR_FOR_DIVISION_BY_ZERO,SIMULTANEOUS_ASSIGNMENT,PIPES_AS_CONCAT'",
  // A statement inside a transaction sees what others have committed, not a snapshot from when the transaction began.
  "SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED",
  'SET SESSION max_statement_time = 10',
  'SET SESSION innodb_lock_wait_timeout = 10',
];

const utc = (d: Date) => d.toISOString().replace('T', ' ').replace('Z', '');

/** Turns $n placeholders into ?, leaving quoted text alone. */
export function bind(sql: string, params: unknown[]): [string, unknown[]] {
  const values: unknown[] = [];
  const text = sql.replace(/'(?:[^'\\]|\\.|'')*'|\$(\d+)/g, (match, n) => {
    if (!n) return match;
    const v = params[Number(n) - 1];
    const one = (x: unknown) => { values.push(x instanceof Date ? utc(x) : x === undefined ? null : x); return '?'; };
    return Array.isArray(v) ? (v.length ? v.map(one).join(',') : 'NULL') : one(v);
  });
  return [text, values];
}

async function run(c: PoolConnection, sql: string, params: unknown[] = []) {
  const [text, values] = bind(sql, params);
  try {
    // execute() sends values apart from the statement, in binary: needed for audio and document uploads.
    const out = values.length ? await c.execute(text, values) : await c.query(text);
    if (Array.isArray(out)) return out as never;
    return Array.from({ length: out?.affectedRows ?? 0 }, () => ({})) as never;
  } catch (e) {
    // One code for "that already exists", which the services check for.
    if ((e as { errno?: number }).errno === 1062) (e as { code?: string }).code = '23505';
    throw e;
  }
}

async function connect(): Promise<Db> {
  if (!env.databaseUrl) throw new Error('DATABASE_URL is required (mysql://user:password@host:3306/database)');
  const mariadb = await import('mariadb');
  const u = new URL(env.databaseUrl);
  const pool = mariadb.createPool({
    host: u.hostname,
    port: Number(u.port || 3306),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname.slice(1),
    ssl: env.databaseSsl === 'require' ? { rejectUnauthorized: true } : undefined,
    connectionLimit: 10,
    minimumIdle: 1,
    acquireTimeout: 15_000,
    connectTimeout: 10_000,
    charset: 'utf8mb4',
    timezone: 'Z',
    initSql: SESSION,
    insertIdAsNumber: true,
    bigIntAsNumber: true,
    decimalAsNumber: true,
    autoJsonMap: true,
    typeCast: (column, next) => {
      if (column.type === 'TINY' && column.columnLength === 1) { const v = next() as number | null; return v === null ? null : !!v; }
      if (column.type === 'DATE') return column.string(); // a calendar day has no time zone
      // Stored in UTC. Read as UTC here, because the driver would otherwise apply the server process's own time zone.
      if (column.type === 'DATETIME' || column.type === 'TIMESTAMP') { const t = column.string(); return t === null ? null : new Date(`${t.replace(' ', 'T')}Z`); }
      return next();
    },
  });

  const withConnection = async <T>(fn: (c: PoolConnection) => Promise<T>) => {
    const c = await pool.getConnection();
    try { return await fn(c); } finally { await c.release(); }
  };

  const db: Db = {
    q: (sql, params) => withConnection((c) => run(c, sql, params)),
    tx: (fn) => withConnection(async (c) => {
      await c.beginTransaction();
      try {
        const out = await fn((sql, params) => run(c, sql, params));
        await c.commit();
        return out;
      } catch (e) {
        await c.rollback().catch(() => undefined);
        throw e;
      }
    }),
  };
  if (env.seedDemo) {
    await migrate(db);
    const { seedDemo } = await import('./seed');
    await seedDemo(db);
  }
  return db;
}

/** Applies pending migrations. Used by `npm run db:migrate`, or at startup with MIGRATE_ON_START=true. */
export async function migrate(db: Db): Promise<void> {
  // MariaDB commits each table change at once, so a transaction cannot undo a half-applied migration.
  // Every statement is therefore written to be safe to run again.
  await db.tx(async (q) => {
    // The lock belongs to this one connection: two server processes starting together take turns.
    const [lock] = await q<{ ok: number }>("select get_lock('gforce_migrate', 60) as ok");
    if (lock.ok !== 1) throw new Error('Could not get the migration lock');
    try {
      await q('create table if not exists schema_migrations (id varchar(80) primary key, applied_at datetime(6) not null default current_timestamp(6))');
      for (const m of MIGRATIONS) {
        if ((await q('select 1 from schema_migrations where id = $1', [m.id])).length) continue;
        for (const stmt of m.statements) {
          try {
            await q(stmt);
          } catch (e) {
            // Shared hosts can refuse triggers. They keep the audit log from being edited, so stop rather than run without them.
            if ([1419, 1142, 1227].includes((e as { errno?: number }).errno ?? 0) && /trigger/i.test(stmt)) throw new Error('This database user may not create triggers, which protect the audit log. Ask the host to allow it. ' + (e as Error).message);
            throw e;
          }
        }
        await q('insert into schema_migrations (id) values ($1)', [m.id]);
      }
    } finally {
      await q("select release_lock('gforce_migrate')");
    }
  });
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
