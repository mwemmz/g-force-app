import { route } from '@/server/http';
import { opsOverview } from '@/server/services/reports';
import { listAlerts } from '@/server/services/alerts';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed', cap: 'ops:read' }, async ({ session }) => {
  const o = await opsOverview();
  const alerts = await listAlerts(session, { limit: 50, offset: 0, status: 'open' });
  return { ...o, alerts };
});
