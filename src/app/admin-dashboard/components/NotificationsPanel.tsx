'use client';

import React from 'react';
import Link from 'next/link';
import { api, fmtDateTime } from '@/lib/api';
import { usePoll } from '@/lib/usePoll';
import Pill from '@/components/ui/Pill';
import { ErrorNote, btnGhost } from '@/components/ui/Field';

type Data = { unread: number; items: { id: number | string; at: string; title: string; href: string; tone: 'bad' | 'warn' | 'info' | 'good'; unread: boolean }[] };

export default function NotificationsPanel() {
  const { data, error, reload } = usePoll<Data>('/notifications', 10000);
  const markSeen = async () => { try { await api('/notifications/seen', { body: {} }); } catch { /* shown on next poll */ } reload(); };
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div><h1 className="text-2xl font-extrabold tracking-tight text-foreground">Notifications</h1><p className="text-xs text-muted-foreground">{data ? (data.unread ? `${data.unread} new` : 'You are all caught up.') : 'Loading...'}</p></div>
        <button className={btnGhost} onClick={markSeen} disabled={!data?.unread}>Mark all as read</button>
      </div>
      <ErrorNote text={error} />
      <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
        {data?.items.map((n) => (
          <li key={n.id}><Link href={n.href} className={`flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-muted ${n.unread ? 'font-bold' : ''}`}>
            <span className="text-foreground">{n.title}<span className="block text-2xs font-normal text-muted-foreground">{fmtDateTime(n.at)}</span></span>
            {n.unread && <Pill tone={n.tone === 'bad' ? 'bad' : n.tone === 'warn' ? 'warn' : n.tone === 'good' ? 'good' : 'info'}>New</Pill>}
          </Link></li>
        ))}
        {data && !data.items.length && <li className="px-4 py-8 text-center text-sm text-muted-foreground">Nothing yet.</li>}
      </ul>
    </div>
  );
}
