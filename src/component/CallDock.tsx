'use client';

import React, { useEffect, useRef } from 'react';
import { Mic, MicOff, Phone, PhoneCall, PhoneOff, X } from 'lucide-react';
import { useCall, type StartOpts } from '@/lib/useCall';

/** Any button can ask the dock to start a call: requestCall() from a tap, or requestCall({ clientId }) from the control room. */
export const requestCall = (opts: StartOpts = {}) => window.dispatchEvent(new CustomEvent('gf:call', { detail: opts }));

function ring() {
  let ctx: AudioContext | null = null;
  try { ctx = new AudioContext(); } catch { return () => undefined; }
  const c = ctx;
  const beep = () => {
    const o = c.createOscillator(); const g = c.createGain();
    o.frequency.value = 880; g.gain.setValueAtTime(0.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.25, c.currentTime + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.4);
    o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + 0.45);
    navigator.vibrate?.([300, 150, 300]);
  };
  beep();
  const t = setInterval(beep, 2000);
  return () => { clearInterval(t); c.close().catch(() => null); };
}

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const btn = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-extrabold transition-transform duration-150 active:scale-[0.96]';

export default function CallDock({ side }: { side: 'client' | 'staff' }) {
  const c = useCall(side);
  const audio = useRef<HTMLAudioElement>(null);
  const { start } = c;

  useEffect(() => { if (audio.current) audio.current.srcObject = c.remote; }, [c.remote]);
  useEffect(() => {
    const on = (e: Event) => { void start((e as CustomEvent<StartOpts>).detail ?? {}); };
    window.addEventListener('gf:call', on);
    return () => window.removeEventListener('gf:call', on);
  }, [start]);
  const ringing = c.incoming.length > 0;
  useEffect(() => (ringing ? ring() : undefined), [ringing]);

  const shell = 'fixed inset-x-3 top-3 z-[60] mx-auto max-w-md space-y-2 md:left-auto md:right-6 md:top-5 md:w-[380px]';
  const card = 'rounded-xl border border-white/15 bg-[#0a1322]/95 p-4 text-white shadow-[0_12px_40px_rgba(0,0,0,0.6)] backdrop-blur';

  return (
    <div className={shell}>
      <audio ref={audio} autoPlay playsInline />
      {c.note && c.phase === 'idle' && (
        <div role="alert" className={`${card} flex items-start gap-3`}>
          <p className="flex-1 text-sm">{c.note}</p>
          <button onClick={c.clearNote} aria-label="Dismiss" className="grid h-8 w-8 place-items-center rounded-md hover:bg-white/10"><X size={16} aria-hidden /></button>
        </div>
      )}
      {c.incoming.map((i) => (
        <div key={i.id} role="alertdialog" aria-label={`Incoming call from ${i.peer}`} className={`${card} border-[#2fbf71]/60`}>
          <p className="flex items-center gap-2 text-xs font-bold text-[#2fbf71]"><PhoneCall size={14} className="motion-safe:animate-pulse" aria-hidden />Incoming call{i.alertId ? ' · emergency' : ''}</p>
          <p className="mt-1 font-display text-2xl font-extrabold leading-tight">{i.peer}</p>
          <div className="mt-3 flex gap-2">
            <button autoFocus onClick={() => void c.accept(i)} className={`${btn} flex-1 bg-[#2fbf71] text-[#05080f]`}><Phone size={16} aria-hidden />Answer</button>
            <button onClick={() => (side === 'client' ? void c.decline(i.id) : c.dismiss(i.id))} className={`${btn} border border-white/25`}>{side === 'client' ? 'Decline' : 'Not now'}</button>
          </div>
        </div>
      ))}
      {c.phase !== 'idle' && (
        <div className={card} role="status" aria-live="polite">
          <p className="text-xs font-bold text-white/70">{c.phase === 'calling' ? 'Calling...' : c.phase === 'connecting' ? 'Connecting...' : 'On a call'}</p>
          <p className="mt-0.5 font-display text-2xl font-extrabold leading-tight">{c.peer}</p>
          {c.phase === 'connected' && <p className="mt-0.5 font-display text-lg tabular-nums text-[#2fbf71]">{mmss(c.seconds)}</p>}
          {c.phase === 'calling' && <p className="mt-1 text-xs text-white/60">Waiting for someone to answer. Keep this page open.</p>}
          <div className="mt-3 flex gap-2">
            <button onClick={c.toggleMute} aria-pressed={c.muted} disabled={c.phase === 'calling'} className={`${btn} border border-white/25 disabled:opacity-40`}>{c.muted ? <MicOff size={16} aria-hidden /> : <Mic size={16} aria-hidden />}{c.muted ? 'Unmute' : 'Mute'}</button>
            <button onClick={() => void c.end()} className={`${btn} flex-1 bg-[#e5251d] text-white`}><PhoneOff size={16} aria-hidden />{c.phase === 'calling' ? 'Cancel' : 'End call'}</button>
          </div>
        </div>
      )}
    </div>
  );
}
