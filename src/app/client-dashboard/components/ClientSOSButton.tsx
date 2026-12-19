'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Flame, HeartPulse, Phone, ShieldAlert, X } from '@/components/icons';
import { api, errorText, fmtDateTime } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import Pill from '@/components/ui/Pill';
import { requestCall } from '@/components/CallDock';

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
    <section className="gf-panel space-y-4 border-danger/40 p-5" aria-label="Emergency">
      <div><h2 className="flex items-center gap-2 text-lg font-extrabold text-foreground"><AlertTriangle size={18} className="text-danger" aria-hidden />Emergency</h2><p className="text-xs text-muted-foreground">Choose what is happening, then press the button. We share your location only when you press it.</p></div>
      {open ? (
        <div role="status" className="rounded-xl border border-danger/40 bg-danger/10 p-4">
          <div className="flex items-center gap-2"><Pill status={open.status} /><span className="text-xs text-muted-foreground">Raised {fmtDateTime(open.triggeredAt)}</span></div>
          <p className="mt-2 text-sm font-bold text-foreground">{open.status === 'triggered' ? 'Waiting for the control room to pick this up...' : open.status === 'acknowledged' ? 'The control room has your alert and is arranging help.' : `A guard${open.guard ? ` (${open.guard.name})` : ''} is on the way.`}</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Type of emergency">
            {TYPES.map((t) => { const Icon = t.icon; return (
              <button key={t.id} role="radio" aria-checked={type === t.id} onClick={() => setType(t.id)} disabled={count !== null}
                className={`flex min-h-11 items-center gap-2 rounded-lg border px-4 py-2 text-xs font-bold transition-[background-color,border-color,color,transform] duration-150 ease-strong active:scale-[0.97] disabled:opacity-60 ${type === t.id ? 'border-danger bg-danger/10 text-danger' : 'border-border text-muted-foreground hover:text-foreground'}`}><Icon size={15} aria-hidden />{t.label}</button>); })}
          </div>
          {count === null ? (
            <button onClick={start} className="flex min-h-[72px] w-full items-center justify-center gap-3 rounded-lg bg-danger-solid px-4 text-lg font-extrabold tracking-wide text-white transition-[transform,opacity] duration-150 ease-strong hover:opacity-90 active:scale-[0.97]"><AlertTriangle size={22} aria-hidden />Send emergency alert</button>
          ) : (
            <button onClick={stop} className="flex min-h-[72px] w-full items-center justify-center gap-3 rounded-lg border-2 border-danger px-4 text-lg font-extrabold text-danger transition-transform duration-150 ease-strong active:scale-[0.97]"><X size={22} aria-hidden />Sending in {count}... tap to cancel</button>
          )}
        </>
      )}
      <button onClick={() => requestCall()} className={`flex min-h-12 w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-extrabold transition-transform duration-150 ease-strong active:scale-[0.97] ${open ? 'bg-foreground text-card' : 'border border-foreground/25 text-foreground'}`}>
        <Phone size={16} aria-hidden />{open ? 'Talk to the control room now' : 'Call the control room'}
      </button>
      <p className="text-center text-2xs text-muted-foreground">Calls to the control room may be recorded and written out, to help us respond and for your safety.</p>
      {msg && <p role="status" className="rounded-lg bg-muted px-3 py-2 text-xs text-foreground">{msg}</p>}
    </section>
  );
}
