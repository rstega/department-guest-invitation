import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import api from '../services/api';
import { useI18n } from '../lib/i18nContext';
import { toUserMessage } from '../lib/errors';
import Button from '../components/Button';
import StayValidityCard from '../components/StayValidityCard';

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

  const runLookup = async (raw) => {
    const trimmed = String(raw || '').trim().toUpperCase();
    if (!trimmed) return;
    setNotFoundError('');
    setResult(null);
    setLoading(true);
    try {
      const res = await api.get('/invitations/lookup', { params: { passToken: trimmed } });
      setResult(res.data);
    } catch (err) {
      const msg = toUserMessage(err, 'Pass not found');
      setNotFoundError(msg);
      setResult({
        trafficColor: 'red',
        stayStatus: 'INVALID',
        headline: 'INVALID STAY PASS — NOT FOUND',
        detail: msg,
        guest: { fullName: 'Unrecognized Pass ID', passToken: trimmed },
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
    void runLookup(query);
  };

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <div className="card bg-base-100 border border-base-300 shadow-sm">
        <div className="card-body p-6 gap-4">
          <div>
            <h2 className="text-xl font-bold">{t('lookupTitle')}</h2>
            <p className="text-sm text-base-content/70 mt-1">{t('lookupHint')}</p>
          </div>

          <form onSubmit={handleLookup} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              className="input input-bordered flex-1 font-mono uppercase"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="PASS-XXXXXX"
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
    </div>
  );
}
