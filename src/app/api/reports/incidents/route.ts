import { route, parseQuery, forbidden } from '@/server/http';
import { can } from '@/server/authz';
import { incidents, incidentsCsv, logExport } from '@/server/services/reports';
import { reportQuery } from '@/server/validators';
import { csvResponse } from '@/server/csvResponse';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed', cap: 'report:read' }, async ({ req, session, ip }) => {
  const q = parseQuery(req, reportQuery);
  if (q.format === 'csv') {
    if (!can(session.role, 'report:export')) throw forbidden();
    await logExport(session, 'incidents', ip);
    return csvResponse('incidents.csv', await incidentsCsv(q.from, q.to));
  }
  return incidents(q.from, q.to);
});
