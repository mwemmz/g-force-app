'use client';

import React, { useState } from 'react';
import { api, errorText, fmtDateTime } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import { ErrorNote } from '@/components/ui/Field';

type Row = { id: string; status: string; dueAt: string | null; updatedAt: string; client: { name: string; type: string | null; company: string | null }; lastQuestion: string | null };
type Thread = { id: string; status: string; dueAt: string | null; clientName: string; messages: { id: string; sender: string; body: string; createdAt: string }[] };
const LABEL: Record<string, string> = { needs_staff: 'Needs reply', open: 'Assistant', answered: 'Answered', closed: 'Closed' };

export default function SupportInbox() {
  const [filter, setFilter] = useState<'needs_staff' | 'all'>('needs_staff');
  const list = usePoll<Row[]>(filter === 'all' ? '/support/threads' : '/support/threads?status=needs_staff', 15000);
  const [sel, setSel] = useState<string | null>(null);
  const [th, setTh] = useState<Thread | null>(null);
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function open(id: string) { setSel(id); setErr(null); try { setTh(await api<Thread>('/support/threads/' + id)); } catch (e) { setErr(errorText(e)); } }
  async function reply(close: boolean) {
    if (!sel || !text.trim()) return;
    setBusy(true); setErr(null);
    try { setTh(await api<Thread>('/support/threads/' + sel, { body: { body: text.trim(), close } })); setText(''); list.reload(); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  }

  const rows = list.data ?? [];
  const overdue = (r: Row) => r.status === 'needs_staff' && r.dueAt && new Date(r.dueAt).getTime() < Date.now();
  return (
    <div className="grid gap-5 lg:grid-cols-5">
      <section aria-label="Questions" className="gf-panel p-4 lg:col-span-2">
        <div className="mb-3 flex gap-2" role="tablist" aria-label="Filter">
          {([['needs_staff', 'Needs reply'], ['all', 'All']] as const).map(([id, l]) => <button key={id} role="tab" aria-selected={filter === id} onClick={() => setFilter(id)} className={`min-h-10 rounded-lg px-4 text-xs font-bold ${filter === id ? 'bg-[#f4b400] text-[#05080f]' : 'border border-white/20 text-foreground'}`}>{l}</button>)}
        </div>
        <ErrorNote text={list.error} />
        {list.data && rows.length === 0 && <p className="text-sm text-muted-foreground">{filter === 'all' ? 'No conversations yet.' : 'Nothing is waiting for a reply.'}</p>}
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id}><button onClick={() => open(r.id)} aria-current={sel === r.id} className={`w-full rounded-lg border p-3 text-left ${sel === r.id ? 'border-[#f4b400]/70 bg-muted' : 'border-border hover:bg-muted'}`}>
              <span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-extrabold text-foreground">{r.client.company ?? r.client.name}</span><span className={`shrink-0 rounded-md px-2 py-0.5 text-2xs font-bold ${overdue(r) ? 'bg-[#e5251d] text-foreground' : r.status === 'needs_staff' ? 'bg-[#f4b400] text-[#05080f]' : 'bg-muted text-foreground'}`}>{overdue(r) ? 'Overdue' : LABEL[r.status]}</span></span>
              <span className="mt-1 line-clamp-2 block text-xs text-muted-foreground">{r.lastQuestion ?? ''}</span>
              <span className="mt-1 block text-2xs text-muted-foreground">{r.dueAt ? `Reply by ${fmtDateTime(r.dueAt)}` : `Updated ${fmtDateTime(r.updatedAt)}`}</span>
            </button></li>
          ))}
        </ul>
      </section>
      <section aria-label="Conversation" className="gf-panel p-4 lg:col-span-3">
        {!th ? <p className="text-sm text-muted-foreground">Choose a conversation.</p> : (
          <>
            <h2 className="text-lg font-extrabold text-foreground">{th.clientName}</h2>
            <ol className="mt-3 max-h-[46vh] space-y-2 overflow-y-auto pr-1">
              {th.messages.map((m) => (
                <li key={m.id} className={`flex ${m.sender === 'staff' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${m.sender === 'staff' ? 'bg-[#f4b400] text-[#05080f]' : 'border border-border bg-muted text-foreground'}`}>
                    <p className="text-2xs font-bold opacity-70">{m.sender === 'client' ? 'Client' : m.sender === 'staff' ? 'You' : 'Automated assistant'} · {fmtDateTime(m.createdAt)}</p>
                    <p className="whitespace-pre-wrap break-words">{m.body}</p>
                  </div>
                </li>
              ))}
            </ol>
            <ErrorNote text={err} />
            <label className="sr-only" htmlFor="staff-reply">Your reply</label>
            <textarea id="staff-reply" value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={2000} placeholder="Write your reply" className="mt-3 w-full resize-none rounded-lg border border-border bg-[#0b1426] px-3 py-2.5 text-sm text-foreground placeholder:text-foreground/40 focus:border-[#f4b400] focus:outline-none" />
            <div className="mt-2 flex gap-2">
              <button disabled={busy || !text.trim()} onClick={() => reply(false)} className="h-11 rounded-lg bg-[#f4b400] px-5 text-sm font-extrabold text-[#05080f] disabled:opacity-50">Send reply</button>
              <button disabled={busy || !text.trim()} onClick={() => reply(true)} className="h-11 rounded-lg border border-border px-5 text-sm font-bold text-foreground disabled:opacity-50">Reply and close</button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
