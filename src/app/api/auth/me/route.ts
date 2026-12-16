import { route } from '@/server/http';
import { isStaff } from '@/server/authz';

export const dynamic = 'force-dynamic';
export const GET = route({ mode: 'pending' }, async ({ session: s }) => ({
  id: s.userId, fullName: s.fullName, email: s.email, phone: s.phone, role: s.role, clientType: s.clientType, companyName: s.companyName,
  onCall: s.onCall, mfaEnabled: s.mfaEnabled,
  next: s.mustChangePassword ? 'change_password' : isStaff(s.role) && !s.mfaVerified ? (s.mfaEnabled ? 'mfa_verify' : 'mfa_enroll') : 'done',
}));
