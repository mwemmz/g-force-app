'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import LoginForm from './LoginForm';
import SignupForm from './SignupForm';

// Neutral near-black palette for this screen only. Gold stays as the single accent (the main buttons).
const DARK = { '--background': '#030406', '--card': '#0a0b0e', '--input': '#0a0b0e', '--muted': '#101216', '--border': '#2a2d34', '--muted-foreground': '#9a9fa9', '--foreground': '#f2f3f5' } as React.CSSProperties;
const SERIF = 'Georgia, "Times New Roman", ui-serif, serif';

// Image and headline on the left, the form on the right. On a phone the image becomes a banner above the form.
export default function AuthScreen() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const nav = 'inline-flex h-10 items-center whitespace-nowrap rounded-full px-4 text-xs font-semibold transition-[transform,background-color,color,border-color] duration-150 ease-strong active:scale-[0.97] sm:h-11 sm:px-5 sm:text-sm';
  return (
    <div style={DARK} className="relative min-h-[100dvh] bg-background text-foreground lg:grid lg:grid-cols-[1.1fr_1fr]">
      <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-5 py-5 lg:px-10">
        <div className="flex items-center gap-3">
          <Image src="/homepage.png" alt="" width={36} height={36} className="h-9 w-9 rounded-full object-cover" priority />
          <span className="whitespace-nowrap text-lg font-semibold tracking-tight">G-Force</span>
        </div>
        <nav aria-label="Sign in or create account" className="flex items-center gap-2">
          <button onClick={() => setMode('login')} aria-pressed={mode === 'login'} className={`${nav} ${mode === 'login' ? 'bg-white text-black' : 'text-white/80 hover:text-white'}`}>Sign in</button>
          <button onClick={() => setMode('signup')} aria-pressed={mode === 'signup'} className={`${nav} border ${mode === 'signup' ? 'border-white bg-white text-black' : 'border-white/20 bg-black/40 text-white backdrop-blur-sm hover:bg-white/10'}`}>Create account</button>
        </nav>
      </header>

      <aside className="relative h-[320px] overflow-hidden lg:h-auto lg:min-h-[100dvh]">
        <Image src="/operator.jpg" alt="A G-Force operator in a helmet, seen from the side, with the G-Force patch on his sleeve" fill priority sizes="(min-width: 1024px) 55vw, 100vw" className="object-cover object-[60%_30%] lg:object-center" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#030406] via-[#030406]/55 to-[#030406]/10 lg:via-[#030406]/40 lg:to-transparent" />
        <div aria-hidden className="absolute inset-y-0 right-0 hidden w-32 bg-gradient-to-l from-[#030406] to-transparent lg:block" />
        <div className="absolute inset-x-0 bottom-0 p-5 pb-6 lg:p-12 lg:pb-14">
          <h1 style={{ fontFamily: SERIF }} className="max-w-xl bg-gradient-to-b from-white via-[#e8e9ec] to-[#9a9fa9] bg-clip-text pb-2 text-4xl font-normal leading-[1] tracking-[-0.035em] text-transparent sm:text-5xl lg:text-6xl xl:text-[72px]">Security,<br />one tap away.</h1>
          <p className="mt-4 hidden max-w-md text-base leading-relaxed text-white/70 lg:block">Book guards, see who is on your site, and alert the control room in an emergency. Staffed day and night.</p>
        </div>
      </aside>

      <main className="flex items-center justify-center px-5 pb-12 pt-6 lg:min-h-[100dvh] lg:px-10 lg:py-24">
        <div className="w-full max-w-md rounded-3xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
          <h2 className="text-xl font-semibold tracking-tight">{mode === 'login' ? 'Sign in' : 'Create your client account'}</h2>
          <p className="mb-5 mt-1 text-sm text-muted-foreground">{mode === 'login' ? 'Enter your details to continue.' : 'For individuals and companies who want to book guards and reach the control room.'}</p>
          {mode === 'login' ? <LoginForm /> : <SignupForm />}
          <p className="mt-6 text-center text-2xs text-muted-foreground">G Force Security, Lusaka</p>
        </div>
      </main>
    </div>
  );
}
