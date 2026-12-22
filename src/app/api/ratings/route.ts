import { route, readJson, parseQuery, json } from '@/server/http';
import { createRating, ratingOverview } from '@/server/services/ratings';
import { ratingBody, ratingListQuery } from '@/server/validators';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'authed', cap: 'rating:read' }, async ({ req }) => ratingOverview(parseQuery(req, ratingListQuery)));
export const POST = route({ mode: 'authed', cap: 'rating:create' }, async ({ req, session, ip, requestId }) =>
  json(await createRating(session, await readJson(req, ratingBody), ip), { status: 201, requestId }));
