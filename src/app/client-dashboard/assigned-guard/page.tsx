import ClientShell from '../components/ClientShell';
import ClientGuardStatus from '../components/ClientGuardStatus';
import { pageUser, requirePage } from '@/server/page-session';

export default async function Page() {
  const u = pageUser(await requirePage({ client: true }));
  return <ClientShell user={u} title="Assigned guard"><ClientGuardStatus /></ClientShell>;
}
