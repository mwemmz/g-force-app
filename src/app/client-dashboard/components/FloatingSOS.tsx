'use client';

import React, { useEffect, useRef, useState } from 'react';
import { errorText } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import { sendSos } from '@/lib/sendSos';

type Alert = { id: string; status: string; guard: { name: string } | null };
type Pos = { x: number; y: number };
const OPEN = ['triggered', 'acknowledged', 'dispatched'];
const SIZE = 128;
const HOLD_MS = 2000;
const SLOP = 24; // a shaking thumb must not turn an SOS into a drag
const KEY = 'gf-sos-position';

// Keep the whole button (and its status line) on screen, clear of the top bar and the bottom tabs.
function clamp(p: Pos): Pos {
  const w = document.documentElement.clientWidth, h = window.innerHeight;
  return { x: Math.min(Math.max(p.x, 8), w - SIZE - 8), y: Math.min(Math.max(p.y, 64), Math.max(64, h - SIZE - 140)) };
}

// The round emergency button: hold for 2 seconds to send, drag to move it. It stays where it was left on this device.
export default function FloatingSOS() {
  const { data, reload } = usePoll<Alert[]>('/alerts?limit=5&offset=0', 4000);
  const [pos, setPos] = useState<Pos | null>(null);
  const [phase, setPhase] = useState<'idle' | 'holding' | 'sending' | 'sent' | 'moving'>('idle');
  const [note, setNote] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const press = useRef<{ id: number; x: number; y: number; from: Pos; moved: boolean } | null>(null);
  const busy = useRef(false);
  const open = data?.find((a) => OPEN.includes(a.status));

  useEffect(() => {
    let saved: Pos | null = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { /* storage blocked: use the default spot */ }
    const w = document.documentElement.clientWidth;
    setPos(clamp(saved && Number.isFinite(saved.x) && Number.isFinite(saved.y) ? saved : { x: w - SIZE - 16, y: window.innerHeight * 0.26 }));
    const refit = () => setPos((p) => (p ? clamp(p) : p));
    window.addEventListener('resize', refit);
    return () => { window.removeEventListener('resize', refit); if (timer.current) clearTimeout(timer.current); };
  }, []);

  const stopTimer = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };

  async function fire() {
    timer.current = null;
    busy.current = true;
    setPhase('sending');
    navigator.vibrate?.(200);
    try { await sendSos('panic'); setPhase('sent'); reload(); }
    catch (e) { setPhase('idle'); setNote(`Not sent. ${errorText(e)} Call the control room.`); }
    finally { busy.current = false; }
  }

  function startHold() {
    if (busy.current || open || timer.current) return;
    setNote(null);
    setPhase('holding');
    timer.current = setTimeout(fire, HOLD_MS);
  }

  // Letting go, sliding away or leaving the page before the 2 seconds are up sends nothing.
  function cancelHold(message: string | null) {
    if (!timer.current) return;
    stopTimer();
    setPhase('idle');
    setNote(message);
  }

  useEffect(() => {
    const away = () => cancelHold(null);
    window.addEventListener('blur', away);
    document.addEventListener('visibilitychange', away);
    return () => { window.removeEventListener('blur', away); document.removeEventListener('visibilitychange', away); };
  });

  function down(e: React.PointerEvent<HTMLButtonElement>) {
    if (!pos || press.current || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: pos, moved: false };
    startHold();
  }

  function move(e: React.PointerEvent) {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!p.moved) {
      // Once the alert has gone off, or while the finger has barely moved, this is not a drag.
      if (Math.hypot(dx, dy) < SLOP || busy.current) return;
      p.moved = true;
      stopTimer();
      setNote(null);
      setPhase('moving');
    }
    setPos(clamp({ x: p.from.x + dx, y: p.from.y + dy }));
  }

  function up(e: React.PointerEvent) {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    press.current = null;
    if (p.moved) {
      setPhase('idle');
      const end = clamp({ x: p.from.x + e.clientX - p.x, y: p.from.y + e.clientY - p.y });
      setPos(end);
      try { localStorage.setItem(KEY, JSON.stringify(end)); } catch { /* storage blocked: position is not remembered */ }
      return;
    }
    cancelHold('Not sent. Hold for 2 seconds.');
  }

  if (!pos) return null;
  const holding = phase === 'holding';
  const label = open ? 'SOS SENT' : phase === 'sending' ? 'SENDING' : holding ? 'KEEP HOLDING' : 'HOLD 2s FOR SOS';
  const status = open
    ? open.status === 'triggered' ? 'Waiting for control room' : open.status === 'acknowledged' ? 'Control room has it' : `Guard on the way${open.guard ? `: ${open.guard.name}` : ''}`
    : phase === 'holding' ? 'Let go to cancel' : phase === 'sending' ? 'Sending your location' : phase === 'moving' ? 'Moving' : phase === 'sent' ? 'Alert sent' : note ?? 'Standby';

  return (
    <div className="fixed z-[45] flex flex-col items-center" style={{ left: pos.x, top: pos.y, width: SIZE }}>
      <button
        type="button"
        aria-label="Emergency SOS. Press and hold for 2 seconds to send."
        onPointerDown={down} onPointerMove={move} onPointerUp={up}
        onPointerCancel={() => { press.current = null; cancelHold(null); setPhase((v) => (v === 'moving' ? 'idle' : v)); }}
        onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); startHold(); } }}
        onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') cancelHold('Not sent. Hold for 2 seconds.'); }}
        onContextMenu={(e) => e.preventDefault()}
        className={`relative grid touch-none select-none place-items-center rounded-full bg-[#e63946] px-3 text-center text-lg font-extrabold leading-tight text-white shadow-[0_0_34px_rgba(230,57,70,0.6)] transition-transform duration-150 [-webkit-touch-callout:none] focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-foreground ${holding ? 'scale-105' : ''}`}
        style={{ width: SIZE, height: SIZE }}
      >
        <svg aria-hidden viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 -rotate-90">
          <circle cx="50" cy="50" r="46" fill="none" stroke="#fff" strokeWidth="5" pathLength="100" strokeDasharray="100"
            style={{ strokeDashoffset: holding || phase === 'sending' || open ? 0 : 100, opacity: holding || phase === 'sending' || open ? 1 : 0, transition: holding ? `stroke-dashoffset ${HOLD_MS}ms linear` : 'none' }} />
        </svg>
        <span className="max-w-[92px]">{label}</span>
      </button>
      <p role="status" className="mt-2 w-max max-w-full rounded-2xl border border-foreground/15 bg-card/95 px-3 py-1 text-center text-2xs font-bold text-foreground">Status: {status}</p>
    </div>
  );
}
