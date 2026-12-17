import ClientShell from '../components/ClientShell';
import ClientTopBar from '@/components/ClientTopBar';
import ClientGuardStatus from '../components/ClientGuardStatus';
import { pageUser, requirePage } from '@/server/page-session';

export default async function Page() {
  const u = pageUser(await requirePage({ client: true }));
  return <ClientShell user={u}><ClientTopBar /><ClientGuardStatus /></ClientShell>;
}
