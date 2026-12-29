// Browser-side helper for calling the G-Force API. The server decides everything; this only sends requests and shows results.
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public issues?: { path: (string | number)[]; message: string }[], public requestId?: string) {
    super(message);
  }
}

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown; timeoutMs?: number; keepPage?: boolean } = {}): Promise<T> {
  const res = await fetch('/api' + path, {
    method: opts.method ?? (opts.body === undefined ? 'GET' : 'POST'),
    headers: opts.body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    credentials: 'same-origin',
    cache: 'no-store',
    signal: opts.timeoutMs ? AbortSignal.timeout(opts.timeoutMs) : undefined,
  });
  const j = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && !opts.keepPage && !path.startsWith('/auth/login') && typeof window !== 'undefined') window.location.href = '/';
    const e = j?.error;
    throw new ApiError(res.status, e?.code ?? 'error', e?.message ?? 'Something went wrong. Please try again.', e?.issues, e?.requestId);
  }
  return (j?.data ?? j) as T;
}

/** Friendly text for a failed call, including which field a validation error is about. */
export function errorText(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.issues?.length) return e.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ');
    return e.message;
  }
  return 'Could not reach the server. Check your connection and try again.';
}

export const fmtDateTime = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lusaka' }) : '-';
export const fmtDate = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Africa/Lusaka' }) : '-');
export const fmtDuration = (s?: number | null) => (s == null ? '-' : s < 90 ? `${s}s` : s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`);
export const kwacha = (n: number) => 'K' + n.toLocaleString('en-US');
