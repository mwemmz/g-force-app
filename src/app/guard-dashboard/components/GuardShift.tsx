'use client';

import React, { useState } from 'react';
import { Circle, Copy, Loader2, LogOut, Mic, Send, Square } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorText } from '@/lib/api';
import { uploadRecording, useVoiceRecorder } from '@/lib/recorder';
import { useTranscriber } from '@/lib/transcribe';
import { usePoll } from '@/lib/usePoll';
import { ErrorNote, btnGhost, btnPrimary, inputCls } from '@/components/ui/Field';

type Past = { id: string; shift: string | null; site: string | null; durationSeconds: number; report: string | null; transcript: string | null; transcriptStatus: string; createdAt: string };
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const when = (d: string) => new Date(d).toLocaleString('en-ZM', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lusaka' });
const MAX = 900;

export default function GuardShift() {
  const [shift, setShift] = useState<'start' | 'end'>('start');
  const v = useVoiceRecorder(MAX);
  const t = useTranscriber();
  const [text, setText] = useState('');
  const [written, setWritten] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const past = usePoll<{ recordings: Past[] }>('/recordings?kind=shift_note&limit=10', 60000);

  const writeOut = async () => {
    if (!v.result) return;
    const out = await t.run(v.result.blob);
    if (out === null) return; // the error text is shown below, and the guard can type the notes instead
    setText(out); setWritten(true);
    if (!out) setErr('No speech was found. You can type the notes below.');
  };
  const send = async () => {
    if (!v.result) return;
    setSending(true); setErr(null);
    try {
      await uploadRecording(v.result.blob, { kind: 'shift_note', shift, durationSeconds: v.result.seconds, ...(text.trim() ? { transcript: text.trim() } : {}) });
      toast('Shift note sent to your supervisor');
      v.reset(); setText(''); setWritten(false);
      await past.reload();
    } catch (e) { setErr(errorText(e)); } finally { setSending(false); }
  };
  const signOut = async () => { await api('/auth/logout', { method: 'POST', body: {} }).catch(() => null); window.location.href = '/'; };

  return (
    <div className="space-y-6">
      <section aria-labelledby="note-h" className="space-y-4 rounded-2xl border border-border bg-card p-4">
        <h2 id="note-h" className="font-display text-xl font-extrabold text-foreground">Record a shift note</h2>
        <div role="radiogroup" aria-label="Which shift note" className="grid grid-cols-2 gap-2">
          {(['start', 'end'] as const).map((s) => (
            <button key={s} role="radio" aria-checked={shift === s} disabled={v.state !== 'idle'} onClick={() => setShift(s)}
              className={`min-h-12 rounded-lg border px-3 text-sm font-bold transition-colors disabled:opacity-60 ${shift === s ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-foreground'}`}>{s === 'start' ? 'Start of shift' : 'End of shift'}</button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">{shift === 'start' ? 'Say who you are taking over from, the state of the site, and anything to watch.' : 'Say what happened, anything unusual, and what the next guard should know.'} Up to 15 minutes.</p>

        {v.state === 'idle' && <button onClick={() => void v.start()} className={`${btnPrimary} w-full min-h-14 text-base`}><Mic size={20} aria-hidden />Start recording</button>}
        {v.state === 'recording' && (
          <div className="space-y-3">
            <p role="status" className="flex items-center justify-center gap-2 font-display text-3xl font-extrabold tabular-nums text-danger"><Circle size={14} fill="currentColor" className="motion-safe:animate-pulse" aria-hidden />{mmss(v.seconds)}</p>
            <button onClick={() => void v.stop()} className={`${btnPrimary} w-full min-h-14 text-base`}><Square size={18} aria-hidden />Stop</button>
          </div>
        )}
        {v.state === 'ready' && v.result && (
          <div className="space-y-3">
            <audio controls src={v.result.url} className="h-10 w-full" />
            {!written && (
              <button onClick={() => void writeOut()} disabled={t.busy} className={`${btnGhost} w-full min-h-11`}>
                {t.busy && <Loader2 size={14} className="animate-spin" aria-hidden />}
                {t.state.phase === 'loading' ? `Getting the speech model ${t.state.percent}%` : t.state.phase === 'working' ? 'Writing it out...' : 'Write it out as text'}
              </button>
            )}
            {t.state.phase === 'loading' && <p className="text-2xs text-muted-foreground">The first time, your phone downloads a speech model of about 80 MB. Use Wi-Fi if you can. After that it works from your phone.</p>}
            {t.state.phase === 'error' && <p role="alert" className="text-xs font-semibold text-danger">{t.state.message}</p>}
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-foreground">{written ? 'Check the text and fix any mistakes' : 'Notes (optional, you can type them instead)'}</span>
              <textarea className={`${inputCls} min-h-40`} value={text} onChange={(e) => setText(e.target.value)} maxLength={20000} />
            </label>
            <div className="flex gap-2">
              <button onClick={() => void send()} disabled={sending || t.busy} className={`${btnPrimary} flex-1`}><Send size={16} aria-hidden />{sending ? 'Sending...' : 'Send to supervisor'}</button>
              <button onClick={() => { v.reset(); setText(''); setWritten(false); setErr(null); }} disabled={sending} className={btnGhost}>Start over</button>
            </div>
          </div>
        )}
        <ErrorNote text={v.error ?? err} />
      </section>

      <section aria-labelledby="past-h" className="space-y-3">
        <h2 id="past-h" className="font-display text-lg font-extrabold text-foreground">Your recent notes</h2>
        <ErrorNote text={past.error} />
        {past.data?.recordings.length === 0 && <p className="text-sm text-muted-foreground">No notes yet.</p>}
        {past.data?.recordings.map((r) => (
          <details key={r.id} className="rounded-xl border border-border bg-card p-3">
            <summary className="cursor-pointer text-sm font-bold text-foreground">{r.shift === 'start' ? 'Start of shift' : 'End of shift'} · {when(r.createdAt)}</summary>
            {r.report ? <>
              <p className="mt-2 whitespace-pre-wrap text-sm text-foreground">{r.report}</p>
              <button className={`${btnGhost} mt-2`} onClick={() => void navigator.clipboard?.writeText(r.report ?? '').then(() => toast('Copied'))}><Copy size={13} aria-hidden />Copy report</button>
            </> : <p className="mt-2 text-sm text-muted-foreground">Sent as a recording. Your supervisor can write it out as text.</p>}
          </details>
        ))}
      </section>

      <button onClick={() => void signOut()} className={`${btnGhost} w-full min-h-11`}><LogOut size={15} aria-hidden />Sign out</button>
    </div>
  );
}
