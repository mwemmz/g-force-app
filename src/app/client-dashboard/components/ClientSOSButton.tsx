'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Flame, HeartPulse, ShieldAlert, X } from 'lucide-react';
import { api, errorText, fmtDateTime } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import Pill from '@/components/ui/Pill';

type Alert = { id: string; type: string; status: string; triggeredAt: string; acknowledgedAt: string | null; guard: { name: string } | null };
const TYPES = [
  { id: 'panic', label: 'Panic', icon: AlertTriangle }, { id: 'intruder', label: 'Intruder', icon: ShieldAlert },
  { id: 'fire', label: 'Fire', icon: Flame }, { id: 'medical', label: 'Medical', icon: HeartPulse },
] as const;
const OPEN = ['triggered', 'acknowledged', 'dispatched'];

export default function ClientSOSButton() {
  const { data, reload } = usePoll<Alert[]>('/alerts?limit=5&offset=0', 4000);
  const [type, setType] = useState<string>('panic');
  const [count, setCount] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const open = data?.find((a) => OPEN.includes(a.status));

  const stop = () => { if (timer.current) clearInterval(timer.current); timer.current = null; setCount(null); };
  useEffect(() => stop, []);

  async function send() {
    setMsg(null);
    // Location is only read now, because the person pressed the button. If it is refused, the alert still goes.
    const pos = await new Promise<GeolocationPosition | null>((res) => {
      if (!navigator.geolocation) return res(null);
      navigator.geolocation.getCurrentPosition(res, () => res(null), { enableHighAccuracy: true, timeout: 5000, maximumAge: 10000 });
    });
    try {
      await api('/alerts', { body: { type, ...(pos ? { lat: pos.coords.latitude, lng: pos.coords.longitude } : {}) } });
      setMsg('Help has been alerted. Stay where it is safe. The control room can see your alert.');
      reload();
    } catch (e) { setMsg(errorText(e) + ' If you are in danger, call the emergency line directly.'); }
  }

  function start() {
    setCount(3);
    let n = 3;
    timer.current = setInterval(() => {
      n -= 1;
      if (n <= 0) { stop(); send(); } else setCount(n);
    }, 1000);
  }

  return (
    <section className="space-y-4 rounded-xl border border-danger/30 bg-card p-5 shadow-[0_1px_2px_rgba(13,24,48,0.06),0_1px_3px_rgba(13,24,48,0.08)]" aria-label="Emergency">
      <div><h2 className="flex items-center gap-2 text-lg font-extrabold text-foreground"><AlertTriangle size={18} className="text-danger" aria-hidden />Emergency</h2><p className="text-xs text-muted-foreground">Choose what is happening, then press the button. We share your location only when you press it.</p></div>
      {open ? (
        <div role="status" className="rounded-lg border border-danger/40 bg-danger/10 p-4">
          <div className="flex items-center gap-2"><Pill status={open.status} /><span className="text-xs text-muted-foreground">Raised {fmtDateTime(open.triggeredAt)}</span></div>
          <p className="mt-2 text-sm font-bold text-foreground">{open.status === 'triggered' ? 'Waiting for the control room to pick this up...' : open.status === 'acknowledged' ? 'The control room has your alert and is arranging help.' : `A guard${open.guard ? ` (${open.guard.name})` : ''} is on the way.`}</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Type of emergency">
            {TYPES.map((t) => { const Icon = t.icon; return (
              <button key={t.id} role="radio" aria-checked={type === t.id} onClick={() => setType(t.id)} disabled={count !== null}
                className={`flex min-h-11 items-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold transition-[background-color,border-color,color,transform] duration-150 ease-strong active:scale-[0.97] disabled:opacity-60 ${type === t.id ? 'border-danger bg-danger/10 text-danger' : 'border-border text-muted-foreground hover:text-foreground'}`}><Icon size={15} aria-hidden />{t.label}</button>); })}
          </div>
          <div className="grid place-items-center py-2">
            {count === null ? (
              <button onClick={start} aria-label="Send emergency alert" className="grid h-40 w-40 place-items-center rounded-full bg-danger-solid/15 p-3 transition-transform duration-150 ease-strong active:scale-[0.97]">
                <span className="grid h-full w-full place-items-center rounded-full bg-danger-solid text-center text-white shadow-[0_6px_20px_rgba(200,30,21,0.35)]">
                  <span><AlertTriangle size={30} className="mx-auto" aria-hidden /><span className="mt-1 block text-sm font-extrabold tracking-wide">SEND<br />ALERT</span></span>
                </span>
              </button>
            ) : (
              <button onClick={stop} aria-label="Cancel emergency alert" className="grid h-40 w-40 place-items-center rounded-full border-4 border-danger-solid text-danger transition-transform duration-150 ease-strong active:scale-[0.97]">
                <span><span className="block text-5xl font-extrabold tabular-nums">{count}</span><span className="mt-1 flex items-center justify-center gap-1 text-xs font-bold"><X size={14} aria-hidden />Tap to cancel</span></span>
              </button>
            )}
          </div>
        </>
      )}
      {msg && <p role="status" className="rounded-lg bg-muted px-3 py-2 text-xs text-foreground">{msg}</p>}
    </section>
  );
}
