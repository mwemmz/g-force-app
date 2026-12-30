import 'server-only';
import { z } from 'zod';

// All configuration is read once and validated. Production fails closed on anything missing.
const isProd = process.env.NODE_ENV === 'production';
// `next build` loads route modules without runtime configuration. The checks below still run when the server starts.
const building = process.env.NEXT_PHASE === 'phase-production-build';
const isTest = process.env.NODE_ENV === 'test' || process.env.VITEST === 'true';

const schema = z.object({
  DATABASE_URL: z.string().url().regex(/^(mysql|mariadb):\/\//, 'must start with mysql://').optional(),
  DATABASE_SSL: z.enum(['require', 'disable']).optional(),
  APP_ENCRYPTION_KEY: z.string().optional(), // base64 of 32 random bytes
  APP_ORIGIN: z.string().optional(), // comma-separated list of allowed origins, e.g. https://app.example.com
  CRON_SECRET: z.string().min(32).optional(),
  SMS_PROVIDER: z.enum(['stub']).default('stub'),
  LLM_PROVIDER: z.enum(['none', 'grok']).default('none'),
  LLM_API_KEY: z.string().min(10).optional(),
  LLM_MODEL: z.string().min(2).max(80).optional(),
  LLM_BASE_URL: z.string().url().optional(),
  STUN_URLS: z.string().max(300).optional(),
  TURN_URLS: z.string().max(300).optional(),
  TURN_SECRET: z.string().min(16).optional(), // coturn "use-auth-secret": the app makes short-lived logins from it
  TURN_USERNAME: z.string().max(200).optional(), // or a fixed login from a TURN provider
  TURN_CREDENTIAL: z.string().max(300).optional(),
  CALL_ICE_POLICY: z.enum(['all', 'relay']).optional(),
  CALL_RECORDING: z.enum(['on', 'off']).default('on'), // 'off' stops all call recording and hides the recording notice
  RECORDING_RETENTION_DAYS: z.coerce.number().int().min(7).max(3650).default(90),
  CONTROL_ROOM_PHONE: z.string().max(30).optional(),
  // Road routes on the maps. Off unless one of these is set; without them the map shows a straight line.
  CONTROL_ROOM_LOCATION: z.string().regex(/^-?\d{1,2}(\.\d+)?,\s*-?\d{1,3}(\.\d+)?$/, 'use latitude,longitude').optional(), // where routes start when no guard position is known
  ORS_API_KEY: z.string().min(10).optional(), // openrouteservice.org key
  ROUTING_URL: z.string().url().optional(), // or an OSRM server, ideally your own
  // Google Maps. The browser key draws the map (lock it to your web address); the server key asks for routes. Keep them separate.
  GOOGLE_MAPS_BROWSER_KEY: z.preprocess((v) => v || undefined, z.string().min(10).optional()),
  GOOGLE_MAPS_SERVER_KEY: z.preprocess((v) => v || undefined, z.string().min(10).optional()),
  SEED_DEMO: z.enum(['true', 'false']).optional(),
});

const raw = schema.parse(process.env);

// Test-only fixed key. It can never be used in production (see check below).
const DEV_KEY = Buffer.alloc(32, 7).toString('base64');

function encryptionKey(): Buffer {
  if (building) return Buffer.alloc(32);
  const v = raw.APP_ENCRYPTION_KEY ?? (isProd ? undefined : DEV_KEY);
  if (!v) throw new Error('APP_ENCRYPTION_KEY is required in production');
  const key = Buffer.from(v, 'base64');
  if (key.length !== 32) throw new Error('APP_ENCRYPTION_KEY must be base64 of exactly 32 bytes');
  if (isProd && v === DEV_KEY) throw new Error('APP_ENCRYPTION_KEY must not be the development key');
  return key;
}

function allowedOrigins(): string[] {
  if (building) return [];
  const v = raw.APP_ORIGIN;
  if (v) return v.split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);
  if (isProd) throw new Error('APP_ORIGIN is required in production');
  return ['http://localhost:3000', 'http://localhost:4028', 'http://127.0.0.1:3000', 'http://127.0.0.1:4028'];
}

if (isProd && !building && !raw.DATABASE_URL) throw new Error('DATABASE_URL is required in production');

export const env = {
  isProd,
  isTest,
  databaseUrl: raw.DATABASE_URL,
  // A database on the same machine (as on Hostinger) needs no encryption in transit. Anywhere else does.
  databaseSsl: raw.DATABASE_SSL ?? (isProd && !/@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(raw.DATABASE_URL ?? '') ? 'require' : 'disable'),
  encryptionKey: encryptionKey(),
  allowedOrigins: allowedOrigins(),
  cronSecret: raw.CRON_SECRET,
  smsProvider: raw.SMS_PROVIDER,
  // The assistant is off unless a provider, key and model are all set. Without them every question goes to staff.
  llm: raw.LLM_PROVIDER !== 'none' && raw.LLM_API_KEY && raw.LLM_MODEL
    ? { baseUrl: raw.LLM_BASE_URL ?? 'https://api.x.ai/v1', key: raw.LLM_API_KEY, model: raw.LLM_MODEL }
    : null,
  controlRoomPhone: raw.CONTROL_ROOM_PHONE,
  controlRoomLocation: raw.CONTROL_ROOM_LOCATION ? ((v) => ({ lat: v[0], lng: v[1] }))(raw.CONTROL_ROOM_LOCATION.split(',').map(Number)) : null,
  mapsBrowserKey: raw.GOOGLE_MAPS_BROWSER_KEY ?? null,
  // Google routes may only be shown on a Google map, so the server key is used only when the map key is there too.
  routing: { googleKey: isTest || !raw.GOOGLE_MAPS_BROWSER_KEY ? undefined : raw.GOOGLE_MAPS_SERVER_KEY, orsKey: isTest ? undefined : raw.ORS_API_KEY, osrmUrl: isTest ? undefined : raw.ROUTING_URL?.replace(/\/$/, '') },
  calls: {
    stun: (raw.STUN_URLS ?? 'stun:stun.cloudflare.com:3478').split(',').map((s) => s.trim()).filter(Boolean),
    turn: (raw.TURN_URLS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
    turnSecret: raw.TURN_SECRET,
    turnUser: raw.TURN_USERNAME,
    turnCred: raw.TURN_CREDENTIAL,
    policy: raw.CALL_ICE_POLICY,
  },
  recording: { calls: raw.CALL_RECORDING === 'on', retentionDays: raw.RECORDING_RETENTION_DAYS },
  // Demo data only when asked for, and never in production.
  seedDemo: !isProd && !isTest && raw.SEED_DEMO === 'true',
};
