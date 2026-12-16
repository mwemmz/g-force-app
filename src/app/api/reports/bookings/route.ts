import { route, parseQuery } from '@/server/http';
import { bookingsCsv, logExport } from '@/server/services/reports';
import { reportQuery } from '@/server/validators';
import { csvResponse } from '@/server/csvResponse';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed', cap: 'report:export' }, async ({ req, session, ip }) => {
  const q = parseQuery(req, reportQuery);
  await logExport(session, 'bookings', ip);
  return csvResponse('bookings.csv', await bookingsCsv(q.from, q.to));
});
