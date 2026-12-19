'use client';
import React from 'react';
import { Moon, Sun } from '@/components/icons';
import { useTheme } from '@/lib/theme';

// One button that switches the client app between dark and light.
export default function ThemeToggle({ className = '', withLabel = false }: { className?: string; withLabel?: boolean }) {
  const [t, flip] = useTheme();
  const to = t === 'light' ? 'dark' : 'light';
  return (
    <button type="button" onClick={flip} aria-label={`Switch to ${to} mode`} title={`Switch to ${to} mode`} className={className}>
      {t === 'light' ? <Moon size={19} aria-hidden /> : <Sun size={19} aria-hidden />}
      {withLabel && <span>{to === 'light' ? 'Light mode' : 'Dark mode'}</span>}
    </button>
  );
}
