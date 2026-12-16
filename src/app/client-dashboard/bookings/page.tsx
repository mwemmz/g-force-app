import ClientShell from '../components/ClientShell';
import ClientBookingPanel from '../components/ClientBookingPanel';
import { pageUser, requirePage } from '@/server/page-session';

export default async function Page() {
  const u = pageUser(await requirePage({ client: true }));
  return <ClientShell user={u} eyebrow="Security services" title="Book a service" description="Choose what you need and send a request to the G-Force team."><ClientBookingPanel /></ClientShell>;
}
