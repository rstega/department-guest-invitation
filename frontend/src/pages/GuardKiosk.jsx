import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Delete,
  KeyRound,
  Languages,
  Lock,
  ShieldAlert,
  ShieldCheck,
  User,
} from 'lucide-react';
import api from '../services/api';
import { useI18n } from '../lib/i18nContext';
import { toUserMessage } from '../lib/errors';
import Button from '../components/Button';

export default function GuardKiosk({ tokenFromUrl, onUnlockedLogin, onGoStaffLogin }) {
  const { lang, toggleLang, t } = useI18n();
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState({ unlocked: false, guards: [], label: '', expiresAt: null });
  const [selectedGuard, setSelectedGuard] = useState(null);
  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api
      .get('/guards/kiosk/status', {
        params: tokenFromUrl ? { token: tokenFromUrl } : undefined,
      })
      .then((res) => {
        if (!active) return;
        setStatus(res.data);
        if (tokenFromUrl && typeof window !== 'undefined') {
          window.history.replaceState({}, '', window.location.pathname);
        }
      })
      .catch(() => {
        if (active) setStatus({ unlocked: false, guards: [] });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tokenFromUrl]);

  const handleDigit = (d) => {
    setError('');
    setPin((prev) => (prev.length < 4 ? prev + d : prev));
  };

  const handleBackspace = () => {
    setError('');
    setPin((prev) => prev.slice(0, -1));
  };

  const handlePinSubmit = async (e) => {
    e?.preventDefault();
    if (!selectedGuard || pin.length !== 4) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await api.post('/guards/kiosk/pin-login', {
        guardId: selectedGuard._id,
        pin,
      });
      onUnlockedLogin(res.data);
    } catch (err) {
      setError(toUserMessage(err, 'Incorrect 4-digit PIN.'));
      setPin('');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-base-200">
        <span className="loading loading-spinner loading-lg text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-base-200 px-4 py-6 sm:py-10">
      <div className="max-w-4xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-xl bg-primary text-primary-content flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-lg sm:text-xl font-bold">{t('kioskTitle')}</h1>
              {status.unlocked && (
                <div className="text-xs text-base-content/70 flex items-center gap-1.5 flex-wrap">
                  <span className="font-semibold">{status.label}</span>
                  {status.expiresAt && (
                    <span className="flex items-center gap-1 font-mono">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      Expires {new Date(status.expiresAt).toLocaleString()}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLang}
              className="btn btn-sm btn-ghost gap-1 font-semibold"
            >
              <Languages className="w-4 h-4" />
              <span>{lang === 'en' ? 'አማርኛ' : 'English'}</span>
            </button>
            <button type="button" onClick={onGoStaffLogin} className="btn btn-sm btn-outline gap-1.5">
              <ArrowLeft className="w-4 h-4" />
              <span>{t('backToStaffLogin')}</span>
            </button>
          </div>
        </div>

        {!status.unlocked ? (
          <div className="card bg-base-100 border border-warning/40 shadow-sm max-w-lg mx-auto">
            <div className="card-body items-center text-center p-8 gap-4">
              <div className="w-14 h-14 rounded-2xl bg-warning/15 text-warning flex items-center justify-center">
                <Lock className="w-7 h-7" aria-hidden="true" />
              </div>
              <h2 className="text-xl font-bold">{t('kioskLockedTitle')}</h2>
              <p className="text-sm text-base-content/75">{t('kioskLockedBody')}</p>
              <Button variant="primary" onClick={onGoStaffLogin}>
                <ShieldAlert className="w-4 h-4" />
                {t('backToStaffLogin')}
              </Button>
            </div>
          </div>
        ) : status.guards.length === 0 ? (
          <div className="card bg-base-100 border border-base-300 shadow-sm p-8 text-center text-sm text-base-content/70">
            {t('kioskNoGuards')}
          </div>
        ) : !selectedGuard ? (
          <div className="space-y-4">
            <p className="text-sm text-base-content/75 font-medium">{t('kioskSelectFace')}</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {status.guards.map((g) => (
                <button
                  key={g._id}
                  type="button"
                  onClick={() => {
                    setSelectedGuard(g);
                    setPin('');
                    setError('');
                  }}
                  className="card bg-base-100 border border-base-300 hover:border-primary shadow-sm transition-colors text-left overflow-hidden min-h-44"
                >
                  <div className="aspect-square w-full bg-base-200 overflow-hidden flex items-center justify-center">
                    {g.photoDataUrl ? (
                      <img
                        src={g.photoDataUrl}
                        alt={g.fullName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-12 h-12 text-base-content/35" aria-hidden="true" />
                    )}
                  </div>
                  <div className="p-3 space-y-1">
                    <div className="font-bold text-sm truncate">{g.fullName}</div>
                    <div className="flex items-center justify-between gap-1 text-[11px] text-base-content/65 font-mono">
                      <span>{g.badgeId || g.idNumber || 'GUARD'}</span>
                      <span className="badge badge-xs badge-ghost">{g.shift}</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="card bg-base-100 border border-base-300 shadow-sm max-w-sm mx-auto">
            <form onSubmit={handlePinSubmit} className="card-body p-6 gap-4 items-center text-center">
              <div className="w-20 h-20 rounded-2xl overflow-hidden border border-base-300 bg-base-200 flex items-center justify-center">
                {selectedGuard.photoDataUrl ? (
                  <img
                    src={selectedGuard.photoDataUrl}
                    alt={selectedGuard.fullName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-9 h-9 text-base-content/40" aria-hidden="true" />
                )}
              </div>

              <div>
                <h2 className="text-lg font-bold">{selectedGuard.fullName}</h2>
                <p className="text-xs font-mono text-base-content/65">
                  {selectedGuard.badgeId || 'GUARD'} • {selectedGuard.shift}
                </p>
              </div>

              {error && (
                <div role="alert" className="alert alert-error py-2 text-xs w-full">
                  <span>{error}</span>
                </div>
              )}

              <div className="w-full space-y-2">
                <label className="text-xs font-semibold text-base-content/70 block">
                  {t('kioskEnterPin')}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  pattern="\d{4}"
                  className="input input-bordered w-full text-center text-2xl tracking-[0.6em] font-mono"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  autoFocus
                />
              </div>

              {/* Touch-friendly 4-digit PIN pad for gate tablets */}
              <div className="grid grid-cols-3 gap-2 w-full">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => handleDigit(d)}
                    className="btn btn-outline min-h-12 text-lg font-mono"
                  >
                    {d}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setSelectedGuard(null)}
                  className="btn btn-ghost min-h-12 text-xs"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => handleDigit('0')}
                  className="btn btn-outline min-h-12 text-lg font-mono"
                >
                  0
                </button>
                <button
                  type="button"
                  aria-label="Backspace PIN"
                  onClick={handleBackspace}
                  className="btn btn-ghost min-h-12"
                >
                  <Delete className="w-5 h-5" />
                </button>
              </div>

              <Button
                type="submit"
                variant="primary"
                loading={submitting}
                disabled={pin.length !== 4}
                className="w-full"
              >
                <KeyRound className="w-4 h-4" />
                {t('kioskUnlockBtn')}
              </Button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
