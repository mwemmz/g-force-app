'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import LoginForm from './LoginForm';
import SignupForm from './SignupForm';

// Neutral near-black palette for this screen only. Gold stays as the single accent (the main buttons).
const DARK = { '--background': '#030406', '--card': '#0a0b0e', '--input': '#0a0b0e', '--muted': '#101216', '--border': '#2a2d34', '--muted-foreground': '#9a9fa9', '--foreground': '#f2f3f5' } as React.CSSProperties;
const SERIF = 'Georgia, "Times New Roman", ui-serif, serif';

// A faceted shield in greys, tilted like a sculpture. Drawn as plain SVG so there is nothing to download.
function Shield({ className = '' }: { className?: string }) {
  const T = [260, 30], R1 = [450, 100], R2 = [430, 290], B = [260, 470], L2 = [90, 290], L1 = [70, 100], C = [260, 235];
  const tri = (a: number[], b: number[], c: number[]) => `${a.join(',')} ${b.join(',')} ${c.join(',')}`;
  const inset = (p: number[], k: number) => [C[0] + (p[0] - C[0]) * k, C[1] + (p[1] - C[1]) * k];
  const faces: [number[], number[], number[], string][] = [[T, R1, C, 'a'], [R1, R2, C, 'b'], [R2, B, C, 'c'], [B, L2, C, 'd'], [L2, L1, C, 'e'], [L1, T, C, 'f']];
  const k = 0.7;
  return (
    <svg viewBox="0 0 520 500" aria-hidden className={className}>
      <defs>
        {[['a', '#2b2e35', '#14161a'], ['b', '#1d2026', '#0d0e11'], ['c', '#121417', '#060708'], ['d', '#181a1f', '#0a0b0d'], ['e', '#24272d', '#101215'], ['f', '#33363e', '#181a1f']].map(([id, a, b]) => (
          <linearGradient key={id} id={`f${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>
        ))}
        <radialGradient id="glow" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#ffffff" stopOpacity="0.1" /><stop offset="1" stopColor="#ffffff" stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse cx="260" cy="250" rx="250" ry="240" fill="url(#glow)" />
      <g transform="rotate(-6 260 250)">
        {faces.map(([a, b, c, id]) => <polygon key={id} points={tri(a, b, c)} fill={`url(#f${id})`} stroke="rgba(255,255,255,0.07)" strokeWidth="1" strokeLinejoin="round" />)}
        {faces.map(([a, b, c, id]) => <polygon key={`i${id}`} points={tri(inset(a, k), inset(b, k), inset(c, k * 0.4))} fill={`url(#f${id})`} opacity="0.85" stroke="rgba(255,255,255,0.1)" strokeWidth="1" strokeLinejoin="round" />)}
        <polyline points={`${L1.join(',')} ${T.join(',')} ${R1.join(',')}`} fill="none" stroke="rgba(244,180,0,0.55)" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export default function AuthScreen() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const nav = 'inline-flex h-10 items-center whitespace-nowrap rounded-full px-4 text-xs sm:h-11 sm:px-5 sm:text-sm font-semibold transition-[transform,background-color,color,border-color] duration-150 ease-strong active:scale-[0.97]';
  return (
    <div style={DARK} className="relative min-h-[100dvh] overflow-hidden bg-background text-foreground">
      {/* Soft light streak near the bottom and a faint glow, for depth */}
      <div aria-hidden className="pointer-events-none absolute -bottom-40 -left-20 h-72 w-[140%] -rotate-6 bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.07),transparent_65%)]" />
      <Shield className="pointer-events-none absolute -right-24 top-16 w-[380px] opacity-25 sm:-right-10 sm:w-[460px] sm:opacity-50 lg:right-[4%] lg:top-1/2 lg:w-[min(40vw,560px)] lg:-translate-y-1/2 lg:opacity-100" />

      <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-5 py-5 lg:px-10">
        <div className="flex items-center gap-3">
          <Image src="/homepage.png" alt="" width={36} height={36} className="h-9 w-9 rounded-full object-cover" priority />
          <span className="whitespace-nowrap text-lg font-semibold tracking-tight">G-Force</span>
        </div>
        <nav aria-label="Sign in or create account" className="flex items-center gap-2">
          <button onClick={() => setMode('login')} aria-pressed={mode === 'login'} className={`${nav} ${mode === 'login' ? 'bg-white text-black' : 'text-muted-foreground hover:text-white'}`}>Sign in</button>
          <button onClick={() => setMode('signup')} aria-pressed={mode === 'signup'} className={`${nav} border ${mode === 'signup' ? 'border-white bg-white text-black' : 'border-white/15 bg-white/[0.05] text-white hover:bg-white/10'}`}>Create account</button>
        </nav>
      </header>

      <main className="relative z-10 mx-auto max-w-7xl px-5 pb-16 pt-6 lg:px-10 lg:pt-10">
        <div className="max-w-2xl">
          <h1 style={{ fontFamily: SERIF }} className="bg-gradient-to-b from-white via-[#e8e9ec] to-[#80858f] bg-clip-text pb-2 text-5xl font-normal leading-[0.98] tracking-[-0.035em] text-transparent sm:text-6xl lg:text-7xl xl:text-[84px]">Security,<br />one tap away.</h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-muted-foreground sm:text-lg">Book guards, see who is on your site, and alert the control room in an emergency. Staffed day and night.</p>

          <div className="mt-8 w-full max-w-md rounded-3xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-sm sm:p-7">
            <h2 className="text-lg font-semibold tracking-tight">{mode === 'login' ? 'Sign in' : 'Create your client account'}</h2>
            <p className="mb-5 mt-1 text-sm text-muted-foreground">{mode === 'login' ? 'Enter your details to continue.' : 'For individuals and companies who want to book guards and reach the control room.'}</p>
            {mode === 'login' ? <LoginForm /> : <SignupForm />}
          </div>
          <p className="mt-6 text-xs text-muted-foreground">G Force Security, Lusaka</p>
        </div>
      </main>
    </div>
  );
}
