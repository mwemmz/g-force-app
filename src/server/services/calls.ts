import 'server-only';
import { createHmac } from 'node:crypto';
import { getDb } from '../db';
import { audit } from '../audit';
import type { Session } from '../auth';
import { HttpError, conflict, forbidden, notFound } from '../http';
import { isStaff } from '../authz';
import { env } from '../env';

type Row = Record<string, any>;
const RING_SECONDS = 45;
const LOST_SECONDS = 40;
const MAX_SIGNALS = 300;

const FROM = `from calls c join users u on u.id = c.client_id`;
const COLS = `c.id, c.client_id, c.staff_id, c.alert_id, c.initiated_by, c.status, c.created_at, c.answered_at, c.recorded, u.full_name as client_name, u.company_name`;

/** Ends calls nobody answered and calls where one side stopped checking in (closed tab, lost signal). */
async function expire() {
  const db = await getDb();
  await db.q(`update calls set status = 'missed', ended_at = now(), end_reason = 'no_answer' where status = 'ringing' and created_at < now() - interval '${RING_SECONDS} seconds'`);
  await db.q(
    `update calls set status = 'ended', ended_at = now(), end_reason = 'connection_lost'
      where status = 'active' and (answered_at < now() - interval '2 hours'
        or least(coalesce(client_seen_at, answered_at), coalesce(staff_seen_at, answered_at)) < now() - interval '${LOST_SECONDS} seconds')`);
  if (Math.random() < 0.02) await db.q(`delete from call_signals where call_id in (select id from calls where ended_at < now() - interval '1 day')`);
}

const shape = (r: Row, s: Session) => {
  const staff = isStaff(s.role);
  return {
    id: r.id as string, status: r.status as string, initiatedBy: r.initiated_by as 'client' | 'staff', alertId: r.alert_id as string | null,
    createdAt: r.created_at, answeredAt: r.answered_at, recorded: !!r.recorded,
    mine: staff ? r.staff_id === s.userId : true,
    peer: staff ? ((r.company_name ?? r.client_name) as string) : 'G-Force control room',
    ...(staff ? { clientId: r.client_id as string } : {}),
  };
};

const isParticipant = (r: Row, s: Session) => (isStaff(s.role) ? r.staff_id === s.userId : r.client_id === s.userId);

/** STUN/TURN servers for the browser. TURN logins are short-lived, so a copied page source is worthless after an hour. */
export function iceConfig(s: Session) {
  const c = env.calls;
  const iceServers: { urls: string[]; username?: string; credential?: string }[] = [];
  if (c.stun.length) iceServers.push({ urls: c.stun });
  let turn = false;
  if (c.turn.length && c.turnSecret) {
    const username = `${Math.floor(Date.now() / 1000) + 3600}:${s.userId}`;
    iceServers.push({ urls: c.turn, username, credential: createHmac('sha1', c.turnSecret).update(username).digest('base64') });
    turn = true;
  } else if (c.turn.length && c.turnUser && c.turnCred) {
    iceServers.push({ urls: c.turn, username: c.turnUser, credential: c.turnCred });
    turn = true;
  }
  // With a relay server, all audio goes through it: calls work behind mobile networks and neither side sees the other's address.
  const relayOnly = c.policy ? c.policy === 'relay' : turn;
  return { iceServers, relayOnly: relayOnly && turn, relayAvailable: turn, fallbackPhone: env.controlRoomPhone ?? null };
}

export async function currentCalls(s: Session) {
  await expire();
  const db = await getDb();
  let rows: Row[];
  if (isStaff(s.role)) {
    rows = await db.q<Row>(
      `select ${COLS} ${FROM} where c.status in ('ringing','active') and (c.staff_id = $1 or (c.status = 'ringing' and c.initiated_by = 'client' and c.staff_id is null)) order by c.created_at`, [s.userId]);
    await db.q(`update calls set staff_seen_at = now() where staff_id = $1 and status = 'active'`, [s.userId]);
  } else {
    rows = await db.q<Row>(`select ${COLS} ${FROM} where c.client_id = $1 and c.status in ('ringing','active') order by c.created_at`, [s.userId]);
    await db.q(`update calls set client_seen_at = now() where client_id = $1 and status = 'active'`, [s.userId]);
  }
  return { calls: rows.map((r) => shape(r, s)) };
}

export async function startCall(s: Session, i: { alertId?: string; clientId?: string }, ip: string) {
  await expire();
  const db = await getDb();
  const staff = isStaff(s.role);
  const recent = await db.q<{ n: number }>(`select count(*)::int as n from calls where created_at > now() - interval '1 hour' and ${staff ? 'staff_id' : 'client_id'} = $1`, [s.userId]);
  if (recent[0].n >= (staff ? 60 : 12)) throw new HttpError(429, 'rate_limited', 'Too many calls in the last hour. Please try again later.');

  let clientId = s.userId;
  let alertId = i.alertId ?? null;
  if (staff) {
    if (!i.clientId) throw new HttpError(400, 'validation', 'Choose who to call.');
    clientId = i.clientId;
    const ok = await db.q<Row>(
      `select 1 from users u where u.id = $1 and u.role in ('client','guard') and u.status = 'active'
         and (exists (select 1 from alerts a where a.client_id = u.id and a.status in ('triggered','acknowledged','dispatched'))
           or exists (select 1 from bookings b where b.client_id = u.id and b.status in ('confirmed','assigned','in_progress')))`, [clientId]);
    // Staff can only ring a client who has an open emergency or a live booking.
    if (!ok[0]) throw forbidden();
  }
  if (alertId) {
    const a = await db.q<Row>('select id from alerts where id = $1 and client_id = $2', [alertId, clientId]);
    if (!a[0]) alertId = null;
  } else {
    const a = await db.q<Row>(`select id from alerts where client_id = $1 and status in ('triggered','acknowledged','dispatched') order by triggered_at desc limit 1`, [clientId]);
    alertId = a[0]?.id ?? null;
  }
  const live = await db.q<Row>(`select ${COLS} ${FROM} where c.client_id = $1 and c.status in ('ringing','active')`, [clientId]);
  if (live[0]) {
    // The client pressing "call" while the control room is already ringing them simply means "answer".
    if (!staff || live[0].staff_id === s.userId) return shape(live[0], s);
    throw conflict('This client is already on a call.');
  }
  let id: string;
  try {
    const r = await db.q<Row>(
      `insert into calls (client_id, staff_id, alert_id, initiated_by, recorded, client_seen_at, staff_seen_at) values ($1,$2,$3,$4,$5, now(), now()) returning id`,
      [clientId, staff ? s.userId : null, alertId, staff ? 'staff' : 'client', env.recording.calls]);
    id = r[0].id;
  } catch { throw conflict('This client is already on a call.'); }
  await audit(db.q, { actor: { id: s.userId, role: s.role }, action: 'call.started', entity: 'call', entityId: id, ip, meta: { by: staff ? 'staff' : 'client', hasAlert: !!alertId } });
  const out = await db.q<Row>(`select ${COLS} ${FROM} where c.id = $1`, [id]);
  return shape(out[0], s);
}

export async function answerCall(s: Session, id: string, ip: string) {
  await expire();
  const db = await getDb();
  const staff = isStaff(s.role);
  // One statement decides who answers, so two staff pressing Accept together cannot both get the call.
  const r = staff
    ? await db.q<Row>(`update calls set status = 'active', staff_id = $2, answered_at = now(), client_seen_at = now(), staff_seen_at = now()
                         where id = $1 and status = 'ringing' and initiated_by = 'client' and staff_id is null returning id`, [id, s.userId])
    : await db.q<Row>(`update calls set status = 'active', answered_at = now(), client_seen_at = now(), staff_seen_at = now()
                         where id = $1 and client_id = $2 and status = 'ringing' and initiated_by = 'staff' returning id`, [id, s.userId]);
  if (!r[0]) throw conflict('This call was already answered or has ended.');
  await audit(db.q, { actor: { id: s.userId, role: s.role }, action: 'call.answered', entity: 'call', entityId: id, ip });
  const out = await db.q<Row>(`select ${COLS} ${FROM} where c.id = $1`, [id]);
  return shape(out[0], s);
}

export async function endCall(s: Session, id: string, ip: string) {
  await expire();
  const db = await getDb();
  const rows = await db.q<Row>(`select ${COLS} ${FROM} where c.id = $1`, [id]);
  const c = rows[0];
  if (!c || !isParticipant(c, s)) throw notFound();
  if (c.status !== 'ringing' && c.status !== 'active') return { status: c.status as string };
  const callerIsStaff = c.initiated_by === 'staff';
  const iAmCaller = isStaff(s.role) === callerIsStaff;
  const [status, reason] = c.status === 'active' ? ['ended', 'hangup'] : iAmCaller ? ['ended', 'cancelled'] : ['declined', 'declined'];
  await db.q(`update calls set status = $2, end_reason = $3, ended_at = now() where id = $1 and status in ('ringing','active')`, [id, status, reason]);
  await audit(db.q, { actor: { id: s.userId, role: s.role }, action: 'call.ended', entity: 'call', entityId: id, ip, meta: { reason } });
  return { status };
}

export async function postSignal(s: Session, id: string, kind: string, payload: string) {
  await expire();
  const db = await getDb();
  const rows = await db.q<Row>(`select ${COLS} ${FROM} where c.id = $1`, [id]);
  const c = rows[0];
  if (!c || !isParticipant(c, s)) throw notFound();
  if (c.status !== 'active') throw conflict('The call is not connected.');
  try { JSON.parse(payload); } catch { throw new HttpError(400, 'validation', 'Bad signal.'); }
  const n = await db.q<{ n: number }>('select count(*)::int as n from call_signals where call_id = $1', [id]);
  if (n[0].n >= MAX_SIGNALS) throw new HttpError(429, 'rate_limited', 'Too many connection messages.');
  await db.q('insert into call_signals (call_id, from_side, kind, payload) values ($1,$2,$3,$4)', [id, isStaff(s.role) ? 'staff' : 'client', kind, payload]);
  return { ok: true };
}

export async function getSignals(s: Session, id: string, after: number) {
  await expire();
  const db = await getDb();
  const rows = await db.q<Row>(`select ${COLS} ${FROM} where c.id = $1`, [id]);
  const c = rows[0];
  if (!c || !isParticipant(c, s)) throw notFound();
  const staff = isStaff(s.role);
  if (c.status === 'active') await db.q(`update calls set ${staff ? 'staff_seen_at' : 'client_seen_at'} = now() where id = $1`, [id]);
  const sig = await db.q<Row>(
    `select seq, kind, payload from call_signals where call_id = $1 and seq > $2 and from_side <> $3 order by seq limit 100`, [id, after, staff ? 'staff' : 'client']);
  return { status: c.status as string, signals: sig.map((r) => ({ seq: Number(r.seq), kind: r.kind as string, payload: r.payload as string })) };
}
