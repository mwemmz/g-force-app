'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from './api';

const MIMES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
const pickMime = () => (typeof MediaRecorder === 'undefined' ? '' : MIMES.find((m) => MediaRecorder.isTypeSupported(m)) ?? '');

export type Finished = { blob: Blob; seconds: number };
export type Rec = { stop: () => Promise<Finished | null>; cancel: () => void };

/** Records a stream at a speech-friendly size (about 2 KB per second). Stops by itself at `maxSeconds`. */
export function startRecorder(stream: MediaStream, maxSeconds: number, onAutoStop?: () => void, cleanup?: () => void): Rec | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const mime = pickMime();
  let r: MediaRecorder;
  try { r = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 16000 }); } catch { return null; }
  const chunks: Blob[] = [];
  const t0 = Date.now();
  let done: Promise<Finished | null> | null = null;
  let auto: ReturnType<typeof setTimeout> | null = null;
  r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const finish = () => {
    if (done) return done;
    if (auto) clearTimeout(auto);
    done = new Promise<Finished | null>((res) => {
      r.onstop = () => { cleanup?.(); res(chunks.length ? { blob: new Blob(chunks, { type: r.mimeType || mime || 'audio/webm' }), seconds: Math.max(1, Math.round((Date.now() - t0) / 1000)) } : null); };
      if (r.state !== 'inactive') r.stop(); else { cleanup?.(); res(null); }
    });
    return done;
  };
  r.start(1000);
  auto = setTimeout(() => { void finish(); onAutoStop?.(); }, maxSeconds * 1000);
  return { stop: finish, cancel: () => { chunks.length = 0; void finish(); } };
}

/** Records both sides of a call as one track: your microphone and the other person's voice. */
export function startMixedRecorder(local: MediaStream, remote: MediaStream, maxSeconds: number): Rec | null {
  let ctx: AudioContext;
  try { ctx = new AudioContext(); } catch { return null; }
  const dest = ctx.createMediaStreamDestination();
  ctx.createMediaStreamSource(local).connect(dest);
  ctx.createMediaStreamSource(remote).connect(dest);
  return startRecorder(dest.stream, maxSeconds, undefined, () => { void ctx.close().catch(() => null); });
}

export type RecordingMeta = { kind: 'voicemail' | 'call' | 'shift_note'; durationSeconds: number; callId?: string; shift?: 'start' | 'end'; transcript?: string };

export async function uploadRecording(blob: Blob, meta: RecordingMeta): Promise<{ id: string }> {
  const f = new FormData();
  f.set('audio', blob, 'recording');
  f.set('meta', JSON.stringify(meta));
  const res = await fetch('/api/recordings', { method: 'POST', body: f, credentials: 'same-origin', cache: 'no-store' });
  const j = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, j?.error?.code ?? 'error', j?.error?.message ?? 'The recording could not be sent. Please try again.', j?.error?.issues, j?.error?.requestId);
  return j.data;
}

/** One-person voice recorder for the voicemail and shift-note screens. */
export function useVoiceRecorder(maxSeconds: number) {
  const [state, setState] = useState<'idle' | 'recording' | 'ready'>('idle');
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<(Finished & { url: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Rec | null>(null);
  const t0 = useRef(0);

  const finish = useCallback(async () => {
    const r = rec.current; rec.current = null;
    const out = r ? await r.stop() : null;
    if (out) { setResult({ ...out, url: URL.createObjectURL(out.blob) }); setState('ready'); } else setState('idle');
  }, []);

  const start = useCallback(async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setError('This browser cannot record audio. Try Chrome or Safari on a phone, over a secure connection.'); return; }
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch { setError('The microphone is blocked. Allow it in your browser settings and try again.'); return; }
    const r = startRecorder(stream, maxSeconds, () => { void finish(); }, () => stream.getTracks().forEach((t) => t.stop()));
    if (!r) { stream.getTracks().forEach((t) => t.stop()); setError('This browser cannot record audio.'); return; }
    rec.current = r; t0.current = Date.now(); setSeconds(0); setState('recording');
  }, [maxSeconds, finish]);

  const reset = useCallback(() => { rec.current?.cancel(); rec.current = null; setResult((p) => { if (p) URL.revokeObjectURL(p.url); return null; }); setState('idle'); setSeconds(0); }, []);

  useEffect(() => {
    if (state !== 'recording') return;
    const t = setInterval(() => setSeconds(Math.round((Date.now() - t0.current) / 1000)), 500);
    return () => clearInterval(t);
  }, [state]);
  useEffect(() => () => { rec.current?.cancel(); }, []);

  return { state, seconds, result, error, start, stop: finish, reset };
}
