'use client';
import { useEffect, useState } from 'react';

export type Theme = 'dark' | 'light';
const KEY = 'gf.theme';

// The client app is dark by default. Light mode is a class on the .client-dashboard wrapper, remembered per browser.
function apply(t: Theme) {
  document.querySelectorAll('.client-dashboard').forEach((el) => el.classList.toggle('gf-light', t === 'light'));
}
function stored(): Theme {
  try { return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark'; } catch { return 'dark'; }
}

export function useTheme(): [Theme, () => void] {
  const [t, setT] = useState<Theme>('dark');
  useEffect(() => {
    const t0 = stored();
    setT(t0); apply(t0);
    const on = () => setT(stored());
    window.addEventListener('gf-theme', on);
    return () => window.removeEventListener('gf-theme', on);
  }, []);
  const flip = () => {
    const n: Theme = stored() === 'light' ? 'dark' : 'light';
    try { localStorage.setItem(KEY, n); } catch { /* storage unavailable: the choice lasts until reload */ }
    apply(n); setT(n); window.dispatchEvent(new Event('gf-theme'));
  };
  return [t, flip];
}
