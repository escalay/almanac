// Renders through the WebAssembly build and writes the raw frame: node check.mjs <screen> <w> <h> <minute> <sky> <out>
import { readFileSync, writeFileSync } from 'node:fs';

const [screen, width, height, minute, sky, out] = process.argv.slice(2);
const module = await WebAssembly.compile(readFileSync(new URL('../../../web/ink.wasm', import.meta.url)));
console.log('imports:', WebAssembly.Module.imports(module).map((i) => `${i.module}.${i.name}`).join(', ') || 'none');
const stubs = new Proxy({}, { get: () => () => 0 });
const { exports } = await WebAssembly.instantiate(module, { wasi_snapshot_preview1: stubs, env: stubs });
exports._initialize?.();
exports.ink_demo(Number(minute), Number(sky));
const stride = exports.ink_render(Number(screen), Number(width), Number(height), 0);
writeFileSync(out, new Uint8Array(exports.memory.buffer, exports.ink_frame(), stride * Number(height)));
console.log('stride', stride);
