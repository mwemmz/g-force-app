'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Send, Siren } from '@/components/icons';
import PageHero from '@/components/PageHero';
import { IMG } from '@/lib/imagery';
import { api, errorText, fmtDateTime } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import { ErrorNote } from '@/components/ui/Field';

type Msg = { id: string; sender: 'client' | 'assistant' | 'staff'; body: string; createdAt: string };
type Thread = { status: string; dueAt: string | null; assistantOn: boolean; messages: Msg[] };

export default function ClientAsk() {
  const { data, error, reload } = usePoll<Thread>('/support', 15000);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [local, setLocal] = useState<Msg[] | null>(null);
  const end = useRef<HTMLLIElement>(null);
  const msgs = local ?? data?.messages ?? [];
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [msgs.length]);
  useEffect(() => { if (data && !busy) setLocal(null); }, [data, busy]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body || busy) return;
    setErr(null); setBusy(true); setText('');
    setLocal([...msgs, { id: 'pending', sender: 'client', body, createdAt: new Date().toISOString() }]);
    try { await api('/support', { body: { body } }); setLocal(null); reload(); }
    catch (e2) { setErr(errorText(e2)); setText(body); setLocal(null); }
    finally { setBusy(false); }
  }

  const waiting = data?.status === 'needs_staff';
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHero img={IMG.alerts} title="Ask G-Force" sub={data?.assistantOn ? 'Quick answers now. A team member replies within 24 hours if we cannot answer.' : 'Send us your question. A team member replies within 24 hours.'} />
      <div className="flex items-start gap-3 rounded-xl border border-danger-solid/40 bg-danger-solid/10 p-3 text-xs text-foreground/85">
        <Siren size={16} className="mt-0.5 shrink-0 text-danger" aria-hidden />
        <p>This chat is not for emergencies. In danger, press the red <Link href="/client-dashboard#emergency-sos" className="font-bold underline">Emergency</Link> button.</p>
      </div>
      <section aria-label="Conversation" className="gf-panel p-4">
        <ErrorNote text={error} />
        <ol className="max-h-[52vh] min-h-[200px] space-y-3 overflow-y-auto pr-1" aria-live="polite">
          {data && msgs.length === 0 && <li className="text-sm text-muted-foreground">Ask about your bookings, how to request a guard, or how the app works.</li>}
          {msgs.map((m) => (
            <li key={m.id} className={`flex ${m.sender === 'client' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm ${m.sender === 'client' ? 'bg-primary text-primary-foreground' : 'border border-foreground/10 bg-foreground/[0.06] text-foreground'}`}>
                <p className="mb-0.5 text-2xs font-bold opacity-70">{m.sender === 'client' ? 'You' : m.sender === 'staff' ? 'G-Force team' : 'Automated assistant'}</p>
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                {m.id !== 'pending' && <p className="mt-1 text-2xs opacity-60">{fmtDateTime(m.createdAt)}</p>}
              </div>
            </li>
          ))}
          <li ref={end} aria-hidden />
        </ol>
        {waiting && <p className="mt-3 rounded-lg bg-foreground/[0.06] p-2.5 text-xs text-foreground/80" role="status">A team member will reply here{data?.dueAt ? ` by ${fmtDateTime(data.dueAt)}` : ' within 24 hours'}.</p>}
        <ErrorNote text={err} />
        <form onSubmit={send} className="mt-3 flex items-end gap-2">
          <label className="sr-only" htmlFor="ask-text">Your question</label>
          <textarea id="ask-text" value={text} onChange={(e) => setText(e.target.value)} maxLength={800} rows={2} placeholder="Type your question"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); (e.currentTarget.form as HTMLFormElement).requestSubmit(); } }}
            className="min-h-12 flex-1 resize-none rounded-lg border border-foreground/15 bg-card px-3 py-2.5 text-sm text-foreground placeholder:text-foreground/40 focus:border-primary focus:outline-none" />
          <button disabled={busy || !text.trim()} aria-label="Send" className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground transition-transform duration-150 active:scale-[0.95] disabled:opacity-50"><Send size={18} aria-hidden /></button>
        </form>
        <p className="mt-2 text-2xs text-muted-foreground">Answers in this chat come from an automated assistant. Do not share passwords or card numbers.</p>
      </section>
    </div>
  );
}
