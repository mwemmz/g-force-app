import { route, parseQuery } from '@/server/http';
import { summary } from '@/server/services/reports';
import { reportQuery } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed', cap: 'report:read' }, async ({ req }) => {
  const q = parseQuery(req, reportQuery);
  return summary(q.from, q.to);
});
