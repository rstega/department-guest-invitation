import wasmUrl from '@undecaf/zbar-wasm/dist/zbar.wasm?url';
import { setModuleArgs, scanImageData } from '@undecaf/zbar-wasm';

setModuleArgs({ locateFile: () => wasmUrl });

async function decodeImageData(image) {
  let symbols = [];
  try {
    symbols = await scanImageData(image);
  } catch {
    return null;
  }
  const qr = symbols.find((s) => s.typeName === 'QR-Code') || symbols[0];
  return qr ? qr.decode() : null;
}

function imageDataFrom(source, width, height, minSize = 0) {
  if (!width || !height) return null;
  const scale = minSize && Math.min(width, height) < minSize ? minSize / Math.min(width, height) : 1;
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

export async function decodeQrFile(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not load image'));
      el.src = url;
    });
    const data = imageDataFrom(img, img.naturalWidth, img.naturalHeight, 1000);
    return data ? decodeImageData(data) : null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function startCameraQrScanner(video, onResult, options = {}) {
  const { continuous = false, intervalMs = 180, dedupeMs = 2500, onError } = options;

  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' } },
    audio: false,
  });

  video.srcObject = stream;
  video.setAttribute('playsinline', 'true');
  video.muted = true;
  await video.play().catch(() => {});

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  let stopped = false;
  let timer = null;
  let last = { text: '', at: 0 };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (timer) clearTimeout(timer);
    stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  };

  const tick = async () => {
    if (stopped) return;
    try {
      const w = video.videoWidth;
      const h = video.videoHeight;
      if (ctx && w && h) {
        canvas.width = w;
        canvas.height = h;
        ctx.drawImage(video, 0, 0, w, h);
        const text = await decodeImageData(ctx.getImageData(0, 0, w, h));
        if (text) {
          const now = Date.now();
          const dup = text === last.text && now - last.at < dedupeMs;
          if (!dup) {
            last = { text, at: now };
            onResult(text);
            if (!continuous) return stop();
          }
        }
      }
    } catch (err) {
      onError?.(err);
    }
    if (!stopped) timer = setTimeout(() => void tick(), intervalMs);
  };

  void tick();
  return { stop };
}
