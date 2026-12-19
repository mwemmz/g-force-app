'use client';

import React, { useState } from 'react';

/** Seven days of bars: white for guard cover, gold for alerts. Real numbers only. */
export function WeekBars({ labels, white, gold, todayIndex, summary }: { labels: string[]; white: number[]; gold: number[]; todayIndex: number; summary: string }) {
  const max = Math.max(1, ...white, ...gold);
  const h = (n: number) => (n === 0 ? '6px' : `${Math.max(16, Math.round((n / max) * 100))}%`);
  return (
    <div role="img" aria-label={summary} className="flex items-end justify-between gap-1 px-1">
      {labels.map((l, i) => (
        <div key={i} className="flex flex-1 flex-col items-center gap-2">
          <div className="flex h-24 items-end gap-1 lg:h-44 lg:gap-1.5" aria-hidden>
            <span className="w-2 rounded-[2px] bg-foreground/90 lg:w-3" style={{ height: h(white[i]), opacity: white[i] ? 1 : 0.22 }} />
            <span className="w-2 rounded-[2px] bg-primary lg:w-3" style={{ height: h(gold[i]), opacity: gold[i] ? 1 : 0.22 }} />
          </div>
          <span aria-hidden className={`text-2xs ${i === todayIndex ? 'font-bold text-foreground' : 'text-muted-foreground'}`}>{l}</span>
        </div>
      ))}
    </div>
  );
}

export type Pt = { t: number; v: number };

/** Line chart with grid, y labels, a dotted marker and a tooltip, like the reference. Touch or move to inspect a point. */
export function LineChart({ pts, fmtV, fmtT, summary, empty }: { pts: Pt[]; fmtV: (n: number) => string; fmtT: (t: number) => string; summary: string; empty: string }) {
  const [hi, setHi] = useState<number | null>(null);
  const W = 320, H = 190, L = 40, R = 12, T = 16, B = 28;
  if (pts.length === 0) return <div className="grid h-[190px] place-items-center px-6 text-center text-sm text-muted-foreground">{empty}</div>;
  const vs = pts.map((p) => p.v);
  let lo = Math.min(...vs), up = Math.max(...vs);
  if (lo === up) { lo = Math.max(0, lo - 10); up += 10; }
  const pad = (up - lo) * 0.15; lo = Math.max(0, lo - pad); up += pad;
  const ticks = [0, 1, 2, 3].map((i) => lo + ((up - lo) * (3 - i)) / 3);
  const t0 = pts[0].t, t1 = pts[pts.length - 1].t;
  const x = (t: number) => (pts.length === 1 ? L + (W - L - R) / 2 : L + ((t - t0) / (t1 - t0 || 1)) * (W - L - R));
  const y = (v: number) => T + (1 - (v - lo) / (up - lo)) * (H - T - B);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const a = hi ?? pts.length - 1;
  const ax = x(pts[a].t), ay = y(pts[a].v);
  const delta = a > 0 ? pts[a].v - pts[a - 1].v : null;
  const bx = Math.min(Math.max(ax - 34, L), W - R - 68), by = Math.max(T - 6, ay - 46);
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    pts.forEach((p, i) => { if (Math.abs(x(p.t) - px) < Math.abs(x(pts[best].t) - px)) best = i; });
    setHi(best);
  };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} className="w-full touch-pan-y select-none" onPointerMove={move} onPointerLeave={() => setHi(null)}>
      {ticks.map((tv, i) => (
        <g key={i}>
          <line x1={L} x2={W - R} y1={y(tv)} y2={y(tv)} style={{ stroke: 'var(--border)' }} strokeWidth="1" />
          <text x={L - 8} y={y(tv) + 3.5} textAnchor="end" fontSize="10" style={{ fill: 'var(--muted-foreground)' }}>{fmtV(tv)}</text>
        </g>
      ))}
      <path d={path} fill="none" style={{ stroke: 'var(--foreground)' }} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
      <line x1={ax} x2={ax} y1={ay} y2={H - B} style={{ stroke: 'var(--primary)' }} strokeWidth="1.5" strokeDasharray="3 3" />
      <circle cx={ax} cy={ay} r="4" style={{ fill: 'var(--primary)', stroke: 'var(--background)' }} strokeWidth="2" />
      <g>
        <rect x={bx} y={by} width="68" height="34" rx="10" fill="#3a4c78" />
        <text x={bx + 34} y={by + 15} textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">{fmtV(pts[a].v)}</text>
        {delta !== null && <text x={bx + 34} y={by + 28} textAnchor="middle" fontSize="9" fill="#d3dcec">{delta >= 0 ? '+' : ''}{fmtV(delta)}</text>}
      </g>
      <text x={L} y={H - 8} textAnchor="start" fontSize="10" style={{ fill: 'var(--muted-foreground)' }}>{fmtT(pts[0].t)}</text>
      {pts.length > 2 && <text x={(L + W - R) / 2} y={H - 8} textAnchor="middle" fontSize="10" style={{ fill: 'var(--muted-foreground)' }}>{fmtT((t0 + t1) / 2)}</text>}
      {pts.length > 1 && <text x={W - R} y={H - 8} textAnchor="end" fontSize="10" style={{ fill: 'var(--muted-foreground)' }}>{fmtT(t1)}</text>}
    </svg>
  );
}
