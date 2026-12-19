// Copies the speech engine's WebAssembly files next to the app, so the browser loads them from our own site, not a CDN.
import { cpSync, mkdirSync, existsSync } from 'node:fs';
const from = 'node_modules/onnxruntime-web/dist';
if (!existsSync(from)) { console.log('onnxruntime-web not installed; skipping'); process.exit(0); }
mkdirSync('public/ort', { recursive: true });
for (const f of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) cpSync(`${from}/${f}`, `public/ort/${f}`);
console.log('copied speech engine files to public/ort');
