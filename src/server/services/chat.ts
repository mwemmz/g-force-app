import 'server-only';
import { notify } from '../push';
import { getDb } from '../db';
import { audit } from '../audit';
import { can } from '../authz';
import type { Session } from '../auth';
import { HttpError, forbidden, notFound, tooMany } from '../http';

type Row = Record<string, any>;
const KIND_LABEL: Record<string, string> = { all_clients: 'All clients', all_individual: 'Individual clients', all_corporate: 'Corporate clients', special: 'Special group' };

const groupShape = (r: Row) => ({
  id: r.id, name: r.name, description: r.description, kind: r.kind as string, kindLabel: KIND_LABEL[r.kind], posting: r.posting as 'staff_only' | 'everyone',
  archived: r.archived, createdAt: r.created_at,
  memberCount: r.member_count ?? undefined, unread: r.unread ?? 0,
  last: r.last_body ? { body: String(r.last_body).slice(0, 140), at: r.last_at } : null,
});

// Who is in a group. The three built-in kinds follow the client list; a special group has named members.
const IS_MEMBER = `(g.kind = 'all_clients' or (g.kind = 'all_individual' and u.client_type = 'individual') or (g.kind = 'all_corporate' and u.client_type = 'corporate')
  or (g.kind = 'special' and exists (select 1 from chat_group_members m where m.group_id = g.id and m.user_id = u.id)))`;

async function accessOf(s: Session, groupId: string) {
  const db = await getDb();
  const g = (await db.q<Row>('select * from chat_groups where id = $1', [groupId]))[0];
  if (!g) throw notFound();
  if (can(s.role, 'chat:post')) return g; // control-room staff can open any group
  if (g.archived) throw notFound();
  const m = await db.q<Row>(`select 1 from chat_groups g join users u on u.id = $2 where g.id = $1 and u.role = 'client' and u.status = 'active' and ${IS_MEMBER}`, [groupId, s.userId]);
  if (!m.length) throw notFound(); // not a member: the group does not exist as far as they can tell
  return g;
}

export async function listGroups(s: Session) {
  const db = await getDb();
  const staff = can(s.role, 'chat:post');
  const base = `select g.*,
      case g.kind when 'special' then (select count(*)::int from chat_group_members m join users mu on mu.id = m.user_id where m.group_id = g.id and mu.status = 'active')
        when 'all_individual' then (select count(*)::int from users where role = 'client' and status = 'active' and client_type = 'individual')
        when 'all_corporate' then (select count(*)::int from users where role = 'client' and status = 'active' and client_type = 'corporate')
        else (select count(*)::int from users where role = 'client' and status = 'active') end as member_count,
      (select body from chat_messages x where x.group_id = g.id and x.deleted_at is null order by seq desc limit 1) as last_body,
      (select created_at from chat_messages x where x.group_id = g.id and x.deleted_at is null order by seq desc limit 1) as last_at,
      (select count(*)::int from chat_messages x where x.group_id = g.id and x.deleted_at is null and x.sender_id is distinct from $1
         and x.seq > coalesce((select last_seq from chat_reads r where r.group_id = g.id and r.user_id = $1), 0)) as unread`;
  const rows = staff
    ? await db.q<Row>(`${base} from chat_groups g order by g.archived, coalesce((select max(created_at) from chat_messages x where x.group_id = g.id), g.created_at) desc limit 200`, [s.userId])
    : await db.q<Row>(`${base} from chat_groups g join users u on u.id = $1 where not g.archived and u.status = 'active' and ${IS_MEMBER} order by coalesce((select max(created_at) from chat_messages x where x.group_id = g.id), g.created_at) desc limit 100`, [s.userId]);
  return rows.map(groupShape);
}

export async function createGroup(s: Session, b: { name: string; description?: string; kind: string; posting: string; memberIds?: string[] }, ip: string) {
  if (b.kind !== 'special' && b.memberIds?.length) throw new HttpError(400, 'validation', 'Only special groups have a chosen member list.');
  const db = await getDb();
  return db.tx(async (q) => {
    const dup = await q<Row>(`select 1 from chat_groups where lower(name) = lower($1) and not archived`, [b.name]);
    if (dup.length) throw new HttpError(409, 'conflict', 'A group with this name already exists.');
    const r = await q<Row>(`insert into chat_groups (name, description, kind, posting, created_by) values ($1,$2,$3,$4,$5) returning id`, [b.name, b.description || null, b.kind, b.posting, s.userId]);
    if (b.kind === 'special' && b.memberIds?.length) {
      await q(`insert into chat_group_members (group_id, user_id) select $1, u.id from users u where u.id = any($2::uuid[]) and u.role = 'client' on conflict do nothing`, [r[0].id, b.memberIds]);
    }
    await audit(q, { actor: { id: s.userId, role: s.role }, action: 'chat.group_created', entity: 'chat_group', entityId: r[0].id, ip, meta: { kind: b.kind, posting: b.posting } });
    return { id: r[0].id };
  });
}

export async function updateGroup(s: Session, id: string, b: { name?: string; description?: string | null; posting?: string; archived?: boolean; addMembers?: string[]; removeMembers?: string[] }, ip: string) {
  const db = await getDb();
  return db.tx(async (q) => {
    const g = (await q<Row>('select * from chat_groups where id = $1 for update', [id]))[0];
    if (!g) throw notFound();
    if ((b.addMembers?.length || b.removeMembers?.length) && g.kind !== 'special') throw new HttpError(400, 'validation', 'Members of this group follow the client list automatically.');
    if (b.name !== undefined || b.description !== undefined || b.posting !== undefined || b.archived !== undefined) {
      await q(`update chat_groups set name = coalesce($2, name), description = case when $3 then $4 else description end, posting = coalesce($5, posting), archived = coalesce($6, archived) where id = $1`,
        [id, b.name ?? null, b.description !== undefined, b.description ?? null, b.posting ?? null, b.archived ?? null]);
    }
    if (b.addMembers?.length) await q(`insert into chat_group_members (group_id, user_id) select $1, u.id from users u where u.id = any($2::uuid[]) and u.role = 'client' on conflict do nothing`, [id, b.addMembers]);
    if (b.removeMembers?.length) await q(`delete from chat_group_members where group_id = $1 and user_id = any($2::uuid[])`, [id, b.removeMembers]);
    await audit(q, { actor: { id: s.userId, role: s.role }, action: 'chat.group_updated', entity: 'chat_group', entityId: id, ip, meta: { fields: Object.keys(b), added: b.addMembers?.length ?? 0, removed: b.removeMembers?.length ?? 0 } });
    return { ok: true };
  });
}

/** One group with its recent messages. Opening it marks it read for this person. */
export async function getGroup(s: Session, id: string, after?: number) {
  const g = await accessOf(s, id);
  const db = await getDb();
  const staff = can(s.role, 'chat:post');
  const rows = await db.q<Row>(
    `select * from (select m.id, m.seq::int as seq, m.body, m.pinned, m.created_at, m.sender_id, u.full_name, u.role, u.company_name
        from chat_messages m left join users u on u.id = m.sender_id where m.group_id = $1 and m.deleted_at is null and ($2::bigint is null or m.seq > $2)
        order by m.seq desc limit 100) t order by seq`, [id, after ?? null]);
  const top = rows.length ? rows[rows.length - 1].seq : null;
  if (top) await db.q(`insert into chat_reads (group_id, user_id, last_seq) values ($1,$2,$3) on conflict (group_id, user_id) do update set last_seq = greatest(chat_reads.last_seq, excluded.last_seq)`, [id, s.userId, top]);
  const members = staff && g.kind === 'special'
    ? await db.q<Row>(`select u.id, u.full_name, u.company_name, u.client_type from chat_group_members m join users u on u.id = m.user_id where m.group_id = $1 order by u.full_name`, [id])
    : [];
  const memberCount = staff
    ? (await db.q<Row>(`select count(*)::int as n from chat_groups g join users u on u.role = 'client' and u.status = 'active' and ${IS_MEMBER} where g.id = $1`, [id]))[0].n
    : undefined;
  return {
    group: { memberCount, id: g.id, name: g.name, description: g.description, kind: g.kind, kindLabel: KIND_LABEL[g.kind], posting: g.posting, archived: g.archived },
    canPost: staff ? !g.archived : (g.posting === 'everyone' && !g.archived),
    members: members.map((m) => ({ id: m.id, name: m.full_name, company: m.company_name, type: m.client_type })),
    messages: rows.map((m) => {
      const fromStaff = m.role && m.role !== 'client';
      const mine = m.sender_id === s.userId;
      // Clients never see other clients' names. Staff see everyone.
      const name = fromStaff ? 'G-Force' : mine ? 'You' : staff ? (m.company_name || m.full_name) : 'Another member';
      return { id: m.id, seq: m.seq, body: m.body, pinned: m.pinned, at: m.created_at, sender: { name, staff: !!fromStaff, mine } };
    }),
  };
}

export async function sendMessage(s: Session, id: string, b: { body: string; pinned?: boolean }, ip: string) {
  const g = await accessOf(s, id);
  const staff = can(s.role, 'chat:post');
  if (g.archived) throw new HttpError(409, 'conflict', 'This group is archived.');
  if (!staff && g.posting !== 'everyone') throw forbidden(); // announcement-only group
  if (b.pinned && !staff) throw forbidden();
  const db = await getDb();
  const lim = staff ? 60 : 12;
  const recent = await db.q<Row>(`select count(*)::int as n from chat_messages where sender_id = $1 and created_at > now() - interval '10 minutes'`, [s.userId]);
  if (recent[0].n >= lim) throw tooMany('You are sending messages very quickly. Please wait a few minutes.');
  const saved = await db.tx(async (q) => {
    const r = await q<Row>(`insert into chat_messages (group_id, sender_id, body, pinned) values ($1,$2,$3,$4) returning id, seq::int as seq, created_at`, [id, s.userId, b.body, !!b.pinned]);
    await q(`insert into chat_reads (group_id, user_id, last_seq) values ($1,$2,$3) on conflict (group_id, user_id) do update set last_seq = greatest(chat_reads.last_seq, excluded.last_seq)`, [id, s.userId, r[0].seq]);
    // Message text is never written to the audit log.
    await audit(q, { actor: { id: s.userId, role: s.role }, action: 'chat.message', entity: 'chat_group', entityId: id, ip, meta: { groupName: g.name, pinned: !!b.pinned } });
    return { id: r[0].id, seq: r[0].seq, at: r[0].created_at };
  });
  // Only G-Force posts alert people. Clients chatting in an open group would otherwise buzz everyone's phone.
  if (staff) {
    const to = await db.q<Row>(`select u.id from chat_groups g join users u on u.role = 'client' and u.status = 'active' and ${IS_MEMBER} where g.id = $1`, [id]);
    notify(to.map((u) => u.id as string), { body: 'You have a new message from G-Force.', url: '/client-dashboard/messages', tag: 'gf-group' });
  }
  return saved;
}

export async function deleteMessage(s: Session, groupId: string, messageId: string, ip: string) {
  const db = await getDb();
  return db.tx(async (q) => {
    const r = await q<Row>(`update chat_messages set deleted_at = now() where id = $1 and group_id = $2 and deleted_at is null returning id`, [messageId, groupId]);
    if (!r.length) throw notFound();
    await audit(q, { actor: { id: s.userId, role: s.role }, action: 'chat.message_deleted', entity: 'chat_group', entityId: groupId, ip });
    return { ok: true };
  });
}
