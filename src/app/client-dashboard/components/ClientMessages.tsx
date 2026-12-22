'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import GroupChat from '@/components/GroupChat';
import PageHero from '@/components/PageHero';
import { IMG } from '@/lib/imagery';
import { Messages, Siren } from '@/components/icons';
import { usePoll } from '@/lib/usePoll';
import { ErrorNote } from '@/components/ui/Field';
import PushToggle from '@/components/PushToggle';

type Group = { id: string; name: string; kindLabel: string; posting: string; unread: number; last: { body: string; at: string } | null };

export default function ClientMessages({ owner }: { owner: string }) {
  const { data, error, reload } = usePoll<Group[]>('/chat/groups', 10000);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      {/* An open chat gets the whole screen, so the box for writing is never hidden. */}
      {!open && (<>
        <PageHero img={IMG.alerts} title="Messages" sub="Notices and chats from G-Force" />
        <PushToggle owner={owner} />
        <Link href="/client-dashboard/ask" className="gf-panel flex min-h-14 items-center gap-3 p-4 text-sm font-bold text-foreground"><Messages size={22} aria-hidden />Ask G-Force a question<span className="ml-auto text-xs font-normal text-muted-foreground">Private. We reply within 24 hours.</span></Link>
        <p className="flex items-start gap-2 text-xs text-muted-foreground"><Siren size={16} className="mt-0.5 shrink-0" aria-hidden />In an emergency, use the red alert button on your home screen, not messages.</p>
      </>)}
      <ErrorNote text={error} />
      {open ? <GroupChat key={open} groupId={open} staff={false} onBack={() => { setOpen(null); void reload(); }} /> : (
        <ul className="space-y-2" aria-label="Your groups">
          {data?.map((g) => (
            <li key={g.id}><button onClick={() => setOpen(g.id)} className="gf-panel w-full p-4 text-left">
              <span className="flex items-center justify-between gap-2"><span className="text-base font-extrabold text-foreground">{g.name}</span>{g.unread > 0 && <span className="grid min-w-6 place-items-center rounded-full bg-danger-solid px-2 text-xs font-extrabold leading-6 text-white" aria-label={`${g.unread} new`}>{g.unread}</span>}</span>
              <span className="block text-xs text-muted-foreground">{g.kindLabel} · {g.posting === 'staff_only' ? 'Announcements' : 'You can reply'}</span>
              {g.last && <span className="mt-1 block truncate text-sm text-muted-foreground">{g.last.body}</span>}
            </button></li>
          ))}
          {data && !data.length && <li className="gf-panel p-6 text-center text-sm text-muted-foreground">You are not in any group yet. When G-Force posts a notice for you, it will appear here.</li>}
        </ul>
      )}
    </div>
  );
}
