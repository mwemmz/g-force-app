import 'server-only';
import { getDb } from '../db';
import { audit } from '../audit';
import { can } from '../authz';
import type { Session } from '../auth';
import { HttpError, conflict, forbidden, notFound } from '../http';
import { flushSms, queueSms } from '../sms';

type Row = Record<string, any>;
const COLS = `a.id, a.client_id, a.type, a.status, a.address_text, a.lat, a.lng, a.triggered_at, a.acknowledged_at, a.dispatched_at,
  a.resolved_at, a.escalated_at, a.resolution_note, a.assigned_guard_id,
  u.full_name as client_name, u.client_type, u.company_name, u.phone as client_phone,
  g.full_name as guard_name, g.phone as guard_phone`;
const FROM = `from alerts a join users u on u.id = a.client_id left join guards g on g.id = a.assigned_guard_id`;
const secs = (a: unknown, b: unknown) => (a && b ? Math.max(0, Math.round((new Date(b as string).getTime() - new Date(a as string).getTime()) / 1000)) : null);

export const shapeAlert = (r: Row, staff: boolean) => ({
  id: r.id, type: r.type, status: r.status, addressText: r.address_text, lat: r.lat, lng: r.lng,
  triggeredAt: r.triggered_at, acknowledgedAt: r.acknowledged_at, dispatchedAt: r.dispatched_at, resolvedAt: r.resolved_at,
  escalatedAt: r.escalated_at, resolutionNote: r.resolution_note,
  ackSeconds: secs(r.triggered_at, r.acknowledged_at), resolveSeconds: secs(r.triggered_at, r.resolved_at),
  guard: r.assigned_guard_id ? { id: r.assigned_guard_id, name: r.guard_name, phone: r.guard_phone } : null,
  ...(staff ? { client: { id: r.client_id, name: r.client_name, type: r.client_type, company: r.company_name, phone: r.client_phone } } : {}),
});

export async function createAlert(s: Session, a: { type: string; addressText?: string; lat?: number; lng?: number }, ip: string) {
  const db = await getDb();
  // Guards can only ask for backup; clients cannot send that type.
  if ((s.role === 'guard') !== (a.type === 'backup')) throw new HttpError(400, 'validation', s.role === 'guard' ? 'Guards can only ask for backup.' : 'That alert type is not available.');
  let addr = a.addressText ?? null;
  if (!addr) {
    const b = await db.q<{ site_address: string }>(`select site_address from bookings where client_id = $1 and status in ('assigned','in_progress','confirmed') order by created_at desc limit 1`, [s.userId]);
    addr = b[0]?.site_address ?? null;
    if (!addr && s.role === 'guard') {
      const g = await db.q<{ site: string | null }>(`select g.site from users u join guards g on g.id = u.guard_id where u.id = $1`, [s.userId]);
      addr = g[0]?.site ?? null;
    }
  }
  return db.tx(async (q) => {
    // One open alert per client: pressing SOS twice (or a retry after a bad connection) never creates a flood.
    // Locking the person's row makes presses that arrive at the same moment take turns.
    await q('select id from users where id = $1 for update', [s.userId]);
    const open = await q<Row>(`select a.id from alerts a where a.client_id = $1 and a.status in ('triggered','acknowledged','dispatched') order by a.triggered_at desc limit 1`, [s.userId]);
    if (open.length) {
      const r = await q<Row>(`select ${COLS} ${FROM} where a.id = $1`, [open[0].id]);
      return { ...shapeAlert(r[0], false), duplicate: true };
    }
    const flood = await q<{ n: number }>(`select count(*) as n from alerts where client_id = $1 and triggered_at > now(6) - interval 10 minute`, [s.userId]);
    if (flood[0].n >= 5) throw new HttpError(429, 'rate_limited', 'Too many alerts in a short time. Please call the control room.');
    const rows = await q<Row>(
      `insert into alerts (client_id, type, address_text, lat, lng) values ($1,$2,$3,$4,$5) returning id`,
      [s.userId, a.type, addr, a.lat ?? null, a.lng ?? null],
    );
    await audit(q, { actor: { id: s.userId, role: s.role }, action: 'alert.triggered', entity: 'alert', entityId: rows[0].id, ip, meta: { type: a.type, hasLocation: a.lat !== undefined } });
    const out = await q<Row>(`select ${COLS} ${FROM} where a.id = $1`, [rows[0].id]);
    return { ...shapeAlert(out[0], false), duplicate: false };
  });
}

/**
 * Adds a location to your own open alert that was sent without one. It is found by owner as well as id, so nobody can
 * place another person's alert, and it is only written while empty, so a position already on file is never moved.
 */
export async function addAlertLocation(s: Session, id: string, p: { lat: number; lng: number }, ip: string) {
  const db = await getDb();
  return db.tx(async (q) => {
    const upd = await q(`update alerts set lat = $3, lng = $4 where id = $1 and client_id = $2 and lat is null
        and status in ('triggered','acknowledged','dispatched')`, [id, s.userId, p.lat, p.lng]);
    if (!upd.length) {
      if (!(await q('select 1 from alerts where id = $1 and client_id = $2', [id, s.userId])).length) throw notFound();
      return { saved: false };
    }
    await audit(q, { actor: { id: s.userId, role: s.role }, action: 'alert.located', entity: 'alert', entityId: id, ip });
    return { saved: true };
  });
}

export async function listAlerts(s: Session, o: { limit: number; offset: number; status?: string }) {
  const db = await getDb();
  const staff = can(s.role, 'alert:read_all');
  const where: string[] = [];
  const p: unknown[] = [];
  if (!staff) { p.push(s.userId); where.push(`a.client_id = $${p.length}`); }
  if (o.status === 'open') where.push(`a.status in ('triggered','acknowledged','dispatched')`);
  else if (o.status) { p.push(o.status); where.push(`a.status = $${p.length}`); }
  p.push(o.limit, o.offset);
  const rows = await db.q<Row>(`select ${COLS} ${FROM} ${where.length ? 'where ' + where.join(' and ') : ''} order by a.triggered_at desc limit $${p.length - 1} offset $${p.length}`, p);
  return rows.map((r) => shapeAlert(r, staff));
}

export async function transitionAlert(s: Session, id: string, a: { action: string; guardId?: string; note?: string }, ip: string) {
  if (!can(s.role, 'alert:handle')) throw forbidden();
  const db = await getDb();
  const cur = (await db.q<Row>('select id, status from alerts where id = $1', [id]))[0];
  if (!cur) throw notFound();
  const open = ['triggered', 'acknowledged', 'dispatched'];
  const rules: Record<string, { from: string[]; to: string }> = {
    acknowledge: { from: ['triggered'], to: 'acknowledged' },
    dispatch: { from: ['triggered', 'acknowledged'], to: 'dispatched' },
    resolve: { from: ['acknowledged', 'dispatched'], to: 'resolved' },
    false_alarm: { from: open, to: 'false_alarm' },
  };
  const rule = rules[a.action];
  if (!rule.from.includes(cur.status)) throw conflict(`This alert is already ${cur.status.replace('_', ' ')}.`);
  let guardId: string | null = null;
  if (a.action === 'dispatch') {
    if (!a.guardId) throw new HttpError(400, 'validation', 'Choose a guard to dispatch.');
    const g = await db.q('select 1 from guards where id = $1 and status = $2', [a.guardId, 'active']);
    if (!g.length) throw new HttpError(400, 'validation', 'That guard is not available.');
    guardId = a.guardId;
  }
  const closing = rule.to === 'resolved' || rule.to === 'false_alarm';
  return db.tx(async (q) => {
    const upd = await q(
      `update alerts set status = $3,
         acknowledged_at = case when $3 in ('acknowledged','dispatched') and acknowledged_at is null then now(6) else acknowledged_at end,
         acknowledged_by = case when $3 in ('acknowledged','dispatched') and acknowledged_by is null then $5 else acknowledged_by end,
         dispatched_at = case when $3 = 'dispatched' then now(6) else dispatched_at end,
         assigned_guard_id = coalesce($4, assigned_guard_id),
         resolved_at = case when $6 then now(6) else resolved_at end,
         resolved_by = case when $6 then $5 else resolved_by end,
         resolution_note = case when $6 then $7 else resolution_note end
       where id = $1 and status = $2`,
      [id, cur.status, rule.to, guardId, s.userId, closing, a.note ?? null],
    );
    if (!upd.length) throw conflict('Someone else just updated this alert. Refresh and try again.');
    await audit(q, { actor: { id: s.userId, role: s.role }, action: `alert.${a.action}`, entity: 'alert', entityId: id, ip, meta: { from: cur.status, to: rule.to, guardId } });
    const out = await q<Row>(`select ${COLS} ${FROM} where a.id = $1`, [id]);
    return shapeAlert(out[0], true);
  });
}

export const ESCALATE_AFTER_SECONDS = 60;

/**
 * Alerts nobody has acknowledged after 60 seconds are escalated: the on-call supervisors are sent an SMS.
 * Runs on every control-room poll and from the protected /api/internal/escalate endpoint, so a quiet room still escalates.
 */
export async function escalateOverdueAlerts(): Promise<number> {
  const db = await getDb();
  const n = await db.tx(async (q) => {
    // Rows another request is already escalating are skipped, so nobody is texted twice.
    const due = await q<{ id: string; type: string; address_text: string | null }>(
      `select id, type, address_text from alerts
        where status = 'triggered' and escalated_at is null and triggered_at < now(6) - interval $1 second for update skip locked`,
      [ESCALATE_AFTER_SECONDS],
    );
    if (due.length) await q('update alerts set escalated_at = now(6) where id in ($1)', [due.map((d) => d.id)]);
    if (!due.length) return 0;
    const sup = await q<{ phone: string }>(`select phone from users where role in ('supervisor','admin') and on_call and status = 'active' and phone is not null`);
    for (const d of due) {
      for (const p of sup) await queueSms(q, p.phone, `G-Force: ${d.type.toUpperCase()} alert not acknowledged for ${ESCALATE_AFTER_SECONDS}s${d.address_text ? ' at ' + d.address_text.slice(0, 80) : ''}. Open the control room.`, 'alert_escalation', d.id);
      await audit(q, { action: 'alert.escalated', entity: 'alert', entityId: d.id, meta: { smsRecipients: sup.length } });
    }
    return due.length;
  });
  if (n) await flushSms(db.q);
  return n;
}
