import Image from 'next/image';
import { pageUser, requirePage } from '@/server/page-session';
import GuardShift from './components/GuardShift';
import CallDock from '@/component/CallDock';
import { IMG } from '@/lib/imagery';

export default async function GuardDashboardPage() {
  const u = pageUser(await requirePage({ guard: true, cap: 'recording:create' }));
  return (
    <div className="client-dashboard min-h-[100dvh] bg-background">
      <header className="relative isolate flex min-h-[130px] items-end overflow-hidden bg-[#1c1917] p-4">
        <Image src={IMG.guard.src} alt="" fill sizes="100vw" priority className="-z-20 object-cover" style={{ objectPosition: IMG.guard.position }} />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-[#1c1917] via-[#1c1917]/50 to-[#1c1917]/20" />
        <div className="mx-auto w-full max-w-md">
          <h1 className="font-display text-4xl font-extrabold leading-tight text-white">Hello, {u.fullName.split(' ')[0]}</h1>
        </div>
      </header>
      <CallDock side="client" />
      <main className="mx-auto w-full max-w-md px-5 pb-16 pt-6">
        <GuardShift />
      </main>
    </div>
  );
}
