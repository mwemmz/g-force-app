// Small helpers for the client screens. They only read what the API already returns.
export type Alert = { id: string; type: string; status: string; triggeredAt: string; acknowledgedAt: string | null; resolvedAt?: string | null; lat?: number | null; lng?: number | null; guard: { name: string } | null };

const pad = (n: number) => String(n).padStart(2, '0');
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Seconds from the alert being pressed to the control room picking it up, or null if nobody has yet. */
export const firstResponse = (a: Alert): number | null => (a.acknowledgedAt ? Math.max(0, Math.round((new Date(a.acknowledgedAt).getTime() - new Date(a.triggeredAt).getTime()) / 1000)) : null);

export const fmtSec = (n: number | null | undefined) => (n == null ? '-' : n < 90 ? `${n}s` : `${Math.round(n / 60)} min`);
export const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
export const shortDate = (s: string) => new Date(s.length === 10 ? `${s}T00:00:00` : s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export const typeLabel = (t: string) => t.replace(/^\w/, (c) => c.toUpperCase());
export const initials = (name: string) => name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase();
