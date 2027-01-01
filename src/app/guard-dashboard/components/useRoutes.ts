import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

export type Way = {
  position: { lat: number; lng: number } | null;
  routes: { id: string; points: [number, number][]; distanceM: number; durationS: number; approximate: boolean; source?: 'google' }[];
  options: boolean;
};

/** The ways to the job, asked for again every 8 seconds and as soon as the guard changes walking or stops. */
export function useRoutes(walk: boolean, stops: { lat: number; lng: number }[]) {
  const [way, setWay] = useState<Way | null>(null);
  const body = JSON.stringify({ walk, stops });
  useEffect(() => {
    let dead = false;
    const load = async () => {
      if (document.visibilityState !== 'visible') return;
      try { const d = await api<Way>('/guard/route', { body: JSON.parse(body) }); if (!dead) setWay(d); } catch { /* the last answer stays */ }
    };
    void load();
    const t = setInterval(load, 8000);
    return () => { dead = true; clearInterval(t); };
  }, [body]);
  return way;
}
