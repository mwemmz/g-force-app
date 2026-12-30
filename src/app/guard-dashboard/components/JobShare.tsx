'use client';

import React, { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';

type Job = { kind: 'alert' | 'booking'; address: string | null; lat?: number | null; lng?: number | null } | null;

// While the guard has a job, their position goes to the control room every 10 seconds. A web page can only do this while it is open.
export default function JobShare() {
  const { data } = usePoll<{ job: Job }>('/guard/location', 10000);
  const job = data?.job ?? null;
  const [state, setState] = useState<'starting' | 'on' | 'no_location' | 'no_network'>('starting');
  const latest = useRef<GeolocationPosition | null>(null);
  const active = !!job;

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
      (p) => { latest.current = p; if (first) { first = false; void send(); } },
      (e) => { if (e.code === e.PERMISSION_DENIED) setState('no_location'); },
      { enableHighAccuracy: true, maximumAge: 5000 });
    // A guard standing still gets no new readings, so ask for one each time.
    const t = setInterval(() => { navigator.geolocation.getCurrentPosition((p) => { latest.current = p; void send(); }, () => void send(), { enableHighAccuracy: true, timeout: 8000, maximumAge: 5000 }); }, 10_000);
    return () => { navigator.geolocation.clearWatch(watch); clearInterval(t); latest.current = null; setState('starting'); };
  }, [active]);

  if (!job) return null;
  return (
    <section aria-label="Your job" aria-live="polite" className="space-y-3 rounded-2xl border-2 border-[#f4b400] p-5 text-center">
      <p className="font-display text-2xl font-extrabold text-white">{job.kind === 'alert' ? 'Emergency: go now' : 'Your job'}</p>
      <p className="text-xl text-white">{job.address ?? 'Ask the control room for the address.'}</p>
      {job.lat != null && job.lng != null && (
        <a className="block rounded-xl bg-[#f4b400] px-4 py-4 text-xl font-extrabold text-[#05080f]" target="_blank" rel="noopener noreferrer"
          href={`https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${job.lat},${job.lng}`}>Show me the way</a>
      )}
      {state === 'on' && <p className="text-lg font-bold text-[#7ee2a8]">Your location is being shared. Keep this screen open.</p>}
      {state === 'starting' && <p className="text-lg text-white/80">Finding your location. If your phone asks, tap Allow.</p>}
      {state === 'no_location' && <p className="text-lg font-bold text-[#ffb3ae]">Location is off. Turn it on for this site in your phone settings, then open this page again.</p>}
      {state === 'no_network' && <p className="text-lg font-bold text-[#ffb3ae]">No connection. Your location is not being sent.</p>}
    </section>
  );
}
