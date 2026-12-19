import Link from 'next/link';
import { Siren } from '@/components/icons';
import ClientShell from '../components/ClientShell';
import ClientTopBar from '@/components/ClientTopBar';
import ClientAlerts from '../components/ClientAlerts';
import { pageUser, requirePage } from '@/server/page-session';

export default async function Page() {
  const u = pageUser(await requirePage({ client: true }));
  const footer = (
    <>
      <Link href="/client-dashboard#emergency-sos" className="flex h-14 flex-1 items-center justify-center gap-2 rounded-full bg-danger-solid text-base font-extrabold text-white transition-transform duration-150 ease-strong active:scale-[0.97]"><Siren size={18} aria-hidden />Emergency</Link>
      <Link href="/client-dashboard/bookings#request" className="flex h-14 flex-1 items-center justify-center rounded-full bg-foreground text-base font-extrabold text-card transition-transform duration-150 ease-strong active:scale-[0.97]">Book guard</Link>
    </>
  );
  return <ClientShell user={u} footer={footer}><ClientTopBar /><ClientAlerts /></ClientShell>;
}
