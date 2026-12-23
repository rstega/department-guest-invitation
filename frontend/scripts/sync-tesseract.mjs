import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(here, '..');
const outDir = path.join(webRoot, 'public', 'tesseract');

const requireWeb = createRequire(path.join(webRoot, 'package.json'));
const tesseractPkg = requireWeb.resolve('tesseract.js/package.json');
const requireCore = createRequire(tesseractPkg);
const coreDir = path.dirname(requireCore.resolve('tesseract.js-core/package.json'));
const distDir = path.join(path.dirname(tesseractPkg), 'dist');

fs.mkdirSync(outDir, { recursive: true });

const filesToCopy = [
  { src: path.join(distDir, 'worker.min.js'), dest: path.join(outDir, 'worker.min.js') },
  { src: path.join(coreDir, 'tesseract-core-lstm.wasm.js'), dest: path.join(outDir, 'tesseract-core-lstm.wasm.js') },
  { src: path.join(coreDir, 'tesseract-core-simd-lstm.wasm.js'), dest: path.join(outDir, 'tesseract-core-simd-lstm.wasm.js') },
  { src: path.join(coreDir, 'tesseract-core-relaxedsimd-lstm.wasm.js'), dest: path.join(outDir, 'tesseract-core-relaxedsimd-lstm.wasm.js') },
];

for (const { src, dest } of filesToCopy) {
  if (!fs.existsSync(src)) {
    throw new Error(`Missing Tesseract runtime asset: ${src}`);
  }
  fs.copyFileSync(src, dest);
}

console.log(`Synced ${filesToCopy.length} Tesseract runtime assets into ${outDir}`);
