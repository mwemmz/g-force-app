'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorText } from './api';

/** Loads an API path now and every `ms` milliseconds while the tab is visible. */
export function usePoll<T>(path: string | null, ms = 5000) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const alive = useRef(true);

  const reload = useCallback(async () => {
    if (!path) return;
    try {
      const d = await api<T>(path);
      if (alive.current) { setData(d); setError(null); }
    } catch (e) {
      if (alive.current) setError(errorText(e));
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    alive.current = true;
    reload();
    const t = setInterval(() => { if (document.visibilityState === 'visible') reload(); }, ms);
    const onVis = () => { if (document.visibilityState === 'visible') reload(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { alive.current = false; clearInterval(t); document.removeEventListener('visibilitychange', onVis); };
  }, [reload, ms]);

  return { data, error, loading, reload };
}
