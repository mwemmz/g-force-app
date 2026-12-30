import { route } from '@/server/http';
import { env } from '@/server/env';

export const dynamic = 'force-dynamic';
// The browser key is not a secret: Google expects it in the page, and it is locked to this site's address in Google's console.
export const GET = route({ mode: 'authed' }, async () => ({ key: env.mapsBrowserKey }));
