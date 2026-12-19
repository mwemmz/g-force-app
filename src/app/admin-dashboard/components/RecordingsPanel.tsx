'use client';

import React, { useState } from 'react';
import { Copy, Loader2, Mic, Trash2 } from '@/components/icons';
import { toast } from 'sonner';
import { api, errorText } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import { useTranscriber } from '@/lib/transcribe';
import { ErrorNote, btnDanger, btnGhost } from '@/components/ui/Field';

type Rec = { id: string; kind: 'voicemail' | 'call' | 'shift_note'; shift: string | null; site: string | null; durationSeconds: number; transcript: string | null; report: string | null; transcriptStatus: 'pending' | 'done'; createdAt: string; from: string };
const KIND = { voicemail: 'Voice message', call: 'Recorded call', shift_note: 'Shift note' } as const;
const FILTERS: { id: '' | Rec['kind']; label: string }[] = [{ id: '', label: 'All' }, { id: 'voicemail', label: 'Voice messages' }, { id: 'call', label: 'Calls' }, { id: 'shift_note', label: 'Shift notes' }];
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const when = (d: string) => new Date(d).toLocaleString('en-ZM', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lusaka' });

export default function RecordingsPanel({ role }: { role: string }) {
  const [kind, setKind] = useState<'' | Rec['kind']>('');
  const { data, error, reload } = usePoll<{ recordings: Rec[] }>(`/recordings${kind ? `?kind=${kind}` : ''}`, 15000);
  const [err, setErr] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const t = useTranscriber();
  const filters = role === 'operator' ? FILTERS.filter((f) => f.id !== 'shift_note') : FILTERS;

  // The audio is fetched here and written out on this device. The server never hears it and never runs the speech model.
  const writeOut = async (r: Rec) => {
    setErr(null); setBusyId(r.id);
    try {
      const res = await fetch(`/api/recordings/${r.id}/audio`, { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) throw new Error('The recording could not be loaded.');
      const text = await t.run(await res.blob());
      if (text === null) return;
      if (!text) { setErr('No speech was found in this recording.'); return; }
      await api(`/recordings/${r.id}/transcript`, { body: { transcript: text } });
      await reload();
    } catch (e) { setErr(errorText(e)); } finally { setBusyId(null); }
  };
  const waiting = data?.recordings.filter((r) => r.transcriptStatus === 'pending') ?? [];
  const writeAll = async () => { for (const r of waiting) { await writeOut(r); } };
  const remove = async (r: Rec) => {
    if (!confirm('Delete this recording for good? This cannot be undone.')) return;
    try { await api(`/recordings/${r.id}`, { method: 'DELETE' }); await reload(); } catch (e) { setErr(errorText(e)); }
  };
  const copy = (text: string) => { void navigator.clipboard?.writeText(text).then(() => toast('Copied')).catch(() => toast('Could not copy')); };

  return (
    <div className="mx-auto max-w-screen-xl space-y-4">
      <p className="max-w-2xl text-xs text-muted-foreground">Recordings are kept for the period set in settings, then removed. Writing a recording out as text happens on your device: the first time it downloads a speech model of about 80 MB.</p>
      <div role="tablist" aria-label="Filter recordings" className="flex flex-wrap gap-2">
        {filters.map((f) => <button key={f.id} role="tab" aria-selected={kind === f.id} onClick={() => setKind(f.id)} className={`min-h-10 rounded-full border px-4 text-xs font-bold transition-colors ${kind === f.id ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-foreground hover:bg-muted'}`}>{f.label}</button>)}
      </div>
      {waiting.length > 1 && <button className={btnGhost} disabled={t.busy} onClick={() => void writeAll()}>Write out all {waiting.length} waiting as text</button>}
      <ErrorNote text={err ?? error} />
      {data && data.recordings.length === 0 && <p className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">Nothing recorded yet. Voice messages from clients, recorded calls and guard shift notes will appear here.</p>}
      <ul className="space-y-3">
        {data?.recordings.map((r) => {
          const working = busyId === r.id && t.busy;
          return (
            <li key={r.id} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-bold text-foreground"><Mic size={15} aria-hidden />{KIND[r.kind]}{r.shift ? ` (${r.shift === 'start' ? 'start of shift' : 'end of shift'})` : ''}</p>
                  <p className="text-xs text-muted-foreground">{r.from}{r.site ? ` · ${r.site}` : ''} · {when(r.createdAt)} · {mmss(r.durationSeconds)}</p>
                </div>
                {role === 'admin' && <button className={btnDanger} onClick={() => void remove(r)} aria-label="Delete recording"><Trash2 size={14} aria-hidden />Delete</button>}
              </div>
              <audio controls preload="none" src={`/api/recordings/${r.id}/audio`} className="mt-3 h-10 w-full" />
              {r.transcriptStatus === 'done' ? (
                <div className="mt-3 space-y-2">
                  <p className="whitespace-pre-wrap text-sm text-foreground">{r.report ?? r.transcript}</p>
                  <button className={btnGhost} onClick={() => copy(r.report ?? r.transcript ?? '')}><Copy size={13} aria-hidden />Copy text</button>
                </div>
              ) : (
                <div className="mt-3">
                  <button className={btnGhost} disabled={t.busy} onClick={() => void writeOut(r)}>{working ? <Loader2 size={14} className="animate-spin" aria-hidden /> : null}{working ? (t.state.phase === 'loading' ? `Downloading speech model ${t.state.percent}%` : 'Writing it out...') : 'Write it out as text'}</button>
                  {busyId === r.id && t.state.phase === 'error' && <p role="alert" className="mt-2 text-xs font-semibold text-danger">{t.state.message}</p>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
