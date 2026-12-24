import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  KeyRound,
  LogOut,
  Pencil,
  QrCode,
  Shield,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import api from '../services/api';
import { hasPermission } from '../lib/authClient';
import { toUserMessage } from '../lib/errors';
import Button from './Button';
import IdCaptureModal from './scanners/IdCaptureModal';

async function compressPhotoFile(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read photo'));
      el.src = url;
    });
    const maxEdge = 320;
    const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/webp', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function GuardRosterPanel({ permissions, onSwitchToKiosk }) {
  const canCreate = hasPermission(permissions, 'guard_roster', 'create');
  const canUpdate = hasPermission(permissions, 'guard_roster', 'update');
  const canDelete = hasPermission(permissions, 'guard_roster', 'delete');
  const canManageTokens = hasPermission(permissions, 'guard_kiosk', 'manage_token');

  const [guards, setGuards] = useState([]);
  const [terminals, setTerminals] = useState([]);
  const [loading, setLoading] = useState(true);

  // Guard form state
  const [editingId, setEditingId] = useState(null);
  const [fullName, setFullName] = useState('');
  const [pin, setPin] = useState('');
  const [badgeId, setBadgeId] = useState('');
  const [idType, setIdType] = useState('badge');
  const [idNumber, setIdNumber] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [shift, setShift] = useState('Morning');
  const [notes, setNotes] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [scanOpen, setScanOpen] = useState(false);

  // Kiosk token state
  const [terminalLabel, setTerminalLabel] = useState('Main Gate Tablet');
  const [expiresInHours, setExpiresInHours] = useState(12);
  const [generatedLink, setGeneratedLink] = useState('');

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const refreshData = async () => {
    try {
      const reqs = [api.get('/guards')];
      if (canManageTokens) reqs.push(api.get('/guards/terminals'));
      const [gRes, tRes] = await Promise.all(reqs);
      setGuards(gRes.data || []);
      if (tRes) setTerminals(tRes.data || []);
    } catch (err) {
      setError(toUserMessage(err, 'Failed to load guard roster.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const reqs = [api.get('/guards')];
    if (canManageTokens) reqs.push(api.get('/guards/terminals'));
    Promise.all(reqs)
      .then(([gRes, tRes]) => {
        if (!active) return;
        setGuards(gRes.data || []);
        if (tRes) setTerminals(tRes.data || []);
      })
      .catch((err) => {
        if (active) setError(toUserMessage(err, 'Failed to load guard roster.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [canManageTokens]);

  const resetForm = () => {
    setEditingId(null);
    setFullName('');
    setPin('');
    setBadgeId('');
    setIdType('badge');
    setIdNumber('');
    setPhoneNumber('');
    setShift('Morning');
    setNotes('');
    setPhotoDataUrl('');
    setIsActive(true);
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressPhotoFile(file);
      setPhotoDataUrl(dataUrl);
    } catch {
      setError('Could not process that photo.');
    }
  };

  const handleSaveGuard = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    setBusy(true);
    try {
      const payload = {
        fullName,
        pin: pin.trim() || undefined,
        badgeId,
        idType,
        idNumber,
        phoneNumber,
        shift,
        notes,
        photoDataUrl,
        isActive,
      };
      if (editingId) {
        const res = await api.put(`/guards/${editingId}`, payload);
        setMessage(`Updated guard profile: ${res.data.fullName}`);
      } else {
        const res = await api.post('/guards', { ...payload, pin });
        setMessage(`Registered guard: ${res.data.fullName}`);
      }
      resetForm();
      await refreshData();
    } catch (err) {
      setError(toUserMessage(err, 'Failed to save guard profile.'));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteGuard = async (g) => {
    if (!window.confirm(`Remove guard "${g.fullName}" from roster?`)) return;
    setError('');
    setMessage('');
    try {
      const res = await api.delete(`/guards/${g._id}`);
      if (editingId === g._id) resetForm();
      setMessage(res.data.message);
      await refreshData();
    } catch (err) {
      setError(toUserMessage(err, 'Could not remove guard.'));
    }
  };

  const handleIssueLink = async () => {
    setError('');
    setMessage('');
    setBusy(true);
    try {
      const res = await api.post('/guards/terminals', {
        label: terminalLabel,
        expiresInHours,
        activateHere: false,
      });
      const fullUrl = `${window.location.origin}${res.data.kioskUrl}`;
      setGeneratedLink(fullUrl);
      setMessage(`Issued expiring Guard Kiosk link for "${res.data.label}".`);
      await refreshData();
    } catch (err) {
      setError(toUserMessage(err, 'Could not issue kiosk token.'));
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeTerminal = async (id) => {
    setError('');
    try {
      await api.delete(`/guards/terminals/${id}`);
      await refreshData();
    } catch (err) {
      setError(toUserMessage(err, 'Could not revoke terminal token.'));
    }
  };

  return (
    <div className="space-y-6">
      {message && (
        <div role="status" className="alert alert-success text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="alert alert-error text-sm">
          <span>{error}</span>
        </div>
      )}

      {/* Kiosk Terminal Controls */}
      {canManageTokens && (
        <div className="card bg-base-100 border border-primary/30 shadow-sm">
          <div className="card-body p-5 gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-primary" aria-hidden="true" />
                  <span>Gate Terminal Kiosk &amp; Expiring Token</span>
                </h2>
                <p className="text-xs text-base-content/70 mt-0.5">
                  Authorize this device or another gate tablet with an expiring token so security guards can sign in via Face Grid + 4-digit PIN.
                </p>
              </div>
              <Button
                variant="primary"
                loading={busy}
                onClick={() => onSwitchToKiosk?.({ label: terminalLabel, expiresInHours })}
              >
                <LogOut className="w-4 h-4" />
                Logout to Security Guards Kiosk
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <label className="form-control w-full">
                <span className="label-text text-xs font-semibold mb-1">Terminal Label</span>
                <input
                  className="input input-bordered input-sm w-full"
                  value={terminalLabel}
                  onChange={(e) => setTerminalLabel(e.target.value)}
                  placeholder="Main Gate Tablet"
                />
              </label>

              <label className="form-control w-full">
                <span className="label-text text-xs font-semibold mb-1">Token Expiry</span>
                <select
                  className="select select-bordered select-sm w-full"
                  value={expiresInHours}
                  onChange={(e) => setExpiresInHours(Number(e.target.value))}
                >
                  <option value={4}>4 hours</option>
                  <option value={8}>8 hours (1 shift)</option>
                  <option value={12}>12 hours</option>
                  <option value={24}>24 hours</option>
                  <option value={72}>3 days</option>
                </select>
              </label>

              <Button size="sm" variant="outline" loading={busy} onClick={handleIssueLink}>
                Generate Kiosk URL for Another Tablet
              </Button>
            </div>

            {generatedLink && (
              <div className="rounded-xl bg-base-200 border border-base-300 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <code className="font-mono break-all flex-1">{generatedLink}</code>
                <button
                  type="button"
                  className="btn btn-xs btn-primary gap-1"
                  onClick={() => void navigator.clipboard?.writeText(generatedLink)}
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy Link
                </button>
              </div>
            )}

            {terminals.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {terminals.slice(0, 5).map((t) => (
                  <div
                    key={t._id}
                    className={`badge gap-2 py-3 px-3 ${
                      t.isActive ? 'badge-success badge-soft' : 'badge-ghost opacity-60'
                    }`}
                  >
                    <span className="font-semibold text-xs">{t.label}</span>
                    <span className="font-mono text-[11px]">
                      {t.isActive
                        ? `exp ${new Date(t.expiresAt).toLocaleTimeString()}`
                        : t.revokedAt
                          ? 'revoked'
                          : 'expired'}
                    </span>
                    {t.isActive && (
                      <button
                        type="button"
                        className="text-error font-bold text-xs ml-1"
                        onClick={() => handleRevokeTerminal(t._id)}
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Add / Edit Security Guard */}
        {(canCreate || (editingId && canUpdate)) && (
          <form
            onSubmit={handleSaveGuard}
            className="card bg-base-100 border border-base-300 shadow-sm lg:col-span-5"
          >
            <div className="card-body p-5 gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="text-lg font-bold">
                  {editingId ? 'Edit Guard Profile' : 'Register Security Guard'}
                </h3>
                <button
                  type="button"
                  className="btn btn-xs btn-outline btn-primary gap-1"
                  onClick={() => setScanOpen(true)}
                >
                  <QrCode className="w-3.5 h-3.5" />
                  Scan Fayda QR
                </button>
              </div>

              <div className="flex items-center gap-4">
                <div className="w-20 h-24 rounded-xl border border-base-300 bg-base-200 overflow-hidden shrink-0 flex items-center justify-center">
                  {photoDataUrl ? (
                    <img src={photoDataUrl} alt="Guard face" className="w-full h-full object-cover" />
                  ) : (
                    <User className="w-8 h-8 text-base-content/40" aria-hidden="true" />
                  )}
                </div>
                <div className="flex-1 space-y-1.5">
                  <label className="text-xs font-semibold flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />
                    Guard Photograph (shown on Face Grid)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="file-input file-input-bordered file-input-xs w-full"
                  />
                </div>
              </div>

              <input
                className="input input-bordered w-full"
                placeholder="Guard Full Name *"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  className="input input-bordered w-full font-mono"
                  placeholder={editingId ? 'New 4-digit PIN (blank = keep)' : '4-digit PIN *'}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  required={!editingId}
                />
                <input
                  className="input input-bordered w-full font-mono"
                  placeholder="Badge ID (e.g. GRD-05)"
                  value={badgeId}
                  onChange={(e) => setBadgeId(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  className="select select-bordered w-full"
                  value={idType}
                  onChange={(e) => setIdType(e.target.value)}
                >
                  <option value="badge">Staff Badge</option>
                  <option value="fayda">Fayda FIN</option>
                  <option value="national_id">National ID</option>
                  <option value="passport">Passport</option>
                </select>
                <input
                  className="input input-bordered w-full font-mono"
                  placeholder="ID / FIN Number"
                  value={idNumber}
                  onChange={(e) => setIdNumber(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  className="input input-bordered w-full"
                  placeholder="Phone (+2519...)"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                />
                <select
                  className="select select-bordered w-full"
                  value={shift}
                  onChange={(e) => setShift(e.target.value)}
                >
                  <option value="Morning">Morning Shift</option>
                  <option value="Afternoon">Afternoon Shift</option>
                  <option value="Night">Night Shift</option>
                  <option value="Rotational">Rotational</option>
                </select>
              </div>

              <textarea
                rows={2}
                className="textarea textarea-bordered w-full text-sm"
                placeholder="Additional guard details, assigned gate post, emergency contact..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />

              <label className="flex items-center gap-2 cursor-pointer text-sm">
                <input
                  type="checkbox"
                  className="checkbox checkbox-sm checkbox-primary"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                <span>Active on Gate Face Grid</span>
              </label>

              <div className="flex gap-2 justify-end pt-1">
                {editingId && (
                  <Button variant="ghost" onClick={resetForm}>
                    Cancel
                  </Button>
                )}
                <Button type="submit" loading={busy}>
                  {editingId ? 'Save Guard Profile' : 'Register Guard'}
                </Button>
              </div>
            </div>
          </form>
        )}

        {/* Right: Stored Guard Directory (reviewable by any new Security Head) */}
        <div
          className={`card bg-base-100 border border-base-300 shadow-sm ${
            canCreate || (editingId && canUpdate) ? 'lg:col-span-7' : 'lg:col-span-12'
          }`}
        >
          <div className="card-body p-5 gap-3">
            <h3 className="text-lg font-bold flex items-center gap-2">
              <Shield className="w-5 h-5 text-primary" aria-hidden="true" />
              <span>Security Guard Records ({guards.length})</span>
            </h3>
            {loading ? (
              <div className="py-10 text-center">
                <span className="loading loading-spinner loading-md" />
              </div>
            ) : guards.length === 0 ? (
              <div className="py-10 text-center text-sm text-base-content/60 border border-dashed border-base-300 rounded-xl">
                No security guards registered yet.
              </div>
            ) : (
              <div className="space-y-3">
                {guards.map((g) => (
                  <div
                    key={g._id}
                    className="rounded-xl border border-base-300 bg-base-200/50 p-3.5 flex flex-col sm:flex-row gap-3 items-start justify-between"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-16 h-20 rounded-lg border border-base-300 bg-base-100 overflow-hidden shrink-0 flex items-center justify-center">
                        {g.photoDataUrl ? (
                          <img src={g.photoDataUrl} alt={g.fullName} className="w-full h-full object-cover" />
                        ) : (
                          <User className="w-7 h-7 text-base-content/40" aria-hidden="true" />
                        )}
                      </div>

                      <div className="min-w-0 space-y-1 text-xs">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm">{g.fullName}</span>
                          {g.badgeId && (
                            <span className="badge badge-xs badge-primary badge-soft font-mono font-bold">
                              {g.badgeId}
                            </span>
                          )}
                          <span className={`badge badge-xs ${g.isActive ? 'badge-success' : 'badge-ghost'}`}>
                            {g.isActive ? 'Active' : 'Inactive'}
                          </span>
                          <span className="badge badge-xs badge-outline">{g.shift}</span>
                        </div>
                        <div className="font-mono text-base-content/75">
                          {[
                            g.idNumber && `${g.idType?.toUpperCase()}: ${g.idNumber}`,
                            g.phoneNumber,
                          ]
                            .filter(Boolean)
                            .join(' • ') || 'No ID/Phone recorded'}
                        </div>
                        {g.notes && <p className="text-base-content/80">{g.notes}</p>}
                        <div className="text-[11px] text-base-content/55">
                          Added by {g.createdByName || 'Security Head'}
                          {g.lastLoginAt
                            ? ` • Last PIN sign-in: ${new Date(g.lastLoginAt).toLocaleString()}`
                            : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-1.5 shrink-0 self-end sm:self-start">
                      {canUpdate && (
                        <button
                          type="button"
                          className="btn btn-xs btn-ghost gap-1"
                          onClick={() => {
                            setEditingId(g._id);
                            setFullName(g.fullName || '');
                            setPin('');
                            setBadgeId(g.badgeId || '');
                            setIdType(g.idType || 'badge');
                            setIdNumber(g.idNumber || '');
                            setPhoneNumber(g.phoneNumber || '');
                            setShift(g.shift || 'Morning');
                            setNotes(g.notes || '');
                            setPhotoDataUrl(g.photoDataUrl || '');
                            setIsActive(g.isActive !== false);
                          }}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          className="btn btn-xs btn-ghost text-error gap-1"
                          onClick={() => handleDeleteGuard(g)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <IdCaptureModal
        open={scanOpen}
        initialMode="fayda"
        onClose={() => setScanOpen(false)}
        onCaptured={(data) => {
          setFullName((prev) => data.fullName || prev);
          setIdType(data.idType || 'fayda');
          setIdNumber((prev) => data.idNumber || prev);
          if (data.photoDataUrl) setPhotoDataUrl(data.photoDataUrl);
        }}
      />
    </div>
  );
}
