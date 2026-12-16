import ClientShell from './components/ClientShell';
import ClientHome from './components/ClientHome';
import { pageUser, requirePage } from '@/server/page-session';

export default async function ClientDashboardPage() {
  const u = pageUser(await requirePage({ client: true }));
  return (
    <ClientShell user={u} home description="Your site is protected. Press the red button if you need help.">
      <ClientHome />
    </ClientShell>
  );
}
