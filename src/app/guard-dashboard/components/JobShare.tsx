'use client';

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { distanceText, etaText } from '@/lib/eta';
import { useAlarm } from './useAlarm';
import type { Line, Pin } from '@/components/SiteMap';
import { api, errorText } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import { useRoutes } from './useRoutes';
import Drive, { say } from './Drive';

type Job = { kind: 'alert' | 'booking'; id?: string; arrived?: boolean; address: string | null; lat?: number | null; lng?: number | null } | null;

const SiteMap = dynamic(() => import('@/components/SiteMap'), { ssr: false, loading: () => <div className="h-full w-full bg-white/10" /> });

// While the guard has a job, their position goes to the control room every 10 seconds. A web page can only do this while it is open.
export default function JobShare() {
  const { data, reload } = usePoll<{ job: Job }>('/guard/location', 10000);
  const job = data?.job ?? null;
  const [state, setState] = useState<'starting' | 'on' | 'no_location' | 'no_network'>('starting');
  const latest = useRef<GeolocationPosition | null>(null);
  const active = !!job;
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const alarm = useAlarm(job?.kind === 'alert' && !job.arrived ? job.id ?? null : null);

  useEffect(() => {
    if (!active) return;
    if (!navigator.geolocation) { setState('no_location'); return; }
    let first = true;
    const send = async () => {
      const p = latest.current;
      // A position more than a minute old is not sent as if it were current.
      if (!p || Date.now() - p.timestamp > 60_000) return;
      try { await api('/guard/location', { body: { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) }, timeoutMs: 8000 }); setState('on'); }
      catch { setState('no_network'); }
    };
    const watch = navigator.geolocation.watchPosition(
      (p) => { latest.current = p; setMe({ lat: p.coords.latitude, lng: p.coords.longitude }); if (first) { first = false; void send(); } },
      (e) => { if (e.code === e.PERMISSION_DENIED) setState('no_location'); },
      { enableHighAccuracy: true, maximumAge: 5000 });
    // A guard standing still gets no new readings, so ask for one each time.
    const t = setInterval(() => { navigator.geolocation.getCurrentPosition((p) => { latest.current = p; setMe({ lat: p.coords.latitude, lng: p.coords.longitude }); void send(); }, () => void send(), { enableHighAccuracy: true, timeout: 8000, maximumAge: 5000 }); }, 10_000);
    return () => { navigator.geolocation.clearWatch(watch); clearInterval(t); latest.current = null; setState('starting'); };
  }, [active]);

  if (!job) return null;
  return <JobCard key={job.id ?? job.address ?? job.kind} job={job} me={me} state={state} alarm={alarm} err={err} arrived={async () => {
    setErr(null);
    try { await api('/guard/arrived', { body: {} }); await reload(); } catch (e) { setErr(errorText(e)); }
  }} />;
}

const near = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => Math.hypot(a.lat - b.lat, a.lng - b.lng) * 111_000 < 80;
const choice = (on: boolean) => `flex-1 rounded-xl border-2 px-2 py-3 text-lg font-bold ${on ? 'border-[#f4b400] bg-[#f4b400] text-[#05080f]' : 'border-white/30 text-white'}`;

function JobCard({ job, me, state, alarm, err, arrived }: { job: NonNullable<Job>; me: { lat: number; lng: number } | null; state: 'starting' | 'on' | 'no_location' | 'no_network'; alarm: { ringing: boolean; stop: () => void }; err: string | null; arrived: () => void }) {
  const [more, setMore] = useState(false);
  const [walk, setWalk] = useState(false);
  const [stops, setStops] = useState<{ lat: number; lng: number }[]>([]);
  const [adding, setAdding] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const [driving, setDriving] = useState(false);
  const way = useRoutes(walk, stops);
  const to = job.lat != null && job.lng != null ? { lat: job.lat, lng: job.lng } : null;
  const here = me ?? way?.position ?? null;
  const routes = way?.routes ?? [];
  const route = routes.find((r) => r.id === chosen) ?? routes[0] ?? null;
  // A stop that has been reached is dropped, so the route does not lead back to it.
  useEffect(() => {
    if (me) setStops((list) => (list.some((p) => near(p, me)) ? list.filter((p) => !near(p, me)) : list));
  }, [me]);
  const pins: Pin[] = [];
  if (to) pins.push({ id: 'to', ...to, label: job.kind === 'alert' ? 'Emergency' : 'Your job', kind: job.kind === 'alert' ? 'alert' : 'site' });
  if (here) pins.push({ id: 'me', ...here, label: 'You', kind: 'guard' });
  stops.forEach((p, i) => pins.push({ id: `stop${i}`, ...p, label: `Stop ${i + 1}`, kind: 'spare' }));
  const lines: Line[] = routes.map((r) => ({ points: r.points, dashed: r.approximate, google: r.source === 'google', faded: r.id !== route?.id }));
  const pick = adding ? (lat: number, lng: number) => { setStops((list) => [...list, { lat, lng }].slice(0, 3)); setAdding(false); } : undefined;
  const stale = !!way?.received && Date.now() - way.received > 30_000;
  const arrive = job.kind === 'alert' && !job.arrived
    ? <button onClick={() => { setDriving(false); arrived(); }} className="block w-full rounded-xl bg-[#f4b400] px-4 py-4 text-xl font-extrabold text-[#05080f]">I have arrived</button>
    : null;
  return (
    <section aria-label="Your job" aria-live="polite" className="space-y-3 rounded-2xl border-2 border-[#f4b400] p-5 text-center">
      <p className="font-display text-2xl font-extrabold text-white">{job.kind === 'alert' ? 'Emergency: go now' : 'Your job'}</p>
      <p className="text-xl text-white">{job.address ?? 'Ask the control room for the address.'}</p>
      {alarm.ringing && <button onClick={alarm.stop} className="block w-full rounded-xl bg-[#e2231a] px-4 py-5 text-2xl font-extrabold text-white motion-safe:animate-pulse">I am going</button>}
      {to ? (
        <>
          {adding && <p className="text-lg font-bold text-[#f4b400]">Tap the map where you need to stop.</p>}
          <div className="relative h-[52dvh] min-h-72 overflow-hidden rounded-xl"><SiteMap label="Map of the way to your job" pins={pins} lines={lines} onPick={pick} className="absolute inset-0" /></div>
          {route && <p className="text-xl font-extrabold text-white">{etaText(route, walk)}</p>}
          {route && !route.approximate && route.source === 'google' && (
            // The first words are spoken from the tap itself, which phones require before they will talk.
            <button onClick={() => { alarm.stop(); say('Starting directions'); setDriving(true); }} className="block w-full rounded-xl bg-[#2563eb] px-4 py-5 text-2xl font-extrabold text-white">Start</button>
          )}
          {driving && (
            <Drive route={route} me={here} to={to} pins={pins} lines={lines} walk={walk} stale={stale} noSignal={state === 'no_location' || !me} onStop={() => setDriving(false)}>{arrive}</Drive>
          )}
          {routes.length > 1 && (
            <div role="group" aria-label="Choose a way" className="flex gap-2">
              {routes.map((r, i) => (
                <button key={r.id} aria-pressed={r.id === route?.id} onClick={() => setChosen(r.id)} className={choice(r.id === route?.id)}>
                  Way {i + 1}<span className="block text-sm">{Math.max(1, Math.round(r.durationS / 60))} min, {distanceText(r.distanceM)}</span>
                </button>
              ))}
            </div>
          )}
          {way?.options && (
            <>
              <button aria-expanded={more} onClick={() => setMore((v) => !v)} className="text-base text-white/80 underline">{more ? 'Fewer options' : 'Walking or a stop on the way'}</button>
              {more && (
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <button aria-pressed={!walk} onClick={() => setWalk(false)} className={choice(!walk)}>Driving</button>
                    <button aria-pressed={walk} onClick={() => setWalk(true)} className={choice(walk)}>Walking</button>
                  </div>
                  <div className="flex gap-2">
                    <button disabled={stops.length >= 3} aria-pressed={adding} onClick={() => setAdding((v) => !v)} className={choice(adding)}>{adding ? 'Cancel' : 'Add a stop'}</button>
                    {stops.length > 0 && <button onClick={() => { setStops([]); setAdding(false); }} className={choice(false)}>Remove stops</button>}
                  </div>
                </div>
              )}
            </>
          )}
        </>
      ) : <p className="text-lg font-bold text-[#ffb3ae]">No map position was sent. Call the control room.</p>}
      {job.arrived && <p className="text-xl font-extrabold text-[#7ee2a8]">You told the control room you have arrived.</p>}
      {arrive}
      {err && <p role="alert" className="text-lg font-bold text-[#ffb3ae]">{err}</p>}
      {state === 'on' && <p className="text-lg font-bold text-[#7ee2a8]">Your location is being shared. Keep this screen open.</p>}
      {state === 'starting' && <p className="text-lg text-white/80">Finding your location. If your phone asks, tap Allow.</p>}
      {state === 'no_location' && <p className="text-lg font-bold text-[#ffb3ae]">Location is off. Turn it on for this site in your phone settings, then open this page again.</p>}
      {state === 'no_network' && <p className="text-lg font-bold text-[#ffb3ae]">No connection. Your location is not being sent.</p>}
    </section>
  );
}
