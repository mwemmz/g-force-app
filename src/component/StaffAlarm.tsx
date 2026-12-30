'use client';

import React from 'react';
import Link from 'next/link';
import { usePoll } from '@/lib/usePoll';
import { Siren } from '@/components/icons';

type Alert = { id: string; type: string; status: string; client: { name: string } };

// On every control-room screen except the dashboard and the live map (which show them already): an unanswered emergency cannot be missed by being elsewhere.
export default function StaffAlarm() {
  const { data } = usePoll<Alert[]>('/alerts?status=open&limit=20&offset=0', 4000);
  const waiting = (data ?? []).filter((a) => a.status === 'triggered');
  if (!waiting.length) return null;
  return (
    <Link href="/admin-dashboard?tab=map" role="alert" className="sticky top-14 z-30 flex min-h-12 items-center justify-center gap-2 bg-danger-solid px-4 py-2 text-center text-sm font-extrabold text-white md:top-[72px]">
      <Siren size={18} aria-hidden />{waiting.length === 1 ? `New ${waiting[0].type} emergency from ${waiting[0].client.name}` : `${waiting.length} emergencies waiting`}. Tap to see the route.
    </Link>
  );
}
