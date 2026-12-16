import { route, readJson } from '@/server/http';
import { transitionBooking } from '@/server/services/bookings';
import { bookingTransitionBody, uuid } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const POST = route<{ id: string }>({ mode: 'authed' }, async ({ req, params, session, ip }) =>
  transitionBooking(session, uuid.parse(params.id), await readJson(req, bookingTransitionBody), ip));
