import AdminLayout from '@/components/AdminLayout';
import { pageUser, requirePage } from '@/server/page-session';
import { can } from '@/server/authz';
import ReportsScreen from './components/ReportsScreen';

export default async function HistoryAuditPage() {
  const s = await requirePage({ staff: true, cap: 'report:read' });
  return <AdminLayout user={pageUser(s)}><ReportsScreen canExport={can(s.role, 'report:export')} canAudit={can(s.role, 'audit:read')} /></AdminLayout>;
}
