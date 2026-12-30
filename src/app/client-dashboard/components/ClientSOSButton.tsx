'use client';

import React, { useState } from 'react';
import { AlertTriangle, Check, Flame, HeartPulse, Phone, ShieldAlert } from '@/components/icons';
import { ApiError, errorText, fmtDateTime } from '@/lib/api';
import { addLocation, sendSos, type SentAlert } from '@/lib/sendSos';
import { dial } from '@/lib/dial';
import { usePoll } from '@/lib/usePoll';
import { requestCall } from '@/components/CallDock';

type Alert = { id: string; type: string; status: string; triggeredAt: string; lat: number | null; guard: { name: string } | null };
const TYPES = [
  { id: 'panic', label: 'Panic', icon: AlertTriangle }, { id: 'intruder', label: 'Intruder', icon: ShieldAlert },
  { id: 'fire', label: 'Fire', icon: Flame }, { id: 'medical', label: 'Medical', icon: HeartPulse },
] as const;
const OPEN = ['triggered', 'acknowledged', 'dispatched'];
const STEPS = ['Sending', 'Received by control room', 'Guard assigned'];
const big = 'flex min-h-14 w-full items-center justify-center gap-2 rounded-lg px-4 text-base font-extrabold transition-transform duration-150 ease-strong active:scale-[0.97]';

function Steps({ at, done }: { at: number; done: number }) {
  return (
    <ol className="space-y-2">
      {STEPS.map((s, i) => (
        <li key={s} aria-current={i === at ? 'step' : undefined} className={`flex items-center gap-3 text-sm font-bold ${i <= Math.max(at, done) ? 'text-foreground' : 'text-muted-foreground'}`}>
          <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${i <= done ? 'bg-positive text-card' : i === at ? 'border-2 border-danger text-danger motion-safe:animate-pulse' : 'border border-foreground/25'}`}>{i <= done ? <Check size={16} aria-hidden /> : i + 1}</span>
          {s}{i <= done && <span className="sr-only"> (done)</span>}
        </li>
      ))}
    </ol>
  );
}

// Press SOS, confirm, then watch it arrive. The screen never navigates away.
export default function ClientSOSButton({ phone, startAsking = false }: { phone?: string; startAsking?: boolean }) {
  const { data, reload } = usePoll<Alert[]>('/alerts?limit=5&offset=0', 4000);
  const [type, setType] = useState<string>('panic');
  const [asking, setAsking] = useState(startAsking);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState<{ text: string; signedOut: boolean } | null>(null);
  const [sent, setSent] = useState<SentAlert | null>(null);
  const [locating, setLocating] = useState(false);
  const listed = data?.find((a) => OPEN.includes(a.status));
  // The reply to sending shows at once; after that the list is the truth, including when the control room closes it.
  const open: Alert | SentAlert | null = listed ?? (sent && !data?.some((a) => a.id === sent.id) ? sent : null);
  const label = TYPES.find((t) => t.id === type)!.label;

  async function send() {
    setSending(true); setFailed(null); setAsking(false);
    try {
      const a = await sendSos(type);
      setSent(a); void reload();
      if (a.lat === null) void locate(a.id);
    }
    catch (e) {
      const signedOut = e instanceof ApiError && e.status === 401;
      setFailed({ signedOut, text: signedOut ? 'You have been signed out.' : errorText(e) });
    } finally { setSending(false); }
  }

  async function locate(id: string) {
    setLocating(true);
    if (await addLocation(id)) { setSent((s) => (s && s.id === id ? { ...s, lat: 0 } : s)); await reload(); }
    setLocating(false);
  }

  const callNumber = phone ? (
    <a href={`tel:${phone}`} onClick={(e) => dial(e, phone)} className={`${big} bg-foreground text-card`}><Phone size={18} aria-hidden />Phone the control room: {phone}</a>
  ) : null;

  const types = (
    <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Type of emergency">
      {TYPES.map((t) => { const Icon = t.icon; return (
        <button key={t.id} role="radio" aria-checked={type === t.id} onClick={() => setType(t.id)}
          className={`flex min-h-11 items-center gap-2 rounded-lg border px-4 py-2 text-xs font-bold transition-[background-color,border-color,color,transform] duration-150 ease-strong active:scale-[0.97] ${type === t.id ? 'border-danger bg-danger/10 text-danger' : 'border-border text-muted-foreground hover:text-foreground'}`}><Icon size={15} aria-hidden />{t.label}</button>); })}
    </div>
  );

  return (
    <section className="gf-panel space-y-4 border-danger/40 p-5" aria-label="Emergency">
      <h2 className="flex items-center gap-2 text-lg font-extrabold text-foreground"><AlertTriangle size={18} className="text-danger" aria-hidden />Emergency</h2>
      {sending ? (
        <div role="status" className="rounded-xl border border-danger/40 bg-danger/10 p-4"><Steps at={0} done={-1} /><p className="mt-3 text-sm text-foreground">Getting your location and sending. Keep this screen open.</p></div>
      ) : open ? (
        <div role="status" className="rounded-xl border border-danger/40 bg-danger/10 p-4">
          <Steps at={2} done={open.status === 'dispatched' ? 2 : 1} />
          <p className="mt-3 text-sm font-bold text-foreground">{open.status === 'triggered' ? 'Waiting for an operator to answer.' : open.status === 'acknowledged' ? 'An operator has seen your alert and is arranging help.' : `${open.guard?.name ?? 'A guard'} has been assigned to you.`}</p>
          <p className="mt-1 text-xs text-muted-foreground">Raised {fmtDateTime(open.triggeredAt)}. {open.lat !== null ? 'Your location was sent.' : locating ? 'Finding your location. Allow it if your phone asks, and tell the control room where you are.' : 'Your location was not sent: tell the control room where you are.'}</p>
          {open.lat === null && !locating && <button onClick={() => void locate(open.id)} className={`${big} mt-3 border border-foreground/25 text-foreground`}>Send my location</button>}
          {open.status === 'dispatched' && <a href="/client-dashboard/assigned-guard" className="mt-2 inline-block text-sm font-bold text-foreground underline underline-offset-4">See your guard on the map</a>}
        </div>
      ) : failed ? (
        <div role="alert" className="space-y-3 rounded-xl border-2 border-danger bg-danger/10 p-4">
          <p className="text-base font-extrabold text-foreground">Your alert was NOT sent.</p>
          <p className="text-sm text-foreground">{failed.text}</p>
          {failed.signedOut ? <button onClick={() => window.location.assign('/')} className={`${big} bg-danger-solid text-white`}>Sign in again</button> : <button onClick={() => void send()} className={`${big} bg-danger-solid text-white`}>Try again</button>}
          {callNumber ?? <p className="text-sm font-bold text-foreground">Phone the control room or the police now.</p>}
          <button onClick={() => setFailed(null)} className="min-h-10 w-full text-sm font-bold text-muted-foreground underline">Close</button>
        </div>
      ) : asking ? (
        <div role="alertdialog" aria-labelledby="sos-ask" className="space-y-3 rounded-xl border-2 border-danger p-4">
          <p id="sos-ask" className="text-center text-lg font-extrabold text-foreground">Send a {label} alert to the control room?</p>
          {types}
          <p className="text-center text-xs text-muted-foreground">Your location is sent with it.</p>
          <button onClick={() => void send()} className={`${big} !min-h-20 bg-danger-solid text-xl text-white`}>Yes, send alert</button>
          <button onClick={() => setAsking(false)} className={`${big} border border-foreground/25 text-foreground`}>Cancel</button>
        </div>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">Choose what is happening, then press SOS. You will be asked to confirm.</p>
          {types}
          <div className="py-3">
            <button onClick={() => setAsking(true)} aria-label="SOS: send an emergency alert" className="mx-auto flex h-44 w-44 items-center justify-center rounded-full bg-danger-solid text-4xl font-extrabold tracking-wide text-white shadow-[0_0_34px_rgba(230,57,70,0.55)] transition-transform duration-150 ease-strong active:scale-[0.96]">SOS</button>
          </div>
        </>
      )}
      <button onClick={() => requestCall()} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-foreground/25 px-4 text-sm font-extrabold text-foreground transition-transform duration-150 ease-strong active:scale-[0.97]"><Phone size={16} aria-hidden />Call the control room in the app</button>
      {!failed && phone && <a href={`tel:${phone}`} onClick={(e) => dial(e, phone)} className="block text-center text-sm font-bold text-foreground underline underline-offset-4">Or phone {phone}</a>}
      <p className="text-center text-2xs text-muted-foreground">Calls made in the app may be recorded and written out, to help us respond and for your safety.</p>
    </section>
  );
}
