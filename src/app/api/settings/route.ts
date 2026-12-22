import { route } from '@/server/http';
import { env } from '@/server/env';
import { getDb } from '@/server/db';

export const dynamic = 'force-dynamic';
// Read-only: how this system is set up right now. Nothing secret is returned.
export const GET = route({ mode: 'authed', cap: 'ops:read' }, async ({ session }) => {
  const u = (await (await getDb()).q<{ mfa_enabled_at: string | null; created_at: string }>('select mfa_enabled_at, created_at from users where id = $1', [session.userId]))[0];
  return {
    account: { name: session.fullName, email: session.email, role: session.role, mfaEnabled: !!u?.mfa_enabled_at, since: u?.created_at ?? null },
    system: {
      callRecording: env.recording.calls, recordingRetentionDays: env.recording.retentionDays,
      assistantOn: !!env.llm, controlRoomPhone: env.controlRoomPhone || null, escalationSeconds: 60,
    },
  };
});
