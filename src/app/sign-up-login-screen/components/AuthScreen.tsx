'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import LoginForm from './LoginForm';
import SignupForm from './SignupForm';

export default function AuthScreen() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  return (
    <div className="flex min-h-[100dvh] bg-background">
      <div className="hidden w-[46%] max-w-xl flex-col justify-between border-r border-border bg-card p-10 lg:flex">
        <div className="flex items-center gap-3">
          <Image src="/homepage.png" alt="" width={44} height={44} className="h-11 w-11 rounded-full object-cover" priority />
          <span className="text-xl font-extrabold tracking-tight text-foreground">G-Force</span>
        </div>
        <div>
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-foreground">Your security team, one tap away.</h1>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">Book guards, see who is on your site, and alert the control room in an emergency. The control room is staffed day and night.</p>
        </div>
        <p className="text-xs text-muted-foreground">G Force Security, Lusaka</p>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-6 p-5 sm:p-8">
        <div className="flex items-center gap-3 lg:hidden">
          <Image src="/homepage.png" alt="" width={40} height={40} className="h-10 w-10 rounded-full object-cover" />
          <span className="text-lg font-extrabold tracking-tight text-foreground">G-Force</span>
        </div>
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 sm:p-8">
          <h2 className="mb-1 text-xl font-extrabold tracking-tight text-foreground">{mode === 'login' ? 'Sign in' : 'Create your client account'}</h2>
          <p className="mb-6 text-sm text-muted-foreground">{mode === 'login' ? 'Welcome back. Enter your details to continue.' : 'For individuals and companies who want to book guards and reach the control room.'}</p>
          <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl border border-border bg-muted p-1" role="tablist" aria-label="Sign in or create account">
            {(['login', 'signup'] as const).map((m) => (
              <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
                className={`min-h-10 rounded-lg px-2 text-sm font-bold transition-[background-color,color,transform] duration-150 ease-strong active:scale-[0.97] ${mode === m ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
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
