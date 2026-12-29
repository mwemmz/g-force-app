import ClientShell from '../components/ClientShell';
import ClientTopBar from '@/components/ClientTopBar';
import ClientSOSButton from '../components/ClientSOSButton';
import { pageUser, requirePage } from '@/server/page-session';
import { env } from '@/server/env';

// The emergency screen. Every "Emergency" button in the app comes here, already asking to confirm.
export default async function Page() {
  const u = pageUser(await requirePage({ client: true }));
  return <ClientShell user={u}><ClientTopBar /><div className="mx-auto max-w-md"><ClientSOSButton phone={env.controlRoomPhone} startAsking /></div></ClientShell>;
}
