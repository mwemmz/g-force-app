'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { IMG } from '@/lib/imagery';
import LoginForm from './LoginForm';
import SignupForm from './SignupForm';

// G-Force theme: deep navy with gold as the accent. Red is kept for emergencies elsewhere in the app.
const DARK = { '--background': '#05080f', '--card': '#0a1322', '--input': '#0d1830', '--muted': '#0d1830', '--border': '#1d2c4a', '--muted-foreground': '#9fb0c8', '--foreground': '#eef2f8' } as React.CSSProperties;

// Form on the left, image and headline on the right. On a phone the image becomes a banner above the form.
export default function AuthScreen() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const nav = 'inline-flex h-10 items-center whitespace-nowrap rounded-full px-4 text-xs font-semibold transition-[transform,background-color,color,border-color] duration-150 ease-strong active:scale-[0.97] sm:h-11 sm:px-5 sm:text-sm';
  return (
    <div style={DARK} className="relative isolate min-h-[100dvh] bg-background text-foreground">
      <Image src={IMG.signIn.src} alt="" fill priority sizes="100vw" className="-z-20 object-cover" style={{ objectPosition: IMG.signIn.position }} />
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-[#05080f]/80 via-[#05080f]/70 to-[#05080f]/90" />
      <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-5 py-5 lg:px-10">
        <div className="flex items-center gap-3">
          <Image src="/homepage.png" alt="" width={36} height={36} className="h-9 w-9 rounded-full object-cover" priority />
          <span className="whitespace-nowrap text-lg font-semibold tracking-tight">G-Force</span>
        </div>
        <nav aria-label="Sign in or create account" className="flex items-center gap-2">
          <button onClick={() => setMode('login')} aria-pressed={mode === 'login'} className={`${nav} ${mode === 'login' ? 'bg-[#f4b400] text-[#05080f]' : 'text-white/80 hover:text-white'}`}>Sign in</button>
          <button onClick={() => setMode('signup')} aria-pressed={mode === 'signup'} className={`${nav} border ${mode === 'signup' ? 'border-[#f4b400] bg-[#f4b400] text-[#05080f]' : 'border-[#1d2c4a] bg-[#0a1322]/70 text-white backdrop-blur-sm hover:bg-[#13203c]'}`}>Create account</button>
        </nav>
      </header>

      <main className="relative flex items-center justify-center min-h-[100dvh] px-5 pb-12 pt-24 lg:px-10">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,rgba(19,32,60,0.7),transparent_65%)]" />
        <div className="relative w-full max-w-md rounded-xl border border-border bg-card/85 p-6 backdrop-blur-md sm:p-8">
          <h1 className="text-xl font-semibold tracking-tight">{mode === 'login' ? 'Sign in' : 'Create your client account'}</h1>
          <p className="mb-5 mt-1 text-sm text-muted-foreground">{mode === 'login' ? 'Enter your details to continue.' : 'For individuals and companies who want to book guards and reach the control room.'}</p>
          {mode === 'login' ? <LoginForm /> : <SignupForm />}
          <p className="mt-6 text-center text-2xs text-muted-foreground">G Force Security, Lusaka</p>
        </div>
      </main>
    </div>
  );
}
