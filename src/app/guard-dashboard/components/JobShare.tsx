'use client';

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { etaText } from '@/lib/eta';
import { useAlarm } from './useAlarm';
import type { Line, Pin } from '@/components/SiteMap';
import { api, errorText } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';

type Job = { kind: 'alert' | 'booking'; id?: string; arrived?: boolean; address: string | null; lat?: number | null; lng?: number | null } | null;
type Way = { position: { lat: number; lng: number } | null; route: { points: [number, number][]; distanceM: number; durationS: number; approximate: boolean; source?: 'google' } | null };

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
  return <JobCard job={job} me={me} state={state} alarm={alarm} err={err} arrived={async () => {
    setErr(null);
    try { await api('/guard/arrived', { body: {} }); await reload(); } catch (e) { setErr(errorText(e)); }
  }} />;
}

function JobCard({ job, me, state, alarm, err, arrived }: { job: NonNullable<Job>; me: { lat: number; lng: number } | null; state: 'starting' | 'on' | 'no_location' | 'no_network'; alarm: { ringing: boolean; stop: () => void }; err: string | null; arrived: () => void }) {
  const { data: way } = usePoll<Way>('/guard/route', 8000);
  const to = job.lat != null && job.lng != null ? { lat: job.lat, lng: job.lng } : null;
  const here = me ?? way?.position ?? null;
  const route = way?.route ?? null;
  const pins: Pin[] = [];
  if (to) pins.push({ id: 'to', ...to, label: job.kind === 'alert' ? 'Emergency' : 'Your job', kind: job.kind === 'alert' ? 'alert' : 'site' });
  if (here) pins.push({ id: 'me', ...here, label: 'You', kind: 'guard' });
  const lines: Line[] = route ? [{ points: route.points, dashed: route.approximate, google: route.source === 'google' }] : [];
  return (
    <section aria-label="Your job" aria-live="polite" className="space-y-3 rounded-2xl border-2 border-[#f4b400] p-5 text-center">
      <p className="font-display text-2xl font-extrabold text-white">{job.kind === 'alert' ? 'Emergency: go now' : 'Your job'}</p>
      <p className="text-xl text-white">{job.address ?? 'Ask the control room for the address.'}</p>
      {alarm.ringing && <button onClick={alarm.stop} className="block w-full rounded-xl bg-[#e2231a] px-4 py-5 text-2xl font-extrabold text-white motion-safe:animate-pulse">I am going</button>}
      {to ? (
        <>
          <div className="relative h-[52dvh] min-h-72 overflow-hidden rounded-xl"><SiteMap label="Map of the way to your job" pins={pins} lines={lines} className="absolute inset-0" /></div>
          {route && <p className="text-xl font-extrabold text-white">{etaText(route)}</p>}
          <a className="inline-block text-base text-white/80 underline" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${to.lat},${to.lng}`}>Spoken directions in Google Maps</a>
        </>
      ) : <p className="text-lg font-bold text-[#ffb3ae]">No map position was sent. Call the control room.</p>}
      {job.kind === 'alert' && (job.arrived
        ? <p className="text-xl font-extrabold text-[#7ee2a8]">You told the control room you have arrived.</p>
        : <button onClick={arrived} className="block w-full rounded-xl bg-[#f4b400] px-4 py-4 text-xl font-extrabold text-[#05080f]">I have arrived</button>)}
      {err && <p role="alert" className="text-lg font-bold text-[#ffb3ae]">{err}</p>}
      {state === 'on' && <p className="text-lg font-bold text-[#7ee2a8]">Your location is being shared. Keep this screen open.</p>}
      {state === 'starting' && <p className="text-lg text-white/80">Finding your location. If your phone asks, tap Allow.</p>}
      {state === 'no_location' && <p className="text-lg font-bold text-[#ffb3ae]">Location is off. Turn it on for this site in your phone settings, then open this page again.</p>}
      {state === 'no_network' && <p className="text-lg font-bold text-[#ffb3ae]">No connection. Your location is not being sent.</p>}
    </section>
  );
}
