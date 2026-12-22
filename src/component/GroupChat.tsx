'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Pin } from '@/components/icons';
import { api, errorText, fmtDateTime } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import { ErrorNote, btnGhost, btnPrimary, inputCls } from '@/components/ui/Field';

export type GroupView = {
  group: { id: string; name: string; description: string | null; kind: string; kindLabel: string; posting: 'staff_only' | 'everyone'; archived: boolean };
  canPost: boolean;
  members: { id: string; name: string; company: string | null; type: string | null }[];
  messages: { id: string; seq: number; body: string; pinned: boolean; at: string; sender: { name: string; staff: boolean; mine: boolean } }[];
};

/** One group conversation. Used by the control room and by clients; staff get pin and remove. */
export default function GroupChat({ groupId, staff, canManage = false, onBack }: { groupId: string; staff: boolean; canManage?: boolean; onBack?: () => void }) {
  const { data, error, reload } = usePoll<GroupView>(`/chat/groups/${groupId}`, 5000);
  const [text, setText] = useState('');
  const [pin, setPin] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const count = data?.messages.length ?? 0;
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [count, groupId]);

  async function send(e: React.FormEvent) {
    e.preventDefault(); if (!text.trim() || busy) return;
    setBusy(true); setErr(null);
    try { await api(`/chat/groups/${groupId}/messages`, { body: { body: text.trim(), ...(staff && pin ? { pinned: true } : {}) } }); setText(''); setPin(false); await reload(); } catch (e2) { setErr(errorText(e2)); } finally { setBusy(false); }
  }
  async function remove(mid: string) {
    if (!confirm('Remove this message for everyone?')) return;
    setErr(null);
    try { await api(`/chat/groups/${groupId}/messages/${mid}`, { method: 'DELETE' }); await reload(); } catch (e2) { setErr(errorText(e2)); }
  }
  const g = data?.group;
  return (
    <section className="flex min-h-[28rem] flex-col rounded-2xl border border-border bg-card" aria-label={g ? `Group ${g.name}` : 'Group'}>
      <header className="flex items-start gap-2 border-b border-border p-4">
        {onBack && <button className={`${btnGhost} md:hidden`} onClick={onBack} aria-label="Back to groups"><ArrowLeft size={16} aria-hidden /></button>}
        <div className="min-w-0 flex-1"><h2 className="truncate text-base font-extrabold text-foreground">{g?.name ?? 'Loading...'}</h2>
          <p className="text-xs text-muted-foreground">{g ? `${g.kindLabel} · ${g.posting === 'staff_only' ? 'Announcements from G-Force' : 'Everyone can write'}${g.archived ? ' · Closed' : ''}` : ''}</p>
          {g?.description && <p className="mt-1 text-xs text-foreground">{g.description}</p>}</div>
      </header>
      <div className="max-h-[32rem] min-h-48 flex-1 space-y-2.5 overflow-y-auto p-4" role="log" aria-live="polite">
        {data?.messages.map((m) => (
          <div key={m.id} className={`flex ${m.sender.mine ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm ${m.sender.staff ? 'border border-gold/40 bg-gold/10 text-foreground' : m.sender.mine ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'}`}>
              <p className="mb-0.5 flex items-center gap-1.5 text-2xs font-bold opacity-80">{m.pinned && <Pin size={12} aria-label="Pinned" />}{m.sender.name}</p>
              <p className="whitespace-pre-wrap break-words">{m.body}</p>
              <p className="mt-1 flex items-center gap-2 text-2xs opacity-70">{fmtDateTime(m.at)}{canManage && <button className="font-bold underline" onClick={() => remove(m.id)}>Remove</button>}</p>
            </div>
          </div>
        ))}
        {data && !data.messages.length && <p className="py-8 text-center text-sm text-muted-foreground">No messages yet.</p>}
        <div ref={end} />
      </div>
      <div className="space-y-2 border-t border-border p-3">
        <ErrorNote text={err ?? error} />
        {data && !data.canPost ? <p className="text-center text-xs font-semibold text-muted-foreground">{g?.archived ? 'This group is closed.' : 'Only G-Force can post in this group.'}</p> : (
          <form onSubmit={send} className="flex flex-wrap items-end gap-2">
            <textarea className={`${inputCls} min-h-11 flex-1`} rows={2} placeholder={staff ? 'Write a message to this group' : 'Write a message'} value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} aria-label="Message" />
            <button className={btnPrimary} disabled={busy || !text.trim()}>Send</button>
            {staff && <label className="flex w-full items-center gap-2 text-xs text-foreground"><input type="checkbox" checked={pin} onChange={(e) => setPin(e.target.checked)} /> Pin this message</label>}
          </form>
        )}
      </div>
    </section>
  );
}
