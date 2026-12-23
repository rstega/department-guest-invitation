import { useState } from 'react';
import { QrCode, RotateCcw } from 'lucide-react';
import { parseFaydaQr } from '../../lib/fayda';
import CameraScanner from './CameraScanner';
import Button from '../Button';

export default function FaydaScanner({ onCaptured }) {
  const [decoded, setDecoded] = useState(null);
  const [rawInput, setRawInput] = useState('');
  const [error, setError] = useState('');

  const processText = (text) => {
    const parsed = parseFaydaQr(text);
    if (parsed && (parsed.name || parsed.fin)) {
      setDecoded(parsed);
      setError('');
    } else {
      setError('That QR payload is not a recognized Fayda format. Please try again.');
    }
  };

  const handleConfirm = () => {
    if (!decoded) return;
    onCaptured({
      fullName: decoded.name || 'Fayda Visitor',
      idType: 'fayda',
      idNumber: decoded.fin || '',
      dateOfBirth: decoded.dateOfBirth || '',
      sex: decoded.sex || '',
      nationality: 'ETH',
      expiryDate: '',
      photoDataUrl: decoded.photoDataUrl || '',
      rawCredential: decoded.raw,
    });
  };

  if (decoded) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-success/40 bg-success/10 p-4 flex items-center gap-4">
          {decoded.photoDataUrl && (
            <img
              src={decoded.photoDataUrl}
              alt={decoded.name || 'Fayda face photo'}
              className="w-16 h-20 rounded-lg object-cover border border-base-100 shadow-sm shrink-0"
            />
          )}
          <div className="min-w-0 space-y-1">
            <div className="text-xs font-bold uppercase tracking-wide text-success">
              Fayda QR Decoded
            </div>
            <div className="text-lg font-bold truncate">{decoded.name || '—'}</div>
            <div className="text-xs font-mono text-base-content/75">
              FIN: {decoded.fin || '—'} • DOB: {decoded.dateOfBirth || '—'} • Sex: {decoded.sex || '—'}
            </div>
          </div>
        </div>

        <div className="flex gap-2 justify-end">
          <Button variant="ghost" onClick={() => setDecoded(null)}>
            <RotateCcw className="w-4 h-4" />
            Re-scan
          </Button>
          <Button variant="primary" onClick={handleConfirm}>
            Use Visitor Details
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-base-content/70 bg-base-200 rounded-lg px-3 py-2">
        Runs locally in your browser with ZBar WASM to extract the visitor photo, name, FIN, and DOB from the Fayda QR.
      </p>

      <CameraScanner onResult={processText} />

      <div className="collapse collapse-arrow bg-base-200/70 border border-base-300 rounded-xl">
        <input type="checkbox" />
        <div className="collapse-title text-xs font-semibold flex items-center gap-1.5 py-2.5 min-h-0">
          <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
          Or paste decoded Fayda QR payload (hardware barcode scanner)
        </div>
        <div className="collapse-content space-y-2">
          <textarea
            rows={2}
            className="textarea textarea-bordered textarea-sm w-full font-mono text-xs"
            placeholder="<photo-b64url>:DLT:Full Name:V:1:G:M:A:FIN...:D:1990/01/01:SIGN:..."
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
          />
          <Button
            size="sm"
            variant="secondary"
            disabled={!rawInput.trim()}
            onClick={() => processText(rawInput.trim())}
          >
            Decode Payload
          </Button>
        </div>
      </div>

      {error && (
        <div role="alert" className="alert alert-error py-2 text-sm">
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
