'use client';

import { useEffect } from 'react';
import { reconnect } from '@/lib/push';

export default function PushReconnect({ owner }: { owner: string }) {
  useEffect(() => { reconnect(owner).catch(() => null); }, [owner]);
  return null;
}
