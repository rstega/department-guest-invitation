import { useEffect, useState } from 'react';
import { BookOpen, QrCode, Search } from 'lucide-react';
import api from '../services/api';
import { useI18n } from '../lib/i18nContext';
import { toUserMessage } from '../lib/errors';
import Button from '../components/Button';
import StayValidityCard from '../components/StayValidityCard';
import IdCaptureModal from '../components/scanners/IdCaptureModal';

function getPassParam() {
  if (typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.search).get('pass') || '';
}

export default function GuestLookup() {
  const { t } = useI18n();
  const [query, setQuery] = useState(() => getPassParam().toUpperCase());
  const [result, setResult] = useState(null);
  const [notFoundError, setNotFoundError] = useState('');
  const [loading, setLoading] = useState(() => Boolean(getPassParam()));
  const [scanMode, setScanMode] = useState(null);

  const runLookupParams = async (params, displayLabel = '') => {
    setNotFoundError('');
    setResult(null);
    setLoading(true);
    try {
      const res = await api.get('/invitations/lookup', { params });
      setResult(res.data);
    } catch (err) {
      const msg = toUserMessage(err, 'Pass not found');
      setNotFoundError(msg);
      setResult({
        trafficColor: 'red',
        stayStatus: 'INVALID',
        headline: 'INVALID STAY PASS — NOT FOUND',
        detail: msg,
        guest: { fullName: displayLabel || 'Unrecognized Visitor', passToken: params.passToken || '' },
        invitation: null,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const initial = getPassParam().trim().toUpperCase();
    if (!initial) return;
    let active = true;
    api
      .get('/invitations/lookup', { params: { passToken: initial } })
      .then((res) => {
        if (active) setResult(res.data);
      })
      .catch((err) => {
        if (!active) return;
        const msg = toUserMessage(err, 'Pass not found');
        setNotFoundError(msg);
        setResult({
          trafficColor: 'red',
          stayStatus: 'INVALID',
          headline: 'INVALID STAY PASS — NOT FOUND',
          detail: msg,
          guest: { fullName: 'Unrecognized Pass ID', passToken: initial },
          invitation: null,
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLookup = (e) => {
    e.preventDefault();
    const raw = query.trim();
    if (!raw) return;
    if (/^PASS-/i.test(raw)) {
      void runLookupParams({ passToken: raw.toUpperCase() }, raw.toUpperCase());
    } else {
      void runLookupParams({ query: raw }, raw);
    }
  };

  const handleScanned = (data) => {
    if (data.idType === 'fayda' && data.rawCredential) {
      void runLookupParams({ faydaQrText: data.rawCredential }, data.fullName);
    } else {
      void runLookupParams(
        { idNumber: data.idNumber || '', fullName: data.fullName || '' },
        data.fullName || data.idNumber
      );
    }
  };

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <div className="card bg-base-100 border border-base-300 shadow-sm">
        <div className="card-body p-6 gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">{t('lookupTitle')}</h2>
              <p className="text-sm text-base-content/70 mt-1">{t('lookupHint')}</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Button size="sm" variant="primary" onClick={() => setScanMode('fayda')}>
                <QrCode className="w-4 h-4" />
                {t('scanFayda')}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setScanMode('passport')}>
                <BookOpen className="w-4 h-4" />
                {t('scanPassport')}
              </Button>
            </div>
          </div>

          <form onSubmit={handleLookup} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              className="input input-bordered flex-1"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="PASS-XXXXXX, Phone, Full Name, or FIN / Passport #"
              required
            />
            <Button type="submit" loading={loading}>
              <Search className="w-4 h-4" aria-hidden="true" />
              <span>{t('checkPass')}</span>
            </Button>
          </form>

          <div className="flex flex-wrap gap-2 text-[11px] text-base-content/70">
            <span className="badge badge-xs badge-success">GREEN = Valid Stay</span>
            <span className="badge badge-xs badge-warning">YELLOW = Pending / Expiring Soon</span>
            <span className="badge badge-xs badge-error">RED = Expired / Denied / Invalid</span>
          </div>

          {notFoundError && !result && (
            <div role="alert" className="alert alert-error py-2.5 text-sm">
              <span>{notFoundError}</span>
            </div>
          )}
        </div>
      </div>

      <StayValidityCard data={result} />

      <IdCaptureModal
        open={Boolean(scanMode)}
        initialMode={scanMode || 'fayda'}
        onClose={() => setScanMode(null)}
        onCaptured={handleScanned}
      />
    </div>
  );
}
