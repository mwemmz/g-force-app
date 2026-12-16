import 'server-only';
import type { Q } from './db';

const SECRET_KEYS = /pass|secret|token|code|hash|cookie|authorization/i;

export interface AuditInput {
  actor?: { id: string; role: string } | null;
  action: string;
  entity?: string;
  entityId?: string;
  ip?: string;
  meta?: Record<string, unknown>;
}

/** Appends one row to the append-only audit log. Secret-looking metadata keys are dropped, never stored. */
export async function audit(q: Q, a: AuditInput): Promise<void> {
  const meta: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(a.meta ?? {})) if (!SECRET_KEYS.test(k)) meta[k] = v;
  await q(
    `insert into audit_log (actor_id, actor_role, action, entity, entity_id, ip, meta) values ($1,$2,$3,$4,$5,$6,$7::jsonb)`,
    [a.actor?.id ?? null, a.actor?.role ?? null, a.action, a.entity ?? null, a.entityId ?? null, a.ip ?? null, JSON.stringify(meta)],
  );
}
