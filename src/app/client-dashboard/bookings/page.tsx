import ClientShell from '../components/ClientShell';
import ClientBookingPanel from '../components/ClientBookingPanel';
import { pageUser, requirePage } from '@/server/page-session';

export default async function Page() {
  const u = pageUser(await requirePage({ client: true }));
  return <ClientShell user={u} title="Bookings"><ClientBookingPanel /></ClientShell>;
}
