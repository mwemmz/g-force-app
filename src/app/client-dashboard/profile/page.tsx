import ClientShell from '../components/ClientShell';
import ProfilePanel from '../components/ProfilePanel';
import { pageUser, requirePage } from '@/server/page-session';

export default async function Page() {
  const u = pageUser(await requirePage({ client: true }));
  return <ClientShell user={u} eyebrow="Account" title="Your profile"><ProfilePanel user={u} /></ClientShell>;
}
