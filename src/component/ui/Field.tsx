import React from 'react';

export const inputCls = 'min-h-11 w-full rounded-lg border border-border bg-input px-3.5 py-2.5 text-base sm:text-sm text-foreground placeholder:text-muted-foreground transition-[border-color,box-shadow] duration-150 ease-strong focus:outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30';
const press = 'transition-[transform,background-color,opacity,border-color] duration-150 ease-strong active:scale-[0.97] disabled:active:scale-100';
export const btnPrimary = `inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 ${press}`;
export const btnGhost = `inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-border px-3 py-1.5 text-xs font-bold text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 ${press}`;
export const btnDanger = `inline-flex min-h-9 items-center justify-center gap-2 rounded-lg bg-danger-solid px-3 py-1.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50 ${press}`;

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-bold text-foreground">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-2xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

export function ErrorNote({ text }: { text: string | null }) {
  if (!text) return null;
  return <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs font-semibold text-danger">{text}</p>;
}
