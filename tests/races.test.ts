import { describe, expect, it } from 'vitest';
import { getDb } from '@/server/db';
import { createAlert } from '@/server/services/alerts';
import { mkUser } from './helpers';

describe('requests that arrive at the same moment', () => {
  it('several SOS presses make one alert', async () => {
    const userId = await mkUser('client', 'race@test.example');
    const s = { userId, role: 'client', sessionId: userId } as never;
    const out = await Promise.all(Array.from({ length: 6 }, () => createAlert(s, { type: 'panic' }, 'ip')));
    expect(out.filter((a) => !a.duplicate)).toHaveLength(1);
    const db = await getDb();
    expect((await db.q<{ n: number }>('select count(*) as n from alerts where client_id = $1', [userId]))[0].n).toBe(1);
  });
});
