import { useEffect, useState } from 'react';
import { BookOpen, QrCode, X } from 'lucide-react';
import FaydaScanner from './FaydaScanner';
import PassportScanner from './PassportScanner';

function IdCaptureDialog({ initialMode, onClose, onCaptured }) {
  const [mode, setMode] = useState(initialMode);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="id-capture-title">
      <div className="modal-box max-w-xl">
        <div className="flex items-center justify-between mb-3">
          <h3 id="id-capture-title" className="font-bold text-lg">
            Scan Visitor Credential
          </h3>
          <button
            type="button"
            aria-label="Close scanner"
            className="btn btn-sm btn-circle btn-ghost"
            onClick={onClose}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div role="tablist" className="tabs tabs-boxed mb-4">
          <button
            type="button"
            role="tab"
            className={`tab gap-1.5 flex-1 ${mode === 'fayda' ? 'tab-active' : ''}`}
            onClick={() => setMode('fayda')}
          >
            <QrCode className="w-4 h-4" aria-hidden="true" />
            Fayda QR
          </button>
          <button
            type="button"
            role="tab"
            className={`tab gap-1.5 flex-1 ${mode === 'passport' ? 'tab-active' : ''}`}
            onClick={() => setMode('passport')}
          >
            <BookOpen className="w-4 h-4" aria-hidden="true" />
            Passport / ID MRZ
          </button>
        </div>

        {mode === 'fayda' ? (
          <FaydaScanner
            onCaptured={(data) => {
              onCaptured(data);
              onClose?.();
            }}
          />
        ) : (
          <PassportScanner
            onCaptured={(data) => {
              onCaptured(data);
              onClose?.();
            }}
          />
        )}
      </div>
      <div className="modal-backdrop" onClick={onClose} />
    </div>
  );
}

export default function IdCaptureModal({ open, initialMode = 'fayda', onClose, onCaptured }) {
  if (!open) return null;
  return <IdCaptureDialog key={initialMode} initialMode={initialMode} onClose={onClose} onCaptured={onCaptured} />;
}
