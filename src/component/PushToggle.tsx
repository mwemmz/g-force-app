'use client';

import React, { useEffect, useState } from 'react';
import { Bell } from '@/components/icons';
import { errorText } from '@/lib/api';
import { fetchPushKey, pushState, turnOff, turnOn, type PushState } from '@/lib/push';
import { ErrorNote } from '@/components/ui/Field';

const TEXT: Record<PushState, { title: string; detail: string }> = {
  off: { title: 'Get an alert for new messages', detail: 'Your phone will tell you when G-Force writes. The message itself is not shown on the lock screen.' },
  on: { title: 'Alerts are on', detail: 'This phone will tell you when G-Force writes.' },
  blocked: { title: 'Alerts are blocked', detail: 'Open your browser settings for this site, allow notifications, then come back.' },
  'needs-home-screen': { title: 'Get alerts on your iPhone', detail: 'Tap the Share button, choose Add to Home Screen, then open G-Force from your home screen and turn alerts on.' },
  unsupported: { title: 'This browser cannot show alerts', detail: 'Open G-Force in Chrome on Android, or Safari on iPhone.' },
};

export default function PushToggle({ owner }: { owner: string }) {
  const [state, setState] = useState<PushState | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    void pushState(owner).then(setState);
    fetchPushKey().then(setKey).catch((e) => setErr(errorText(e)));
  }, [owner]);
  if (!state) return null;

  async function toggle() {
    setBusy(true); setErr(null);
    try {
      if (state === 'on') { await turnOff(); setState('off'); } else setState(await turnOn(owner, key!));
    } catch (e) { setErr(e instanceof Error && e.name === 'AbortError' ? 'Your phone could not set up alerts. Check your connection and try again.' : errorText(e)); } finally { setBusy(false); }
  }
  const t = TEXT[state];
  return (
    <section className="gf-panel flex flex-wrap items-center gap-3 p-4" aria-label="Phone alerts">
      <Bell size={22} className="shrink-0 text-gold" aria-hidden />
      <div className="min-w-0 flex-1 basis-48"><h2 className="text-sm font-extrabold text-foreground">{t.title}</h2><p className="text-xs text-muted-foreground">{t.detail}</p></div>
      {state === 'off' && <button onClick={() => void toggle()} disabled={busy || !key} className="min-h-11 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground disabled:opacity-50">{busy ? 'Please wait...' : 'Turn on'}</button>}
      {state === 'on' && <button onClick={() => void toggle()} disabled={busy} className="min-h-11 rounded-lg border border-border px-4 text-sm font-bold text-foreground">Turn off</button>}
      <div className="w-full empty:hidden"><ErrorNote text={err} /></div>
    </section>
  );
}
