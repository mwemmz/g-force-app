import 'server-only';
import { env } from './env';

export type Turn = { role: 'user' | 'assistant'; content: string };

/**
 * One provider-neutral call to an OpenAI-compatible chat endpoint (Grok by default). Returns null when the assistant is
 * off, slow, or returns anything unusable. The caller then hands the question to a person, so a failure never blocks a client.
 */
export async function askModel(system: string, turns: Turn[]): Promise<string | null> {
  const c = env.llm;
  if (!c) return null;
  try {
    const res = await fetch(c.baseUrl.replace(/\/+$/, '') + '/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + c.key },
      body: JSON.stringify({ model: c.model, temperature: 0.2, max_tokens: 350, messages: [{ role: 'system', content: system }, ...turns] }),
      signal: AbortSignal.timeout(15_000),
      redirect: 'error',
    });
    if (!res.ok) { console.error(JSON.stringify({ level: 'error', where: 'llm', status: res.status })); return null; }
    const j = (await res.json()) as { choices?: { message?: { content?: unknown } }[] };
    const text = j.choices?.[0]?.message?.content;
    return typeof text === 'string' ? text.trim() : null;
  } catch (e) {
    console.error(JSON.stringify({ level: 'error', where: 'llm', err: (e as Error).name }));
    return null;
  }
}
