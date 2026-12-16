import { route } from '@/server/http';
import { assignmentsCsv, logExport } from '@/server/services/reports';
import { csvResponse } from '@/server/csvResponse';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed', cap: 'report:export' }, async ({ session, ip }) => {
  await logExport(session, 'assignments', ip);
  return csvResponse('guard-assignments.csv', await assignmentsCsv());
});
