import 'server-only';
import type { Q } from './db';

// SMS provider choice is still open (quotes pending). Until a provider is agreed, messages are queued in
// sms_outbox and a stub marks them sent without contacting anyone. Add a real provider behind this interface.
export interface SmsProvider { name: string; send(to: string, body: string): Promise<{ ref?: string }> }

const stub: SmsProvider = {
  name: 'stub',
  async send(to) {
    console.log(JSON.stringify({ level: 'info', msg: 'sms.stub', toLast4: to.slice(-4) }));
    return {};
  },
};

export async function queueSms(q: Q, to: string, body: string, kind: string, relatedId?: string) {
  await q('insert into sms_outbox (to_phone, body, kind, related_id) values ($1,$2,$3,$4)', [to, body.slice(0, 320), kind, relatedId ?? null]);
}

export async function flushSms(q: Q, provider: SmsProvider = stub, max = 20) {
  const rows = await q<{ id: string; to_phone: string; body: string }>(
    `select id, to_phone, body from sms_outbox where status = 'queued' and attempts < 3 order by created_at limit $1`, [max],
  );
  for (const r of rows) {
    try {
      const out = await provider.send(r.to_phone, r.body);
      await q(`update sms_outbox set status = 'sent', provider = $2, attempts = attempts + 1 where id = $1`, [r.id, out.ref ?? provider.name]);
    } catch {
      await q(`update sms_outbox set attempts = attempts + 1, status = case when attempts + 1 >= 3 then 'failed' else 'queued' end where id = $1`, [r.id]);
    }
  }
}
