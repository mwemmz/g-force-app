import { redirect } from 'next/navigation';
import AuthScreen from '@/app/sign-up-login-screen/components/AuthScreen';
import { currentSession, homeFor } from '@/server/page-session';

export default async function HomePage() {
  const s = await currentSession();
  if (s) redirect(s.full ? homeFor(s) : '/mfa');
  return <AuthScreen />;
}
