'use client';

import React, { useState } from 'react';
import { Check, Circle, LogOut, Mic, Phone, RotateCcw, Send, ShieldAlert, Square } from '@/components/icons';
import { requestCall } from '@/component/CallDock';
import { api, errorText } from '@/lib/api';
import { uploadRecording, useVoiceRecorder } from '@/lib/recorder';
import { usePoll } from '@/lib/usePoll';
import JobShare from './JobShare';

type Me = { checkedIn: boolean; since: string | null; site: string | null };
type Past = { id: string; shift: string | null; createdAt: string };
type Shift = 'start' | 'end';
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const when = (d: string) => new Date(d).toLocaleString('en-ZM', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lusaka' });
const MAX = 900;
type OpenAlert = { id: string; status: 'triggered' | 'acknowledged' | 'dispatched' };
const HELP_TEXT: Record<OpenAlert['status'], string> = {
  triggered: 'Your request has been sent. The control room is being told.',
  acknowledged: 'The control room has seen your request.',
  dispatched: 'Help is on the way.',
};
const position = () => new Promise<{ lat: number; lng: number } | null>((res) => {
  if (!navigator.geolocation) return res(null);
  navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lng: p.coords.longitude }), () => res(null), { timeout: 5000, maximumAge: 60000 });
});

// One thing on screen at a time, large type, large buttons.
const big = 'flex min-h-20 w-full items-center justify-center gap-3 rounded-2xl px-5 text-xl font-extrabold transition-transform duration-150 active:scale-[0.97] disabled:opacity-60';
const quiet = 'flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-white/30 px-5 text-lg font-bold text-white transition-transform duration-150 active:scale-[0.97]';

export default function GuardShift() {
  const [shift, setShift] = useState<Shift | null>(null);
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const v = useVoiceRecorder(MAX);
  const past = usePoll<{ recordings: Past[] }>('/recordings?kind=shift_note&limit=3', 60000);
  const help = usePoll<OpenAlert[]>('/alerts?status=open&limit=1', 5000);
  const me = usePoll<Me>('/checkins/me', 30000);
  const [postBusy, setPostBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [asking, setAsking] = useState(false);
  const [helpBusy, setHelpBusy] = useState(false);
  const open = help.data?.[0] ?? null;

  const sendBackup = async () => {
    setHelpBusy(true); setErr(null);
    try {
      const pos = await position();
      await api('/alerts', { body: { type: 'backup', ...(pos ?? {}) } });
      setAsking(false); await help.reload();
    } catch (e) { setErr(errorText(e)); } finally { setHelpBusy(false); }
  };

  const toggleCheckin = async () => {
    if (!me.data) return;
    setPostBusy(true); setErr(null);
    try {
      const pos = await position();
      await api('/checkins', { body: { kind: me.data.checkedIn ? 'out' : 'in', ...(pos ?? {}) } });
      await me.reload(); setLeaving(false);
    } catch (e) { setErr(errorText(e)); } finally { setPostBusy(false); }
  };
  const begin = async (s: Shift) => { setShift(s); setErr(null); await v.start(); };
  const home = () => { v.reset(); setShift(null); setSent(false); setErr(null); };
  const send = async () => {
    if (!v.result || !shift) return;
    setSending(true); setErr(null);
    try { await uploadRecording(v.result.blob, { kind: 'shift_note', shift, durationSeconds: v.result.seconds }); setSent(true); v.reset(); void past.reload(); }
    catch (e) { setErr(errorText(e)); } finally { setSending(false); }
  };
  const signOut = async () => { await api('/auth/logout', { method: 'POST', body: {} }).catch(() => null); window.location.href = '/'; };
  const title = shift === 'start' ? 'Start of shift report' : 'End of shift report';

  if (sent) return (
    <div className="space-y-6 text-center" role="status">
      <div className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-[#2fbf71] text-[#05080f]"><Check size={56} strokeWidth={3} aria-hidden /></div>
      <p className="font-display text-3xl font-extrabold leading-tight text-white">Sent to your supervisor</p>
      <p className="text-lg text-white/80">Thank you.</p>
      <button onClick={home} className={`${big} bg-white text-[#0a1322]`}>Done</button>
    </div>
  );

  // Recording
  if (shift && v.state === 'recording') return (
    <div className="space-y-6 text-center">
      <p className="text-xl font-bold text-white/80">{title}</p>
      <p role="status" className="flex items-center justify-center gap-3 font-display text-6xl font-extrabold tabular-nums text-white"><Circle size={28} fill="currentColor" className="text-[#ff4d44] motion-safe:animate-pulse" aria-hidden />{mmss(v.seconds)}</p>
      <p className="text-lg text-white/80">Talk now. Say what you want your supervisor to know.</p>
      <button onClick={() => void v.stop()} className={`${big} bg-[#e5251d] text-white`}><Square size={32} fill="currentColor" aria-hidden />I have finished</button>
      <button onClick={home} className={quiet}>Cancel</button>
    </div>
  );

  // Listen and send
  if (shift && v.state === 'ready' && v.result) return (
    <div className="space-y-5">
      <p className="text-center text-xl font-bold text-white/80">{title}</p>
      <p className="text-center text-lg text-white">Listen to check it, then send.</p>
      <audio controls src={v.result.url} className="h-16 w-full" />
      {err && <p role="alert" className="rounded-xl bg-[#e5251d]/20 p-4 text-lg font-bold text-[#ffb3ae]">{err}</p>}
      <button onClick={() => void send()} disabled={sending} className={`${big} bg-[#f4b400] text-[#05080f]`}><Send size={32} aria-hidden />{sending ? 'Sending...' : 'Send to supervisor'}</button>
      <button onClick={() => { v.reset(); void v.start(); }} disabled={sending} className={quiet}><RotateCcw size={26} aria-hidden />Talk again</button>
      <button onClick={home} disabled={sending} className="mx-auto block min-h-12 px-4 text-lg font-bold text-white/70 underline">Cancel</button>
    </div>
  );

  // Start
  return (
    <div className="space-y-6">
      <JobShare />
      {open ? (
        <section aria-live="polite" className="space-y-4 rounded-2xl border-2 border-[#ff6a62] bg-[#e5251d]/15 p-5 text-center">
          <p className="font-display text-2xl font-extrabold text-white">Backup requested</p>
          <p className="text-lg text-white">{HELP_TEXT[open.status]}</p>
          <button onClick={() => requestCall()} className={`${big} bg-white text-[#0a1322]`}><Phone size={32} aria-hidden />Talk to the control room</button>
        </section>
      ) : asking ? (
        <section className="space-y-4 rounded-2xl border-2 border-[#ff6a62] p-5 text-center">
          <p className="font-display text-2xl font-extrabold text-white">Send a request for backup?</p>
          <p className="text-lg text-white/80">The control room will be told straight away, with your location.</p>
          <button onClick={() => void sendBackup()} disabled={helpBusy} className={`${big} bg-[#e5251d] text-white`}>{helpBusy ? 'Sending...' : 'Yes, send backup'}</button>
          <button onClick={() => setAsking(false)} disabled={helpBusy} className={quiet}>No, go back</button>
        </section>
      ) : (
        <div className="space-y-3">
          <button onClick={() => setAsking(true)} className={`${big} bg-[#e5251d] text-white`}><ShieldAlert size={34} aria-hidden />I need backup</button>
          <button onClick={() => requestCall()} className={quiet}><Phone size={28} aria-hidden />Call the control room</button>
          <p className="text-center text-sm text-white/60">Calls may be recorded.</p>
        </div>
      )}
      {me.data && (
        <section className="space-y-2 text-center" aria-label="My post" aria-live="polite">
          {!me.data.checkedIn ? (
            <button onClick={() => void toggleCheckin()} disabled={postBusy} className={`${big} bg-[#2fbf71] text-[#05080f]`}><Check size={34} aria-hidden />{postBusy ? 'Please wait...' : 'I am at my post'}</button>
          ) : (
            <>
              <p className="text-lg text-white">At {me.data.site ?? 'your post'}{me.data.since ? ` since ${when(me.data.since)}` : ''}</p>
              {leaving ? (
                <>
                  <button onClick={() => void toggleCheckin()} disabled={postBusy} className={`${big} bg-white text-[#0a1322]`}>{postBusy ? 'Please wait...' : 'Yes, I am leaving'}</button>
                  <button onClick={() => setLeaving(false)} disabled={postBusy} className={quiet}>No, I am staying</button>
                </>
              ) : <button onClick={() => setLeaving(true)} className={quiet}><LogOut size={26} aria-hidden />I am leaving my post</button>}
            </>
          )}
        </section>
      )}
      {err && !shift && <p role="alert" className="rounded-xl bg-[#e5251d]/20 p-4 text-lg font-bold text-[#ffb3ae]">{err}</p>}
      <p className="border-t border-white/15 pt-5 text-center text-xl text-white">What do you want to report?</p>
      <button onClick={() => void begin('start')} className={`${big} bg-[#f4b400] text-[#05080f]`}><Mic size={34} aria-hidden />Start of shift report</button>
      <button onClick={() => void begin('end')} className={`${big} bg-white text-[#0a1322]`}><Mic size={34} aria-hidden />End of shift report</button>
      <p className="text-center text-base text-white/70">Tap one, then talk. Your phone will ask to use the microphone: tap Allow.</p>
      {v.error && (
        <div role="alert" className="space-y-3 rounded-2xl bg-[#e5251d]/20 p-4">
          <p className="text-lg font-bold text-[#ffb3ae]">{v.error}</p>
          {shift && <button onClick={() => void v.start()} className={quiet}>Try again</button>}
        </div>
      )}
      {past.data && past.data.recordings.length > 0 && (
        <section aria-labelledby="past-h" className="space-y-2 border-t border-white/15 pt-5">
          <h2 id="past-h" className="text-lg font-bold text-white/80">Sent before</h2>
          <ul className="space-y-2">
            {past.data.recordings.map((r) => <li key={r.id} className="flex items-center justify-between rounded-xl bg-white/10 px-4 py-3 text-lg text-white"><span>{r.shift === 'start' ? 'Start of shift' : 'End of shift'}</span><span className="flex items-center gap-2 text-white/80"><Check size={24} className="text-[#2fbf71]" aria-hidden />{when(r.createdAt)}</span></li>)}
          </ul>
        </section>
      )}
      <button onClick={() => void signOut()} className={`${quiet} mt-4`}><LogOut size={26} aria-hidden />Sign out</button>
    </div>
  );
}
