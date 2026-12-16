import ClientShell from './components/ClientShell';
import ClientGuardStatus from './components/ClientGuardStatus';
import ClientSOSButton from './components/ClientSOSButton';
import { pageUser, requirePage } from '@/server/page-session';

export default async function ClientDashboardPage() {
  const u = pageUser(await requirePage({ client: true }));
  return (
    <ClientShell user={u} wide eyebrow="Your security workspace" title={`Welcome, ${u.fullName.split(' ')[0]}`} description="Book guards, see who is assigned, and reach the control room in an emergency.">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div id="assigned-guard" className="xl:col-span-2 scroll-mt-24"><ClientGuardStatus /></div>
        <div id="emergency-sos" className="scroll-mt-24"><ClientSOSButton /></div>
      </div>
    </ClientShell>
  );
}
