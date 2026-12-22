'use client';

import React, { useState } from 'react';
import GroupChat from '@/components/GroupChat';
import { Building2, Messages, UserRound, Users } from '@/components/icons';
import { api, errorText } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import { ErrorNote, Field, btnGhost, btnPrimary, inputCls } from '@/components/ui/Field';

type Group = { id: string; name: string; kind: string; kindLabel: string; posting: 'staff_only' | 'everyone'; archived: boolean; memberCount?: number; unread: number; last: { body: string; at: string } | null };
type Client = { id: string; fullName: string; company: string | null; type: string };
const KINDS = [
  { v: 'all_corporate', label: 'All corporate clients', icon: Building2 },
  { v: 'all_individual', label: 'All individual clients', icon: UserRound },
  { v: 'all_clients', label: 'Every client', icon: Users },
  { v: 'special', label: 'Special group (I choose who)', icon: Messages },
] as const;

export default function MessagesPanel({ canManage }: { canManage: boolean }) {
  const groups = usePoll<Group[]>('/chat/groups', 8000);
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // One tap for the two groups the control room needs most, so nobody starts from a blank page.
  const starter = async () => {
    setBusy(true); setErr(null);
    try {
      await api('/chat/groups', { body: { name: 'Corporate clients', kind: 'all_corporate', posting: 'staff_only' } });
      await api('/chat/groups', { body: { name: 'Individual clients', kind: 'all_individual', posting: 'staff_only' } });
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); groups.reload(); }
  };
  return (
    <div className="mx-auto max-w-screen-xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-sm text-muted-foreground">Groups for all corporate clients, all individual clients, or a special list. Clients see only the groups they belong to.</p></div>
        {canManage && <button className={btnPrimary} onClick={() => setCreating((v) => !v)}>{creating ? 'Close' : 'New group'}</button>}
      </div>
      <ErrorNote text={err ?? groups.error} />
      {creating && canManage && <CreateGroup onDone={(id) => { setCreating(false); groups.reload(); if (id) setOpen(id); }} />}
      <div className="grid gap-4 md:grid-cols-[20rem_1fr]">
        <ul className={`space-y-2 ${open ? 'hidden md:block' : ''}`} aria-label="Groups">
          {groups.data?.map((g) => (
            <li key={g.id}><button onClick={() => setOpen(g.id)} className={`w-full rounded-2xl border p-3 text-left ${open === g.id ? 'border-gold bg-muted' : 'border-border bg-card hover:bg-muted'}`}>
              <span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-bold text-foreground">{g.name}</span>{g.unread > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-danger-solid px-1.5 text-2xs font-extrabold leading-5 text-white">{g.unread}</span>}</span>
              <span className="block text-2xs text-muted-foreground">{g.kindLabel}{g.memberCount != null ? ` · ${g.memberCount} member${g.memberCount === 1 ? '' : 's'}` : ''}{g.archived ? ' · Closed' : ''}</span>
              {g.last && <span className="mt-1 block truncate text-xs text-muted-foreground">{g.last.body}</span>}
            </button></li>
          ))}
          {groups.data && !groups.data.length && <li className="rounded-2xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">No groups yet.{canManage ? <span className="mt-3 block"><button className={btnPrimary} disabled={busy} onClick={starter}>Create corporate and individual groups</button><span className="mt-2 block text-xs">Both start as announcements only.</span></span> : ' A supervisor can create them.'}</li>}
        </ul>
        <div>
          {open ? <div className="space-y-3">
            <GroupChat key={open} groupId={open} staff canManage={canManage} onBack={() => { setOpen(null); groups.reload(); }} />
            {canManage && <GroupAdmin key={`a${open}`} id={open} group={groups.data?.find((g) => g.id === open)} onChange={groups.reload} />}
          </div> : <div className="hidden rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground md:block">Choose a group to read it and write to it.</div>}
        </div>
      </div>
    </div>
  );
}

function ClientPicker({ chosen, setChosen }: { chosen: string[]; setChosen: (v: string[]) => void }) {
  const [q, setQ] = useState('');
  const { data } = usePoll<{ items: Client[] }>(`/clients?limit=100${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ''}`, 60000);
  const toggle = (id: string) => setChosen(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
  return (
    <div className="space-y-2">
      <input className={inputCls} placeholder="Search clients to add" value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} aria-label="Search clients" />
      <ul className="max-h-48 overflow-y-auto rounded-lg border border-border">
        {data?.items.map((c) => <li key={c.id}><label className="flex min-h-11 cursor-pointer items-center gap-2.5 border-b border-border px-3 text-xs last:border-0 hover:bg-muted"><input type="checkbox" checked={chosen.includes(c.id)} onChange={() => toggle(c.id)} /><span className="font-bold text-foreground">{c.company || c.fullName}</span><span className="text-muted-foreground">{c.type === 'corporate' ? 'Corporate' : 'Individual'}</span></label></li>)}
      </ul>
      <p className="text-2xs text-muted-foreground">{chosen.length} chosen{data && data.items.length >= 100 ? '. Showing the first 100: search to find others.' : ''}</p>
    </div>
  );
}

function CreateGroup({ onDone }: { onDone: (id?: string) => void }) {
  const [f, setF] = useState({ name: '', description: '', kind: 'all_corporate', posting: 'staff_only' });
  const [members, setMembers] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    try { const r = await api<{ id: string }>('/chat/groups', { body: { name: f.name, description: f.description || undefined, kind: f.kind, posting: f.posting, ...(f.kind === 'special' ? { memberIds: members } : {}) } }); onDone(r.id); } catch (e2) { setErr(errorText(e2)); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-border bg-card p-4" aria-label="New group">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Group name"><input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required minLength={2} maxLength={80} placeholder="For example: Corporate clients" /></Field>
        <Field label="Who is in it"><select className={inputCls} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{KINDS.map((k) => <option key={k.v} value={k.v}>{k.label}</option>)}</select></Field>
        <Field label="Short description (optional)"><input className={inputCls} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} maxLength={300} /></Field>
        <Field label="Who can write" hint="Announcements keep the group quiet. Clients can read but not reply."><select className={inputCls} value={f.posting} onChange={(e) => setF({ ...f, posting: e.target.value })}><option value="staff_only">Only G-Force (announcements)</option><option value="everyone">Everyone in the group</option></select></Field>
      </div>
      {f.kind === 'special' ? <ClientPicker chosen={members} setChosen={setMembers} /> : <p className="text-xs text-muted-foreground">New clients of this type join automatically.</p>}
      <ErrorNote text={err} />
      <div className="flex gap-2"><button className={btnPrimary} disabled={busy || (f.kind === 'special' && !members.length)}>Create group</button><button type="button" className={btnGhost} onClick={() => onDone()}>Cancel</button></div>
    </form>
  );
}

function GroupAdmin({ id, group, onChange }: { id: string; group?: Group; onChange: () => void }) {
  const [adding, setAdding] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const patch = async (body: object) => { setErr(null); try { await api(`/chat/groups/${id}`, { method: 'PATCH', body }); onChange(); return true; } catch (e) { setErr(errorText(e)); return false; } };
  const members = usePollMembers(id);
  if (!group) return null;
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4" aria-label="Group settings">
      <h3 className="text-sm font-bold text-foreground">Group settings</h3>
      <ErrorNote text={err} />
      <div className="flex flex-wrap gap-2">
        <button className={btnGhost} onClick={() => patch({ posting: group.posting === 'staff_only' ? 'everyone' : 'staff_only' })}>{group.posting === 'staff_only' ? 'Let clients reply' : 'Make announcements only'}</button>
        <button className={btnGhost} onClick={() => { if (group.archived || confirm('Close this group? Clients will no longer see it.')) patch({ archived: !group.archived }); }}>{group.archived ? 'Open group again' : 'Close group'}</button>
        {group.kind === 'special' && <button className={btnGhost} onClick={() => setAdding((v) => !v)}>{adding ? 'Hide member list' : 'Add people'}</button>}
      </div>
      {group.kind === 'special' && adding && <div className="space-y-2"><ClientPicker chosen={chosen} setChosen={setChosen} /><button className={btnPrimary} disabled={!chosen.length} onClick={async () => { if (await patch({ addMembers: chosen })) { setChosen([]); setAdding(false); members.reload(); } }}>Add {chosen.length || ''} to group</button></div>}
      {group.kind === 'special' && members.data && <ul className="flex flex-wrap gap-1.5">{members.data.members.map((m) => <li key={m.id} className="flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-2xs font-bold text-foreground">{m.company || m.name}<button aria-label={`Remove ${m.name}`} className="-mr-1.5 grid h-7 w-7 place-items-center rounded-full text-sm text-muted-foreground hover:bg-muted hover:text-danger" onClick={async () => { if (confirm(`Remove ${m.company || m.name} from this group?`) && await patch({ removeMembers: [m.id] })) members.reload(); }}>x</button></li>)}</ul>}
    </section>
  );
}
function usePollMembers(id: string) { return usePoll<{ members: { id: string; name: string; company: string | null }[] }>(`/chat/groups/${id}`, 20000); }
