import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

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

// Decompress eng.traineddata.gz -> eng.traineddata so browser download managers (e.g. IDM)
// do not intercept `.gz` fetches when Tesseract initializes.
const gzPath = path.join(outDir, 'eng.traineddata.gz');
const rawPath = path.join(outDir, 'eng.traineddata');
if (fs.existsSync(gzPath)) {
  const compressed = fs.readFileSync(gzPath);
  const decompressed = zlib.gunzipSync(compressed);
  fs.writeFileSync(rawPath, decompressed);
}

console.log(`Synced ${filesToCopy.length} Tesseract runtime assets + uncompressed traineddata into ${outDir}`);
