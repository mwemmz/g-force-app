import ClientShell from './components/ClientShell';
import ClientHome from './components/ClientHome';
import { pageUser, requirePage } from '@/server/page-session';
import { env } from '@/server/env';

export default async function ClientDashboardPage() {
  const u = pageUser(await requirePage({ client: true }));
  return <ClientShell user={u} bleed><ClientHome name={u.fullName} controlPhone={env.controlRoomPhone} /></ClientShell>;
}
