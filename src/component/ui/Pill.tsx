import React from 'react';

const TONES: Record<string, string> = {
  good: 'bg-positive/15 text-positive border-positive/25',
  warn: 'bg-warning/15 text-warning border-warning/25',
  bad: 'bg-danger/15 text-danger border-danger/30',
  info: 'bg-info/15 text-info border-info/25',
  mute: 'bg-muted text-muted-foreground border-border',
};
const STATUS_TONE: Record<string, string> = {
  requested: 'warn', confirmed: 'info', assigned: 'info', in_progress: 'good', done: 'mute', cancelled: 'mute',
  triggered: 'bad', acknowledged: 'warn', dispatched: 'info', resolved: 'good', false_alarm: 'mute',
  active: 'good', disabled: 'mute', inactive: 'mute',
};
export const statusLabel = (s: string) => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

export default function Pill({ status, tone, children }: { status?: string; tone?: keyof typeof TONES; children?: React.ReactNode }) {
  const t = TONES[tone ?? STATUS_TONE[status ?? ''] ?? 'mute'];
  return <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-2xs font-bold ${t}`}>{children ?? statusLabel(status ?? '')}</span>;
}
