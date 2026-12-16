import { route } from '@/server/http';
import { getDb } from '@/server/db';

export const dynamic = 'force-dynamic';
// Light count for the header badge; no personal data.
export const GET = route({ mode: 'authed', cap: 'ops:read' }, async () => {
  const r = await (await getDb()).q<{ n: number }>(`select count(*)::int as n from alerts where status in ('triggered','acknowledged','dispatched')`);
  return { openAlerts: r[0].n };
});
