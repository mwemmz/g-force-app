'use client';

import React, { useState } from 'react';
import { Star } from '@/components/icons';
import { api, errorText, fmtDate } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import { ErrorNote } from '@/components/ui/Field';

type Pending = { bookingId: string; siteName: string; endDate: string; guardName: string | null };

/** Asks a client to rate a finished booking. Shows nothing when there is nothing to rate. */
export default function RatePrompt() {
  const { data, reload } = usePoll<Pending[]>('/ratings/pending', 60000);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [thanks, setThanks] = useState(false);
  const [later, setLater] = useState<string | null>(null);
  const p = data?.[0];
  if ((!p && !thanks) || (p && later === p.bookingId)) return null;
  if (!p) return <p role="status" className="gf-panel p-4 text-sm font-bold text-foreground">Thank you. Your rating helps us look after you better.</p>;

  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (!stars || busy) return;
    setBusy(true); setErr(null);
    try { await api('/ratings', { body: { bookingId: p!.bookingId, stars, ...(comment.trim() ? { comment: comment.trim() } : {}) } }); setStars(0); setComment(''); setThanks(true); await reload(); } catch (e2) { setErr(errorText(e2)); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="gf-panel space-y-3 p-4" aria-label="Rate your guard">
      <div><h2 className="text-base font-extrabold text-foreground">How was {p.guardName ? p.guardName : 'your guard'} at {p.siteName}?</h2><p className="text-xs text-muted-foreground">Finished {fmtDate(p.endDate)}. Only G-Force staff see your rating.</p></div>
      <div className="flex gap-1" role="radiogroup" aria-label="Stars">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => setStars(n)} className="grid h-12 w-12 place-items-center rounded-lg active:scale-95">
            <Star size={34} weight={n <= stars ? 'fill' : 'regular'} className={n <= stars ? 'text-gold' : 'text-muted-foreground'} />
          </button>
        ))}
      </div>
      <textarea className="min-h-16 w-full rounded-lg border border-border bg-input px-3 py-2 text-base text-foreground placeholder:text-muted-foreground sm:text-sm" placeholder="Anything you want us to know? (optional)" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} aria-label="Comment" />
      <ErrorNote text={err} />
      <button className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground disabled:opacity-50" disabled={!stars || busy}>Send rating</button>
      <button type="button" className="ml-2 min-h-11 px-3 text-sm font-bold text-muted-foreground underline" onClick={() => setLater(p.bookingId)}>Not now</button>
    </form>
  );
}
