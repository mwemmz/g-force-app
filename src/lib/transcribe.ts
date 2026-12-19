'use client';
import { useCallback, useRef, useState } from 'react';

export type TranscribeState = { phase: 'idle' | 'loading' | 'working' | 'error'; percent: number; message: string | null };
let worker: Worker | null = null;
let nextId = 1;

async function toSamples(blob: Blob): Promise<Float32Array> {
  const ctx = new AudioContext({ sampleRate: 16000 });
  try {
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    return buf.getChannelData(0).slice();
  } finally { void ctx.close().catch(() => null); }
}

/** Writes recorded speech out as text on this device. The first use downloads a speech model (about 80 MB); after that it works from the browser's own storage. */
export function useTranscriber() {
  const [state, setState] = useState<TranscribeState>({ phase: 'idle', percent: 0, message: null });
  const files = useRef<Record<string, { loaded: number; total: number }>>({});

  const run = useCallback(async (blob: Blob): Promise<string | null> => {
    setState({ phase: 'loading', percent: 0, message: null });
    files.current = {};
    let audio: Float32Array;
    try { audio = await toSamples(blob); }
    catch { setState({ phase: 'error', percent: 0, message: 'This browser could not read the recording.' }); return null; }
    if (typeof Worker === 'undefined') { setState({ phase: 'error', percent: 0, message: 'This browser cannot write recordings out as text.' }); return null; }
    worker ??= new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' });
    const w = worker, id = nextId++;
    return new Promise<string | null>((resolve) => {
      const done = (text: string | null, msg?: string) => {
        w.removeEventListener('message', on); w.removeEventListener('error', onErr);
        setState(text === null ? { phase: 'error', percent: 0, message: msg ?? 'Could not write it out.' } : { phase: 'idle', percent: 100, message: null });
        resolve(text);
      };
      const on = (e: MessageEvent<{ id: number; type: string; p?: { status?: string; file?: string; loaded?: number; total?: number }; text?: string; message?: string }>) => {
        if (e.data.id !== id) return;
        const d = e.data;
        if (d.type === 'progress' && d.p?.file && d.p.total) {
          files.current[d.p.file] = { loaded: d.p.loaded ?? 0, total: d.p.total };
          const all = Object.values(files.current);
          const total = all.reduce((a, f) => a + f.total, 0);
          setState({ phase: 'loading', percent: total ? Math.min(99, Math.round((all.reduce((a, f) => a + f.loaded, 0) / total) * 100)) : 0, message: null });
        } else if (d.type === 'working') setState({ phase: 'working', percent: 100, message: null });
        else if (d.type === 'done') done(d.text ?? '');
        else if (d.type === 'error') done(null, 'Could not load the speech model. Check the connection and try again, or type the notes instead.');
      };
      const onErr = () => done(null, 'Could not start the speech model on this device. You can type the notes instead.');
      w.addEventListener('message', on); w.addEventListener('error', onErr);
      w.postMessage({ id, audio }, [audio.buffer]);
    });
  }, []);

  return { state, run, busy: state.phase === 'loading' || state.phase === 'working' };
}
