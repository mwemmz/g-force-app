import ClientShell from '../components/ClientShell';
import ClientTopBar from '@/components/ClientTopBar';
import ClientAsk from '../components/ClientAsk';
import { pageUser, requirePage } from '@/server/page-session';

export default async function Page() {
  const u = pageUser(await requirePage({ client: true }));
  return <ClientShell user={u}><ClientTopBar /><ClientAsk /></ClientShell>;
}
