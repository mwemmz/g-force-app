// Runs the speech model in the background so the screen stays responsive. Nothing here talks to G-Force's server.
import { pipeline, env } from '@huggingface/transformers';

env.allowLocalModels = false;
env.useBrowserCache = true; // the model is downloaded once, then kept by the browser
const wasm = env.backends.onnx.wasm;
if (wasm) { wasm.wasmPaths = '/ort/'; wasm.numThreads = 1; }

export const MODEL = 'onnx-community/whisper-base.en';
type Asr = (a: Float32Array, o: Record<string, unknown>) => Promise<{ text: string } | { text: string }[]>;
let asr: Promise<Asr> | null = null;

const load = (progress: (p: unknown) => void) =>
  (asr ??= (pipeline('automatic-speech-recognition', MODEL, { dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }, device: 'wasm', progress_callback: progress } as never) as unknown as Promise<Asr>).catch((e) => { asr = null; throw e; }));

self.onmessage = async (e: MessageEvent<{ id: number; audio: Float32Array }>) => {
  const { id, audio } = e.data;
  const post = (m: Record<string, unknown>) => (self as unknown as Worker).postMessage({ id, ...m });
  try {
    const model = await load((p) => post({ type: 'progress', p }));
    post({ type: 'working' });
    const out = await model(audio, { chunk_length_s: 30, stride_length_s: 5, return_timestamps: false });
    post({ type: 'done', text: (Array.isArray(out) ? out.map((o) => o.text).join(' ') : out.text).trim() });
  } catch (err) {
    post({ type: 'error', message: (err as Error)?.message?.slice(0, 200) ?? 'failed' });
  }
};
