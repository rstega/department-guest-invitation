import { useEffect, useRef, useState } from 'react';
import { Camera, Upload } from 'lucide-react';
import { decodeQrFile, startCameraQrScanner } from '../../lib/zbar';

export default function CameraScanner({ onResult, continuous = false }) {
  const videoRef = useRef(null);
  const scannerRef = useRef(null);
  const onResultRef = useRef(onResult);

  useEffect(() => {
    onResultRef.current = onResult;
  }, [onResult]);

  const [cameraError, setCameraError] = useState(false);
  const [decoding, setDecoding] = useState(false);
  const [fileError, setFileError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const video = videoRef.current;
    if (!video || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(true);
      return;
    }

    startCameraQrScanner(video, (text) => onResultRef.current(text), { continuous })
      .then((handle) => {
        if (cancelled) handle.stop();
        else scannerRef.current = handle;
      })
      .catch(() => setCameraError(true));

    return () => {
      cancelled = true;
      scannerRef.current?.stop();
      scannerRef.current = null;
    };
  }, [continuous]);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setDecoding(true);
    setFileError('');
    try {
      const text = await decodeQrFile(file);
      if (text) onResultRef.current(text);
      else setFileError('No QR code found in that image. Try a sharper, closer photo.');
    } catch {
      setFileError('Could not read that image.');
    } finally {
      setDecoding(false);
    }
  };

  return (
    <div className="space-y-3">
      {!cameraError && (
        <div className="relative rounded-xl overflow-hidden border border-base-300 bg-neutral aspect-video max-h-64 mx-auto">
          <video ref={videoRef} className="w-full h-full object-cover" />
          <div className="pointer-events-none absolute inset-[14%] border-2 border-white/75 rounded-lg" />
          <div className="absolute bottom-2 left-2 badge badge-neutral/80 gap-1 text-xs">
            <Camera className="w-3 h-3" aria-hidden="true" />
            Align Fayda QR inside frame
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        {cameraError ? (
          <p className="text-xs text-warning font-medium">
            Camera unavailable or permission denied — upload a photo of the Fayda QR instead.
          </p>
        ) : (
          <div className="divider text-xs text-base-content/60 my-1">or upload QR photo</div>
        )}
        <label className="flex items-center gap-2 text-xs font-medium text-base-content/70">
          <Upload className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Choose Fayda QR Image</span>
        </label>
        <input
          type="file"
          accept="image/*"
          disabled={decoding}
          onChange={handleFile}
          className="file-input file-input-bordered file-input-sm w-full"
        />
        {decoding && <p className="text-xs text-base-content/60">Decoding QR with ZBar…</p>}
        {fileError && (
          <p role="alert" className="text-xs text-error font-medium">
            {fileError}
          </p>
        )}
      </div>
    </div>
  );
}
