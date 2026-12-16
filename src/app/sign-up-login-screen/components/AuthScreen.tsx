'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { Shield, AlertTriangle, Clock } from 'lucide-react';
import LoginForm from './LoginForm';
import SignupForm from './SignupForm';

export default function AuthScreen() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  return (
    <div className="min-h-screen bg-background flex">
      <div className="hidden lg:flex w-[480px] xl:w-[520px] shrink-0 flex-col justify-between bg-card border-r border-border p-10 relative overflow-hidden">
        <div aria-hidden className="absolute inset-0 opacity-25" style={{ backgroundImage: "url('/homepage.png')", backgroundSize: 'cover', backgroundPosition: 'center', filter: 'blur(2px)' }} />
        <div className="relative z-10 flex items-center gap-3">
          <Image src="/homepage.png" alt="" width={44} height={44} className="h-11 w-11 rounded-full object-cover ring-2 ring-primary/30" />
          <span className="text-xl font-extrabold tracking-tight text-foreground">G-Force</span>
        </div>
        <div className="relative z-10 space-y-6">
          <h1 className="text-3xl font-extrabold leading-tight text-foreground">Security you can reach in one press.</h1>
          <ul className="space-y-4 text-sm text-muted-foreground">
            <li className="flex gap-3"><AlertTriangle className="text-danger shrink-0" size={18} />Press an emergency button and the control room sees it straight away.</li>
            <li className="flex gap-3"><Shield className="text-primary shrink-0" size={18} />Book guards and track who is assigned to your site.</li>
            <li className="flex gap-3"><Clock className="text-primary shrink-0" size={18} />The control room runs day and night, with a supervisor on call.</li>
          </ul>
        </div>
        <p className="relative z-10 text-2xs text-muted-foreground">G Force Security, Lusaka</p>
      </div>

      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-card border border-border rounded-2xl p-6 sm:p-8 shadow-sm">
          <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl border border-border bg-muted p-1" role="tablist">
            {(['login', 'signup'] as const).map((m) => (
              <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
                className={`rounded-lg py-2 text-xs font-bold ${mode === m ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}>
                {m === 'login' ? 'Sign in' : 'Create client account'}
              </button>
            ))}
          </div>
          {mode === 'login' ? <LoginForm /> : <SignupForm />}
        </div>
      </div>
    </div>
  );
}
