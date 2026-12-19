import Image from 'next/image';
import { pageUser, requirePage } from '@/server/page-session';
import GuardShift from './components/GuardShift';
import { IMG } from '@/lib/imagery';

export default async function GuardDashboardPage() {
  const u = pageUser(await requirePage({ guard: true, cap: 'recording:create' }));
  return (
    <div className="client-dashboard min-h-[100dvh] bg-background">
      <header className="relative isolate flex min-h-[148px] items-end overflow-hidden bg-[#070d1b] p-4">
        <Image src={IMG.guard.src} alt="" fill sizes="100vw" priority className="-z-20 object-cover" style={{ objectPosition: IMG.guard.position }} />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-[#070d1b] via-[#070d1b]/50 to-[#070d1b]/20" />
        <div className="mx-auto w-full max-w-md">
          <p className="text-xs font-bold text-white/70">G-Force guard</p>
          <h1 className="font-display text-3xl font-extrabold leading-tight text-white">{u.fullName}</h1>
        </div>
      </header>
      <main className="mx-auto w-full max-w-md px-4 pb-16 pt-5">
        <GuardShift />
      </main>
    </div>
  );
}
