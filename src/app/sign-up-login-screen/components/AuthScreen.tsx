'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { Shield, AlertTriangle, Clock } from 'lucide-react';
import LoginForm from './LoginForm';
import SignupForm from './SignupForm';

const POINTS = [
  { icon: AlertTriangle, tone: 'bg-danger/15 text-danger', text: 'Press an emergency button and the control room sees it straight away.' },
  { icon: Shield, tone: 'bg-primary/15 text-primary', text: 'Book guards and track who is assigned to your site.' },
  { icon: Clock, tone: 'bg-primary/15 text-primary', text: 'The control room runs day and night, with a supervisor on call.' },
];

export default function AuthScreen() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  return (
    <div className="flex min-h-[100dvh] bg-background">
      {/* Brand panel: desktop only. On small screens the brand sits above the form instead. */}
      <div className="relative hidden w-[480px] shrink-0 flex-col justify-between overflow-hidden border-r border-border bg-[radial-gradient(900px_500px_at_90%_0%,rgba(29,44,74,0.7),transparent_60%)] bg-card p-10 lg:flex xl:w-[540px]">
        <div className="flex items-center gap-3">
          <Image src="/homepage.png" alt="" width={44} height={44} className="h-11 w-11 rounded-full object-cover" priority />
          <span className="text-xl font-extrabold tracking-tight text-foreground">G-Force</span>
        </div>
        <div className="space-y-8">
          <h1 className="text-4xl font-extrabold leading-[1.1] tracking-tight text-foreground">Security you can reach in one press.</h1>
          <ul className="space-y-5">
            {POINTS.map(({ icon: Icon, tone, text }) => (
              <li key={text} className="flex items-start gap-4">
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${tone}`}><Icon size={20} aria-hidden /></span>
                <span className="pt-1.5 text-sm text-muted-foreground">{text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-muted-foreground">G Force Security, Lusaka</p>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-6 p-5 sm:p-8">
        <div className="flex items-center gap-3 lg:hidden">
          <Image src="/homepage.png" alt="" width={40} height={40} className="h-10 w-10 rounded-full object-cover" />
          <span className="text-lg font-extrabold tracking-tight text-foreground">G-Force</span>
        </div>
        <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-[0_10px_30px_rgba(0,0,0,0.35)] sm:p-8">
          <h2 className="mb-1 text-xl font-extrabold tracking-tight text-foreground">{mode === 'login' ? 'Sign in' : 'Create your client account'}</h2>
          <p className="mb-6 text-sm text-muted-foreground">{mode === 'login' ? 'Welcome back. Enter your details to continue.' : 'For individuals and companies who want to book guards and reach the control room.'}</p>
          <div className="mb-6 grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted p-1" role="tablist" aria-label="Sign in or create account">
            {(['login', 'signup'] as const).map((m) => (
              <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
                className={`min-h-10 rounded-md px-2 text-xs font-bold transition-[background-color,color,transform] duration-150 ease-strong active:scale-[0.97] ${mode === m ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                {m === 'login' ? 'Sign in' : 'New client'}
              </button>
            ))}
          </div>
          {mode === 'login' ? <LoginForm /> : <SignupForm />}
        </div>
      </div>
    </div>
  );
}
