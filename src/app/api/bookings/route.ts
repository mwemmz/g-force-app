import { route, readJson, parseQuery, json } from '@/server/http';
import { createBooking, listBookings } from '@/server/services/bookings';
import { bookingCreateBody, listQuery } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed' }, async ({ req, session }) => listBookings(session, parseQuery(req, listQuery)));
export const POST = route({ mode: 'authed', cap: 'booking:create' }, async ({ req, session, ip, requestId }) =>
  json(await createBooking(session, await readJson(req, bookingCreateBody), ip), { status: 201, requestId }));
