import ClientShell from '../components/ClientShell';
import ClientGuardStatus from '../components/ClientGuardStatus';
import { pageUser, requirePage } from '@/server/page-session';

export default async function Page() {
  const u = pageUser(await requirePage({ client: true }));
  return <ClientShell user={u} eyebrow="Your protection team" title="Assigned guard" description="Who is looking after your site right now."><ClientGuardStatus /></ClientShell>;
}
