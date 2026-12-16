'use client';

import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import OpsBoard from './OpsBoard';
import GuardsPanel from './GuardsPanel';
import UsersPanel from './UsersPanel';

export default function AdminDashboardClient({ role, canWriteGuards, canCancel }: { role: string; canWriteGuards: boolean; canCancel: boolean }) {
  const tab = useSearchParams().get('tab') ?? 'overview';
  const [, force] = useState(0);
  useEffect(() => { force((n) => n + 1); }, [tab]);
  if (tab === 'guards') return <GuardsPanel canWrite={canWriteGuards} />;
  if (tab === 'users' && role === 'admin') return <UsersPanel />;
  return <OpsBoard canCancel={canCancel} />;
}
