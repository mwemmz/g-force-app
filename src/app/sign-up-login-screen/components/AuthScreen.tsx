'use client';

import React, { useRef, useState } from 'react';
import Image from 'next/image';
import { ArrowRight } from 'lucide-react';
import LoginForm from './LoginForm';
import SignupForm from './SignupForm';

// Welcome screen: a phone-width column on every screen size, lime on near-black.
export default function AuthScreen() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const card = useRef<HTMLDivElement>(null);
  const start = () => { setMode('signup'); requestAnimationFrame(() => card.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })); };
  return (
    <div className="theme-lime min-h-[100dvh] bg-[#050606]">
      <div className="relative mx-auto flex min-h-[100dvh] max-w-[430px] flex-col overflow-hidden bg-background md:border-x md:border-border">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(420px_300px_at_85%_10%,rgba(205,242,31,0.16),transparent_70%)]" aria-hidden />
        <svg className="pointer-events-none absolute -right-10 top-10 h-[330px] w-[330px] text-white/[0.05]" viewBox="0 0 100 100" fill="currentColor" aria-hidden><path d="M50 4 12 18v28c0 24 16 41 38 50 22-9 38-26 38-50V18L50 4Z" /></svg>

        <header className="relative flex items-center gap-3 px-6 pt-8">
          <Image src="/homepage.png" alt="" width={40} height={40} className="h-10 w-10 rounded-full object-cover" priority />
          <span className="text-lg font-bold tracking-tight text-foreground">G-Force</span>
        </header>

        <section className="relative px-6 pb-8 pt-14">
          <h1 className="text-[40px] font-black uppercase leading-[1.02] tracking-tight text-foreground">
            Security<br /><span className="text-primary">you can reach</span><br />in one press
          </h1>
          <p className="mt-4 text-sm text-muted-foreground">Guards you can call.<br />Help you can reach.</p>
          <button onClick={start} className="mt-7 inline-flex min-h-12 items-center gap-6 rounded-full bg-primary py-3 pl-7 pr-5 text-sm font-bold text-primary-foreground transition-transform duration-150 ease-strong active:scale-[0.97]">
            Get Started <ArrowRight size={18} aria-hidden />
          </button>
        </section>

        <div ref={card} className="relative mx-4 mb-6 rounded-3xl border border-border bg-card p-5">
          <h2 className="mb-1 text-lg font-semibold text-foreground">{mode === 'login' ? 'Sign in' : 'Create your client account'}</h2>
          <p className="mb-5 text-sm text-muted-foreground">{mode === 'login' ? 'Welcome back. Enter your details to continue.' : 'For individuals and companies who want to book guards and reach the control room.'}</p>
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-full bg-background p-1" role="tablist" aria-label="Sign in or create account">
            {(['login', 'signup'] as const).map((m) => (
              <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
                className={`min-h-10 rounded-full px-2 text-sm font-semibold transition-[background-color,color,transform] duration-150 ease-strong active:scale-[0.97] ${mode === m ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}>
                {m === 'login' ? 'Sign in' : 'New client'}
              </button>
            ))}
          </div>
          {mode === 'login' ? <LoginForm /> : <SignupForm />}
        </div>
        <p className="relative mt-auto pb-6 text-center text-xs text-muted-foreground">G Force Security, Lusaka</p>
      </div>
    </div>
  );
}
