import React from 'react';
import Image from 'next/image';

/** A real photograph behind the content, darkened so text stays readable. Swap the file in /public/images to change it. */
export default function PhotoPanel({ src, position = 'center', className = '', children, label }: { src: string; position?: string; className?: string; children: React.ReactNode; label?: string }) {
  return (
    <section aria-label={label} className={`gf-keepdark relative isolate overflow-hidden rounded-xl border border-white/10 bg-[#070d1b] ${className}`}>
      <Image src={src} alt="" fill sizes="(min-width: 1024px) 66vw, 100vw" className="-z-20 object-cover" style={{ objectPosition: position }} />
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-[#070d1b]/30 via-[#070d1b]/50 to-[#070d1b]/90" />
      {children}
    </section>
  );
}
