'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Building2, Phone, Search, UserRound } from '@/components/icons';
import { api, errorText, fmtDate, fmtDateTime } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import Pill from '@/components/ui/Pill';
import { ErrorNote, btnGhost, btnPrimary, inputCls } from '@/components/ui/Field';

type Item = { id: string; fullName: string; email: string; phone: string | null; type: 'individual' | 'corporate'; company: string | null; status: string; createdAt: string; bookings: number; openBookings: number; alerts30d: number };
type List = { counts: { individual: number; corporate: number; total: number }; items: Item[] };
type Detail = {
  client: Item; bookings: { id: string; status: string; siteName: string; startDate: string; endDate: string; guards: number; guardName: string | null }[];
  alerts: { id: string; type: string; status: string; at: string }[]; notes: { id: string; body: string; at: string; author: string | null }[];
  groups: { id: string; name: string }[]; ratingsGiven: { avg: number | null; count: number };
};

const card = 'rounded-2xl border border-border bg-card p-4';

export default function ClientsPanel({ type, isAdmin }: { type: 'individual' | 'corporate' | null; isAdmin: boolean }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const path = `/clients?limit=100${type ? `&type=${type}` : ''}${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ''}`;
  const { data, error } = usePoll<List>(path, 20000);
  const title = type === 'individual' ? 'Individual clients' : type === 'corporate' ? 'Corporate clients' : 'All clients';

  return (
    <div className="mx-auto max-w-screen-xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-foreground" aria-live="polite">{data ? (type ? `${data.counts[type]} ${title.toLowerCase()}` : `${data.counts.total} clients: ${data.counts.individual} individual, ${data.counts.corporate} corporate`) : 'Loading...'}</p>
          <p className="text-xs text-muted-foreground">Choose a client to see their file.{data && data.items.length >= 100 ? ' Showing the first 100: search to find others.' : ''}</p>
        </div>
        <label className="relative block w-full sm:w-72">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input className={`${inputCls} pl-9`} placeholder="Search name, company, email or phone" value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} aria-label={`Search ${title.toLowerCase()}`} />
        </label>
      </div>
      <ErrorNote text={error} />
      <div className="grid gap-4 xl:grid-cols-[1fr_24rem]">
        <div className={`${card} md:overflow-x-auto`}>
          {/* Phones: one row per client. The wide table would be cut off. */}
          <ul className="divide-y divide-border md:hidden">
            {data?.items.map((c) => (
              <li key={c.id}>
                <button className="flex min-h-14 w-full items-center gap-3 py-2 text-left" onClick={() => { setOpen(c.id); setTimeout(() => document.querySelector('[aria-label="Client file"]')?.scrollIntoView(), 300); }} aria-label={`Open ${c.fullName}`}>
                  {c.type === 'corporate' ? <Building2 size={22} className="shrink-0 text-muted-foreground" aria-hidden /> : <UserRound size={22} className="shrink-0 text-muted-foreground" aria-hidden />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-foreground">{c.company || c.fullName}</span>
                    <span className="block truncate text-xs text-muted-foreground">{c.openBookings} open booking{c.openBookings === 1 ? '' : 's'}{c.alerts30d ? `, ${c.alerts30d} alert${c.alerts30d === 1 ? '' : 's'} in 30 days` : ''}</span>
                  </span>
                  {c.status !== 'active' && <Pill status={c.status} />}
                </button>
              </li>
            ))}
            {data && !data.items.length && <li className="py-6 text-center text-sm text-muted-foreground">No clients match.</li>}
          </ul>
          <table className="hidden w-full min-w-[640px] md:table text-left text-xs">
            <thead className="text-muted-foreground"><tr><th className="py-2">Client</th><th>Type</th><th>Open bookings</th><th>Alerts (30 days)</th><th>Status</th><th>Joined</th></tr></thead>
            <tbody className="[&_td]:py-2.5 [&_td]:pr-3">
              {data?.items.map((c) => (
                <tr key={c.id} className={`cursor-pointer border-t border-border align-top hover:bg-muted ${open === c.id ? 'bg-muted' : ''}`} onClick={() => setOpen(c.id)}>
                  <td>
                    <button className="text-left" onClick={() => setOpen(c.id)} aria-label={`Open ${c.fullName}`}>
                      <p className="font-bold text-foreground">{c.company || c.fullName}</p>
                      <p className="text-muted-foreground">{c.company ? `${c.fullName} · ` : ''}{c.email}</p>
                    </button>
                  </td>
                  <td><span className="inline-flex items-center gap-1 text-muted-foreground">{c.type === 'corporate' ? <Building2 size={14} aria-hidden /> : <UserRound size={14} aria-hidden />}{c.type === 'corporate' ? 'Corporate' : 'Individual'}</span></td>
                  <td className="font-semibold text-foreground">{c.openBookings}</td>
                  <td className="font-semibold text-foreground">{c.alerts30d}</td>
                  <td><Pill status={c.status} /></td>
                  <td className="text-muted-foreground">{fmtDate(c.createdAt)}</td>
                </tr>
              ))}
              {data && !data.items.length && <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">No clients match.</td></tr>}
            </tbody>
          </table>
        </div>
        <div>{open ? <ClientFile id={open} isAdmin={isAdmin} onClose={() => setOpen(null)} /> : <div className={`${card} hidden text-sm text-muted-foreground md:block`}>Choose a client to see their bookings, alerts, groups and your team&apos;s notes.</div>}</div>
      </div>
    </div>
  );
}

function ClientFile({ id, isAdmin, onClose }: { id: string; isAdmin: boolean; onClose: () => void }) {
  const { data, error, reload } = usePoll<Detail>(`/clients/${id}`, 30000);
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const c = data?.client;

  async function addNote(e: React.FormEvent) {
    e.preventDefault(); if (!note.trim() || busy) return;
    setBusy(true); setErr(null);
    try { await api(`/clients/${id}/notes`, { body: { body: note.trim() } }); setNote(''); await reload(); } catch (e2) { setErr(errorText(e2)); } finally { setBusy(false); }
  }
  async function setStatus(status: 'active' | 'disabled') {
    if (status === 'disabled' && !confirm('Disable this client? They will be signed out and cannot use the app until you turn it back on.')) return;
    setErr(null);
    try { await api(`/admin/users/${id}`, { method: 'PATCH', body: { status } }); await reload(); } catch (e2) { setErr(errorText(e2)); }
  }
  if (!c) return <div className={card}>{error ? <ErrorNote text={error} /> : <p className="text-sm text-muted-foreground">Loading...</p>}</div>;
  return (
    <section className={`${card} space-y-4`} aria-label="Client file">
      <div className="flex items-start justify-between gap-2">
        <div><h2 className="text-lg font-extrabold text-foreground">{c.company || c.fullName}</h2>{c.company && <p className="text-xs text-muted-foreground">{c.fullName}</p>}</div>
        <button className={btnGhost} onClick={onClose} aria-label="Close client file">Close</button>
      </div>
      <div className="flex flex-wrap gap-1.5"><Pill tone="info">{c.type === 'corporate' ? 'Corporate' : 'Individual'}</Pill><Pill status={c.status} />
        {data.ratingsGiven.count > 0 && <Pill tone="mute">Rates us {data.ratingsGiven.avg}/5</Pill>}</div>
      <div className="space-y-1 text-xs">
        <a className="block font-semibold text-info underline-offset-2 hover:underline" href={`mailto:${c.email}`}>{c.email}</a>
        {c.phone && <a className="inline-flex items-center gap-1.5 font-semibold text-info underline-offset-2 hover:underline" href={`tel:${c.phone}`}><Phone size={14} aria-hidden />{c.phone}</a>}
        <p className="text-muted-foreground">Joined {fmtDate(c.createdAt)}</p>
      </div>
      {isAdmin && <div>{c.status === 'active' ? <button className={btnGhost} onClick={() => setStatus('disabled')}>Disable client</button> : <button className={btnGhost} onClick={() => setStatus('active')}>Turn back on</button>}</div>}
      <ErrorNote text={err ?? error} />

      <Block title="Groups">{data.groups.length ? <div className="flex flex-wrap gap-1.5">{data.groups.map((g) => <Link key={g.id} href="/admin-dashboard?tab=messages" className="rounded-full border border-border px-2.5 py-1 text-2xs font-bold text-foreground hover:bg-muted">{g.name}</Link>)}</div> : <Empty>Not in any group.</Empty>}</Block>
      <Block title="Bookings">{data.bookings.length ? <ul className="space-y-1.5 text-xs">{data.bookings.map((b) => <li key={b.id} className="flex items-center justify-between gap-2"><span><span className="font-semibold text-foreground">{b.siteName}</span><span className="block text-muted-foreground">{fmtDate(b.startDate)} to {fmtDate(b.endDate)}{b.guardName ? ` · ${b.guardName}` : ''}</span></span><Pill status={b.status} /></li>)}</ul> : <Empty>No bookings yet.</Empty>}</Block>
      <Block title="Recent alerts">{data.alerts.length ? <ul className="space-y-1.5 text-xs">{data.alerts.map((a) => <li key={a.id} className="flex items-center justify-between gap-2"><span className="capitalize text-foreground">{a.type} <span className="text-muted-foreground">· {fmtDateTime(a.at)}</span></span><Pill status={a.status} /></li>)}</ul> : <Empty>No alerts.</Empty>}</Block>
      <Block title="Staff notes">
        <form onSubmit={addNote} className="space-y-2">
          <textarea className={`${inputCls} min-h-20`} placeholder="Add a note for the team, for example when to call" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} aria-label="New note" />
          <button className={btnPrimary} disabled={busy || !note.trim()}>Save note</button>
        </form>
        {data.notes.length > 0 && <ul className="mt-3 space-y-2">{data.notes.map((n) => <li key={n.id} className="rounded-lg bg-muted p-2.5 text-xs"><p className="whitespace-pre-wrap text-foreground">{n.body}</p><p className="mt-1 text-2xs text-muted-foreground">{n.author ?? 'Team'} · {fmtDateTime(n.at)}</p></li>)}</ul>}
      </Block>
    </section>
  );
}
const Block = ({ title, children }: { title: string; children: React.ReactNode }) => <div><h3 className="mb-1.5 text-xs font-extrabold text-foreground">{title}</h3>{children}</div>;
const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-xs text-muted-foreground">{children}</p>;
