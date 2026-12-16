import ClientShell from './components/ClientShell';
import ClientHome from './components/ClientHome';
import { pageUser, requirePage } from '@/server/page-session';

export default async function ClientDashboardPage() {
  const u = pageUser(await requirePage({ client: true }));
  return (
    <ClientShell user={u} title={`Welcome, ${u.fullName.split(' ')[0]}`} description="See who is guarding your site, and reach the control room if you need help.">
      <ClientHome />
    </ClientShell>
  );
}
