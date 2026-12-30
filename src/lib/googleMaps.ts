import { api } from '@/lib/api';

// Loads Google Maps once for the whole app. Resolves false when no key is set or Google refuses it, and the other map is used.
let loading: Promise<boolean> | null = null;
const listeners = new Set<() => void>();

export function onGoogleRefused(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }

export function loadGoogleMaps(): Promise<boolean> {
  loading ??= (async () => {
    const { key } = await api<{ key: string | null }>('/maps/config', { keepPage: true });
    if (!key) return false;
    return new Promise<boolean>((resolve) => {
      const w = window as any;
      const fail = () => { clearTimeout(giveUp); resolve(false); listeners.forEach((f) => f()); };
      const giveUp = setTimeout(fail, 10_000);
      w.__gfMaps = () => { clearTimeout(giveUp); resolve(true); };
      w.gm_authFailure = () => { loading = Promise.resolve(false); fail(); };
      const s = document.createElement('script');
      s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&loading=async&callback=__gfMaps&v=weekly`;
      s.async = true;
      s.onerror = fail;
      document.head.appendChild(s);
    });
  })().catch(() => { loading = null; return false; });
  return loading;
}
