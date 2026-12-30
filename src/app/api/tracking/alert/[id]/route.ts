import { route } from '@/server/http';
import { alertTracking } from '@/server/services/tracking';
import { uuid } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const GET = route<{ id: string }>({ mode: 'authed', cap: 'alert:read_all' }, async ({ params, req }) => {
  const from = req.nextUrl.searchParams.get('from');
  return alertTracking(uuid.parse(params.id), from ? uuid.parse(from) : undefined);
});
