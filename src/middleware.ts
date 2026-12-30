import { NextRequest, NextResponse } from 'next/server';

const isProd = process.env.NODE_ENV === 'production';
const SESSION_COOKIE = isProd ? '__Host-gf_session' : 'gf_session';

// Pages that need a signed-in user. This only checks that a session cookie exists, to send people to the sign-in page.
// The real check (valid, not expired, right role) happens on the server for every page and every API call.
const PROTECTED = ['/admin-dashboard', '/client-dashboard', '/guard-dashboard', '/history-audit', '/mfa'];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (PROTECTED.some((p) => pathname === p || pathname.startsWith(p + '/')) && !req.cookies.get(SESSION_COOKIE)) {
    const url = req.nextUrl.clone();
    url.pathname = '/';
    url.search = '';
    return NextResponse.redirect(url);
  }

  // A fresh nonce per request: only scripts we render carry it, so injected scripts do not run.
  const nonce = btoa(crypto.randomUUID());
  // Google Maps needs its own hosts (and eval, per Google's CSP guide). None of this is allowed until a map key is set.
  const google = !!process.env.GOOGLE_MAPS_BROWSER_KEY;
  const gHosts = google ? ' https://*.googleapis.com https://*.gstatic.com https://*.google.com https://*.googleusercontent.com' : '';
  const csp = [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${isProd && !google ? '' : " 'unsafe-eval'"}`,
    `worker-src 'self' blob:`,
    `style-src 'self' 'unsafe-inline'${google ? ' https://fonts.googleapis.com' : ''}`,
    `img-src 'self' data: blob: https://tile.openstreetmap.org${gHosts}`,
    `font-src 'self' data:${google ? ' https://fonts.gstatic.com' : ''}`,
    // huggingface.co and hf.co host the speech model that devices download once to write voice notes out as text.
    `connect-src 'self' https://huggingface.co https://*.huggingface.co https://*.hf.co${gHosts}${google ? ' data: blob:' : ''}${isProd ? '' : ' ws: wss:'}`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
    ...(isProd ? ['upgrade-insecure-requests'] : []),
  ].join('; ');

  const headers = new Headers(req.headers);
  headers.set('x-nonce', nonce);
  headers.set('Content-Security-Policy', csp);
  const res = NextResponse.next({ request: { headers } });

  res.headers.set('Content-Security-Policy', csp);
  res.headers.set('X-Content-Type-Options', 'nosniff');
  // Google checks a map key against the site's address, so with a key set the address (never the page path) is sent to it.
  res.headers.set('Referrer-Policy', google ? 'strict-origin-when-cross-origin' : 'no-referrer');
  res.headers.set('X-Frame-Options', 'DENY');
  res.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  res.headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  res.headers.set('Permissions-Policy', 'geolocation=(self), camera=(), microphone=(self), payment=(), usb=(), interest-cohort=()');
  if (isProd) res.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
  // Signed-in pages and API responses must never be stored by a browser or shared cache.
  if (pathname.startsWith('/api/') || PROTECTED.some((p) => pathname.startsWith(p))) res.headers.set('Cache-Control', 'no-store');
  return res;
}

export const config = {
  matcher: [{ source: '/((?!_next/static|_next/image|favicon.ico).*)', missing: [{ type: 'header', key: 'next-router-prefetch' }] }],
};
