import fs from 'node:fs';
import path from 'node:path';

const binDir = path.resolve(process.cwd(), 'node_modules/stockfish/bin');
const outDir = path.resolve(process.cwd(), 'public/stockfish');

if (!fs.existsSync(binDir)) {
  console.error('[copy-stockfish] node_modules/stockfish/bin not found.');
  process.exit(1);
}

const files = fs.readdirSync(binDir);
const jsFile = files.find((f) => f.includes('lite-single') && f.endsWith('.js'));
const wasmFile = files.find((f) => f.includes('lite-single') && f.endsWith('.wasm'));

if (!jsFile || !wasmFile) {
  console.error('[copy-stockfish] Single-threaded lite Stockfish files not found in', binDir);
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });
fs.copyFileSync(path.join(binDir, jsFile), path.join(outDir, 'stockfish.js'));
fs.copyFileSync(path.join(binDir, wasmFile), path.join(outDir, wasmFile));
fs.copyFileSync(path.join(binDir, wasmFile), path.join(outDir, 'stockfish.wasm'));

console.log(`[copy-stockfish] Copied ${jsFile} -> public/stockfish/stockfish.js and ${wasmFile}`);
