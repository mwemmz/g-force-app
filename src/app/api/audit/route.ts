import { route, parseQuery } from '@/server/http';
import { auditLog } from '@/server/services/reports';
import { listQuery } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed', cap: 'audit:read' }, async ({ req }) => {
  const q = parseQuery(req, listQuery);
  return auditLog(q.limit, q.offset);
});
