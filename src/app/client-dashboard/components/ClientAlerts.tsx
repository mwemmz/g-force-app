'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import { usePoll } from '@/lib/usePoll';
import { avg, firstResponse, fmtSec, shortDate, typeLabel, type Alert } from '@/lib/clientData';
import { fmtDateTime } from '@/lib/api';
import { LineChart } from '@/components/charts';
import Pill, { statusLabel } from '@/components/ui/Pill';

const RANGES = [['24H', 864e5], ['7D', 7 * 864e5], ['1M', 30 * 864e5], ['3M', 90 * 864e5], ['1Y', 365 * 864e5], ['ALL', Infinity]] as const;
const TABS = ['Overview', 'Statistics', 'History'] as const;

function Rows({ rows }: { rows: [string, React.ReactNode][] }) {
  return <dl className="divide-y divide-white/10">{rows.map(([k, v]) => <div key={k} className="flex items-center justify-between gap-4 py-3.5 text-sm"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-semibold text-white">{v}</dd></div>)}</dl>;
}

// Same layout as the chart screen in the reference: title and value, line chart, range pills, tabs, rows.
export default function ClientAlerts() {
  const { data, loading } = usePoll<Alert[]>('/alerts?limit=100&offset=0', 10000);
  const [range, setRange] = useState<(typeof RANGES)[number][0]>('1M');
  const [tab, setTab] = useState<(typeof TABS)[number]>('Overview');
  const win = RANGES.find((r) => r[0] === range)![1];
  const inRange = useMemo(() => (data ?? []).filter((a) => Date.now() - new Date(a.triggeredAt).getTime() <= win), [data, win]);
  const answered = inRange.map((a) => ({ a, s: firstResponse(a) })).filter((x): x is { a: Alert; s: number } => x.s !== null).sort((x, y) => +new Date(x.a.triggeredAt) - +new Date(y.a.triggeredAt));
  const pts = answered.map((x) => ({ t: +new Date(x.a.triggeredAt), v: x.s }));
  const mean = avg(answered.map((x) => x.s));
  const last = inRange[0];
  const fmtT = (t: number) => (range === '24H' ? new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : shortDate(new Date(t).toISOString()));

  return (
    <div className="lg:grid lg:grid-cols-5 lg:items-start lg:gap-10">
      <div className="lg:col-span-3">
      <div className="flex items-center gap-3">
        <Image src="/homepage.png" alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-full object-cover" />
        <div className="min-w-0 flex-1"><h1 className="truncate text-xl font-extrabold text-white">Emergency alerts</h1><p className="text-2xs text-muted-foreground">How fast the control room answers you</p></div>
        <div className="text-right"><p className="font-display text-3xl font-extrabold leading-tight text-white">{loading ? '...' : fmtSec(mean)}</p><p className="flex items-center justify-end gap-1.5 text-2xs text-muted-foreground"><i className="h-1.5 w-1.5 rounded-full bg-[#f4b400]" />average response</p></div>
      </div>

      <div className="mt-5">
        <LineChart pts={pts} fmtV={(n) => fmtSec(Math.round(n))} fmtT={fmtT} summary={`First response time for ${answered.length} answered alert${answered.length === 1 ? '' : 's'} in this period.`} empty="No answered alerts in this period." />
      </div>

      <div role="group" aria-label="Time range" className="mt-3 flex gap-1 rounded-full bg-white/10 p-1.5">
        {RANGES.map(([id]) => <button key={id} aria-pressed={range === id} onClick={() => setRange(id)} className={`min-h-9 flex-1 rounded-full text-2xs font-bold transition-[background-color,color,transform] duration-150 ease-strong active:scale-[0.96] ${range === id ? 'bg-[#f4b400] text-[#05080f]' : 'text-white/80'}`}>{id}</button>)}
      </div>

      </div>

      <div className="lg:col-span-2">
      <div role="tablist" aria-label="Details" className="mt-5 flex gap-2 overflow-x-auto pb-1 lg:mt-0">
        {TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`min-h-10 shrink-0 rounded-full px-5 text-sm font-bold transition-[background-color,transform] duration-150 ease-strong active:scale-[0.96] ${tab === t ? 'bg-[#f4b400] text-[#05080f]' : 'bg-white text-[#0a1322]'}`}>{t}</button>)}
      </div>

      <div role="tabpanel" className="mt-2">
        {tab === 'Overview' && (last ? <Rows rows={[['Last alert', `${typeLabel(last.type)} · ${shortDate(last.triggeredAt)}`], ['Status', statusLabel(last.status)], ['First response', fmtSec(firstResponse(last))], ['Guard sent', last.guard?.name ?? '-']]} /> : <p className="py-6 text-sm text-muted-foreground">No alerts in this period. If you ever need help, press Emergency on the home screen.</p>)}
        {tab === 'Statistics' && <Rows rows={[['Alerts', String(inRange.length)], ['Answered', String(answered.length)], ['Average first response', fmtSec(mean)], ['Fastest', fmtSec(answered.length ? Math.min(...answered.map((x) => x.s)) : null)], ['Slowest', fmtSec(answered.length ? Math.max(...answered.map((x) => x.s)) : null)], ['False alarms', String(inRange.filter((a) => a.status === 'false_alarm').length)]]} />}
        {tab === 'History' && (inRange.length === 0 ? <p className="py-6 text-sm text-muted-foreground">Nothing to show for this period.</p> : <ul className="divide-y divide-white/10">{inRange.map((a) => <li key={a.id} className="flex items-center justify-between gap-3 py-3.5"><div className="min-w-0"><p className="text-sm font-semibold text-white">{typeLabel(a.type)}</p><p className="text-2xs text-muted-foreground">{fmtDateTime(a.triggeredAt)} · response {fmtSec(firstResponse(a))}</p></div><Pill status={a.status} /></li>)}</ul>)}
      </div>
      </div>
    </div>
  );
}
