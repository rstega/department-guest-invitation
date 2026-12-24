import { useEffect, useRef, useState } from 'react';
import { createWorker, OEM, PSM } from 'tesseract.js';
import { FileText, RotateCcw } from 'lucide-react';
import { parseMrz } from '../../lib/mrz';
import Button from '../Button';

const MRZ_CHARSET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<';
const OCR_INIT_TIMEOUT_MS = 30000;

function rotateCanvas(sourceCanvas, degrees) {
  const normalized = ((degrees % 360) + 360) % 360;
  if (normalized === 0) return sourceCanvas;
  const swap = normalized === 90 || normalized === 270;
  const out = document.createElement('canvas');
  out.width = swap ? sourceCanvas.height : sourceCanvas.width;
  out.height = swap ? sourceCanvas.width : sourceCanvas.height;
  const ctx = out.getContext('2d');
  if (!ctx) return sourceCanvas;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate((normalized * Math.PI) / 180);
  ctx.drawImage(sourceCanvas, -sourceCanvas.width / 2, -sourceCanvas.height / 2);
  return out;
}

async function preprocessForMrz(file) {
  const loadImageFallback = () =>
    new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Could not decode image'));
      };
      img.src = url;
    });

  let source;
  let width;
  let height;
  if (typeof createImageBitmap === 'function') {
    const bmp = await createImageBitmap(file);
    source = bmp;
    width = bmp.width;
    height = bmp.height;
  } else {
    const img = await loadImageFallback();
    source = img;
    width = img.naturalWidth || img.width;
    height = img.naturalHeight || img.height;
  }

  try {
    if (!width || !height) return null;
    const maxDim = Math.max(width, height);
    const scale = maxDim < 1400 ? Math.min(2200 / maxDim, 3) : 1;
    const outW = Math.round(width * scale);
    const outH = Math.round(height * scale);

    const makeCanvas = (sx, sy, sw, sh, dw, dh) => {
      const canvas = document.createElement('canvas');
      canvas.width = dw;
      canvas.height = dh;
      const ctx = canvas.getContext('2d');
      if (!ctx) return canvas;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, dw, dh);
      ctx.filter = 'grayscale(100%) contrast(155%) brightness(105%)';
      ctx.drawImage(source, sx, sy, sw, sh, 0, 0, dw, dh);
      return canvas;
    };

    const full = makeCanvas(0, 0, width, height, outW, outH);
    const cropTop = Math.floor(height * 0.52);
    const cropH = Math.max(1, height - cropTop);
    const stripScale = width < 1600 ? Math.min(2200 / width, 3.2) : 1;
    const strip = makeCanvas(
      0,
      cropTop,
      width,
      cropH,
      Math.round(width * stripScale),
      Math.round(cropH * stripScale)
    );
    return { full, strip };
  } finally {
    if (typeof source.close === 'function') source.close();
  }
}

async function createSelfHostedWorker(onProgress) {
  const assetBase = `${window.location.origin}/tesseract`;
  let rejectError = null;
  const errorPromise = new Promise((_, reject) => {
    rejectError = reject;
  });
  let timeoutId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = setTimeout(
      () => reject(new Error('OCR engine timed out while initializing.')),
      OCR_INIT_TIMEOUT_MS
    );
  });

  const workerPromise = createWorker('eng', OEM.LSTM_ONLY, {
    workerPath: `${assetBase}/worker.min.js`,
    corePath: assetBase,
    langPath: assetBase,
    gzip: false,
    workerBlobURL: false,
    logger: (m) => {
      if (m.status === 'recognizing text') {
        onProgress(Math.round(m.progress * 100));
      }
    },
    errorHandler: (err) => {
      rejectError?.(new Error(typeof err === 'string' ? err : String(err || 'OCR worker error')));
    },
  });

  try {
    return await Promise.race([workerPromise, errorPromise, timeoutPromise]);
  } catch (err) {
    void workerPromise.then((w) => w.terminate().catch(() => {})).catch(() => {});
    throw err;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

export default function PassportScanner({ onCaptured }) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [scanLabel, setScanLabel] = useState('Reading ID…');
  const [preview, setPreview] = useState(null);
  const [mrz, setMrz] = useState(null);
  const [editableName, setEditableName] = useState('');
  const [manualMrz, setManualMrz] = useState('');
  const [err, setErr] = useState('');

  const previewUrlRef = useRef(null);
  const showPreview = (url) => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = url;
    setPreview(url);
  };
  useEffect(
    () => () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    },
    []
  );

  const runOcr = async (file) => {
    setErr('');
    setMrz(null);
    setBusy(true);
    setProgress(0);
    setScanLabel('Initializing OCR…');
    showPreview(URL.createObjectURL(file));

    let worker = null;
    try {
      const canvases = await preprocessForMrz(file);
      worker = await createSelfHostedWorker((pct) => setProgress(pct));
      await worker.setParameters({
        tessedit_char_whitelist: MRZ_CHARSET,
        tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      });

      const candidates = [];
      if (canvases?.full) {
        // Prioritize 90°/270° immediately after 0° when the uploaded photo is portrait/tall
        const isPortrait = canvases.full.height > canvases.full.width * 1.15;
        if (isPortrait) {
          candidates.push(
            { label: 'Reading rotated MRZ (90°)…', input: rotateCanvas(canvases.full, 90) },
            { label: 'Reading rotated MRZ (270°)…', input: rotateCanvas(canvases.full, 270) },
            { label: 'Reading full image…', input: canvases.full }
          );
        } else {
          candidates.push(
            { label: 'Reading passport MRZ…', input: canvases.full },
            ...(canvases.strip ? [{ label: 'Reading bottom MRZ strip…', input: canvases.strip }] : []),
            { label: 'Reading rotated MRZ (90°)…', input: rotateCanvas(canvases.full, 90) },
            { label: 'Reading rotated MRZ (270°)…', input: rotateCanvas(canvases.full, 270) }
          );
        }
        candidates.push({ label: 'Reading rotated MRZ (180°)…', input: rotateCanvas(canvases.full, 180) });
      } else {
        candidates.push({ label: 'Reading passport MRZ…', input: file });
      }

      let parsed = null;
      for (const candidate of candidates) {
        setProgress(0);
        setScanLabel(candidate.label);
        const { data } = await worker.recognize(candidate.input);
        parsed = parseMrz(data.text);
        if (parsed) break;
      }

      if (!parsed) {
        setErr(
          'Could not read the MRZ lines. Ensure the two bottom machine-readable lines are sharp and well lit, or paste them below.'
        );
        return;
      }

      setMrz(parsed);
      setEditableName(parsed.fullName);
    } catch (e) {
      setErr(`${e?.message || 'OCR scan failed.'} Try a clearer photo or paste MRZ lines below.`);
    } finally {
      await worker?.terminate().catch(() => {});
      setBusy(false);
    }
  };

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) void runOcr(file);
  };

  const handleManualParse = () => {
    const parsed = parseMrz(manualMrz);
    if (!parsed) {
      setErr('Could not parse those MRZ lines. Check that all characters match the passport bottom lines.');
      return;
    }
    setErr('');
    setMrz(parsed);
    setEditableName(parsed.fullName);
  };

  const handleConfirm = () => {
    if (!mrz) return;
    onCaptured({
      fullName: editableName.trim() || mrz.fullName || 'Passport Visitor',
      idType: mrz.documentType === 'passport' ? 'passport' : 'national_id',
      idNumber: mrz.documentNumber || '',
      dateOfBirth: mrz.dateOfBirth || '',
      sex: mrz.sex || '',
      nationality: mrz.nationality || '',
      expiryDate: mrz.expiryDate || '',
      photoDataUrl: '',
      rawCredential: JSON.stringify({ source: 'mrz', ...mrz }),
    });
  };

  if (mrz) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-primary/40 bg-primary/10 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-primary">
              {mrz.documentType === 'passport' ? 'Passport' : 'ID'} ({mrz.format})
            </span>
            <span className={`badge badge-sm ${mrz.valid ? 'badge-success' : 'badge-warning'}`}>
              {mrz.valid ? 'Check digits valid' : 'Verify OCR digits'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs font-mono">
            <span>Doc #: {mrz.documentNumber || '—'}</span>
            <span>Nationality: {mrz.nationality || '—'}</span>
            <span>DOB: {mrz.dateOfBirth || '—'}</span>
            <span>Expiry: {mrz.expiryDate || '—'}</span>
          </div>
        </div>

        <label className="form-control w-full">
          <span className="label-text font-semibold text-sm mb-1">Confirm Full Name</span>
          <input
            type="text"
            className="input input-bordered w-full"
            value={editableName}
            onChange={(e) => setEditableName(e.target.value)}
          />
        </label>

        <div className="flex gap-2 justify-end">
          <Button
            variant="ghost"
            onClick={() => {
              setMrz(null);
              showPreview(null);
            }}
          >
            <RotateCcw className="w-4 h-4" />
            Re-scan
          </Button>
          <Button variant="primary" onClick={handleConfirm}>
            Use Passport Details
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-base-content/70 bg-base-200 rounded-lg px-3 py-2">
        On-device ICAO MRZ OCR runs locally with Tesseract.js — supports horizontal and rotated passport photos.
      </p>

      <div className="rounded-xl border-2 border-dashed border-base-300 p-5 text-center space-y-3">
        {preview && <img src={preview} alt="Passport preview" className="mx-auto max-h-36 rounded-lg shadow-sm" />}
        <input
          type="file"
          accept="image/*"
          capture="environment"
          disabled={busy}
          onChange={handleFile}
          className="file-input file-input-bordered file-input-primary file-input-sm w-full max-w-xs"
        />
        {busy && (
          <div className="space-y-1">
            <progress className="progress progress-primary w-full" value={progress} max={100} />
            <p className="text-xs text-base-content/60">
              {scanLabel} {progress}%
            </p>
          </div>
        )}
      </div>

      <div className="collapse collapse-arrow bg-base-200/70 border border-base-300 rounded-xl">
        <input type="checkbox" />
        <div className="collapse-title text-xs font-semibold flex items-center gap-1.5 py-2.5 min-h-0">
          <FileText className="w-3.5 h-3.5" aria-hidden="true" />
          Or paste MRZ lines (passport reader / hardware scanner)
        </div>
        <div className="collapse-content space-y-2">
          <textarea
            rows={2}
            className="textarea textarea-bordered textarea-sm w-full font-mono text-xs"
            placeholder={'P<ETHBIKILA<<ABEBE<<<<<<<<<<<<<<<<<<<<<<<<<<\nEP12345674ETH9005121M3001015<<<<<<<<<<<<<<04'}
            value={manualMrz}
            onChange={(e) => setManualMrz(e.target.value)}
          />
          <Button size="sm" variant="secondary" disabled={!manualMrz.trim()} onClick={handleManualParse}>
            Parse MRZ
          </Button>
        </div>
      </div>

      {err && (
        <div role="alert" className="alert alert-error py-2 text-sm">
          <span>{err}</span>
        </div>
      )}
    </div>
  );
}
