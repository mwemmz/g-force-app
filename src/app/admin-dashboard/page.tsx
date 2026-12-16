import AdminLayout from '@/components/AdminLayout';
import { pageUser, requirePage } from '@/server/page-session';
import { can } from '@/server/authz';
import AdminDashboardClient from './components/AdminDashboardClient';

export default async function AdminDashboardPage() {
  const s = await requirePage({ staff: true, cap: 'ops:read' });
  const u = pageUser(s);
  return (
    <AdminLayout user={u}>
      <AdminDashboardClient role={u.role} canWriteGuards={can(s.role, 'guard:write')} canCancel={can(s.role, 'booking:cancel_any')} />
    </AdminLayout>
  );
}
