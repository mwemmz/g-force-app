import ClientShell from '../components/ClientShell';
import ClientTopBar from '@/components/ClientTopBar';
import ProfilePanel from '../components/ProfilePanel';
import { pageUser, requirePage } from '@/server/page-session';

export default async function Page() {
  const u = pageUser(await requirePage({ client: true }));
  return <ClientShell user={u}><ClientTopBar /><div className="grid gap-5 lg:grid-cols-2 lg:items-start lg:gap-6"><ProfilePanel user={u} /></div></ClientShell>;
}
