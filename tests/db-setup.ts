// Each test file gets its own empty MariaDB database, dropped afterwards.
// Point TEST_DATABASE_SERVER at a local server whose user may create databases. Never a real one.
import { randomBytes } from 'node:crypto';
import { createConnection } from 'mariadb';
import { afterAll } from 'vitest';

const server = new URL(process.env.TEST_DATABASE_SERVER ?? 'mysql://gf:gf@127.0.0.1:3306');
if (!['127.0.0.1', 'localhost'].includes(server.hostname)) throw new Error('Tests only run against a local database server');
const name = `gf_test_${randomBytes(6).toString('hex')}`;

async function admin(sql: string) {
  const c = await createConnection({ host: server.hostname, port: Number(server.port || 3306), user: server.username, password: server.password });
  try { await c.query(sql); } finally { await c.end(); }
}

await admin(`create database ${name} character set utf8mb4`);
process.env.DATABASE_URL = `${server.protocol}//${server.username}:${server.password}@${server.host}/${name}`;
const { getDb, migrate } = await import('@/server/db');
await migrate(await getDb());

afterAll(() => admin(`drop database ${name}`));
