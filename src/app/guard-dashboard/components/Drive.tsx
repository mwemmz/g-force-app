'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import { distanceText, etaText } from '@/lib/eta';
import type { Line, Pin } from '@/components/SiteMap';
import type { Way } from './useRoutes';

const SiteMap = dynamic(() => import('@/components/SiteMap'), { ssr: false, loading: () => <div className="h-full w-full bg-white/10" /> });

type Spot = { lat: number; lng: number };
type Route = Way['routes'][number];

const metres = (a: Spot, b: Spot) => Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180)) * 111_320;

/** The turn coming up on this route, and how far off it is. */
export function nextTurn(route: Route, me: Spot) {
  let here = 0, gap = Infinity;
  route.points.forEach(([lat, lng], i) => { const d = metres(me, { lat, lng }); if (d < gap) { gap = d; here = i; } });
  const step = route.steps?.find((s) => s.at > 0 && s.at >= here);
  if (!step) return null;
  const [lat, lng] = route.points[step.at];
  return { text: step.text.replace(/\n/g, '. '), distanceM: Math.round(metres(me, { lat, lng })) };
}

/** Said aloud by the phone's own voice. */
export function say(text: string) {
  if (typeof speechSynthesis === 'undefined') return;
  speechSynthesis.cancel();
  speechSynthesis.speak(new SpeechSynthesisUtterance(text));
}

const rounded = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} kilometres` : `${Math.max(10, Math.round(m / 10) * 10)} metres`);

/** Full screen directions: the map follows the guard, with the next turn written and spoken. */
export default function Drive({ route, me, to, pins, lines, walk, stale, noSignal, onStop, children }: {
  route: Route | null; me: Spot | null; to: Spot; pins: Pin[]; lines: Line[]; walk: boolean; stale: boolean; noSignal: boolean; onStop: () => void; children?: React.ReactNode;
}) {
  const [quiet, setQuiet] = useState(false);
  const spoken = useRef({ text: '', close: false });
  const turn = route && me ? nextTurn(route, me) : null;
  const left = me ? metres(me, to) : null;
  const words = turn?.text, off = turn?.distanceM;

  // Each turn is said once when it becomes the next one, and once more when it is near.
  useEffect(() => {
    if (quiet || !words || off === undefined || stale) return;
    const close = off < 60;
    if (spoken.current.text !== words) { spoken.current = { text: words, close }; say(close ? words : `In ${rounded(off)}, ${words}`); }
    else if (close && !spoken.current.close) { spoken.current.close = true; say(words); }
  }, [quiet, stale, words, off]);

  // Keep the screen on while directions are showing.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null, done = false;
    const hold = async () => {
      if (document.visibilityState !== 'visible') return;
      try { const l = await (navigator as any).wakeLock?.request('screen'); if (done) void l?.release(); else lock = l ?? null; } catch { /* the phone may refuse, for example on low battery */ }
    };
    void hold();
    document.addEventListener('visibilitychange', hold);
    const scroll = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { done = true; document.removeEventListener('visibilitychange', hold); void lock?.release(); document.body.style.overflow = scroll; if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); };
  }, []);

  const problem = noSignal ? 'No location signal. The map may be behind you.' : stale ? 'No connection. This route may be out of date.' : null;
  const button = 'flex-1 rounded-xl border-2 border-white/30 px-2 py-3 text-lg font-bold text-white';
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Directions" className="fixed inset-0 z-[100] flex flex-col bg-[#05080f] text-center">
      <div aria-live="polite" className="px-4 py-3">
        {turn && !stale ? (
          <>
            <p className="text-4xl font-extrabold text-[#f4b400]">{distanceText(turn.distanceM)}</p>
            <p className="text-2xl font-extrabold leading-snug text-white">{turn.text}</p>
          </>
        ) : <p className="text-2xl font-extrabold text-white">{left !== null && left < 80 ? 'You are there' : 'Follow the blue line'}</p>}
        {problem && <p role="alert" className="mt-1 text-lg font-bold text-[#ffb3ae]">{problem}</p>}
      </div>
      <div className="relative min-h-0 flex-1"><SiteMap label="Directions map" pins={pins} lines={lines} follow={me} className="absolute inset-0" /></div>
      <div className="space-y-2 p-3">
        {route && !stale && <p className="text-xl font-extrabold text-white">{etaText(route, walk)}</p>}
        <div className="flex gap-2">
          <button className={button} aria-pressed={quiet} onClick={() => { if (!quiet && typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); setQuiet(!quiet); }}>{quiet ? 'Voice off' : 'Voice on'}</button>
          <button className={button} onClick={onStop}>Stop</button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
