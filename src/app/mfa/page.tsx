import { redirect } from 'next/navigation';
import { currentSession, homeFor } from '@/server/page-session';
import MfaScreen from './MfaScreen';

export default async function MfaPage() {
  const s = await currentSession();
  if (!s) redirect('/');
  if (s.full) redirect(homeFor(s));
  const step = s.mustChangePassword ? 'change_password' : s.mfaEnabled ? 'mfa_verify' : 'mfa_enroll';
  return <MfaScreen step={step} name={s.fullName} />;
}
