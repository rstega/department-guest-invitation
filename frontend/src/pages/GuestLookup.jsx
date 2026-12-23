import { useState } from 'react';
import { Building2, Calendar, CheckCircle2, MapPin, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import api from '../services/api';
import { toUserMessage } from '../lib/errors';
import Button from '../components/Button';
import StatusBadge from '../components/StatusBadge';

export default function GuestLookup() {
  const [query, setQuery] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLookup = async (e) => {
    e.preventDefault();
    setError('');
    setResult(null);
    setLoading(true);
    try {
      const trimmed = query.trim().toUpperCase();
      const res = await api.get('/invitations/lookup', { params: { passToken: trimmed } });
      setResult(res.data);
    } catch (err) {
      setError(toUserMessage(err, 'Pass not found'));
    } finally {
      setLoading(false);
    }
  };

  const dept = result?.invitation?.departmentId;

  return (
    <div className="max-w-xl mx-auto">
      <div className="card bg-base-100 border border-base-300 shadow-sm">
        <div className="card-body p-6 gap-4">
          <div>
            <h2 className="text-xl font-bold">Visitor Pass Status Lookup</h2>
            <p className="text-sm text-base-content/70 mt-1">
              Enter your issued <code className="font-mono font-semibold">PASS-XXXXXX</code> code to check premise entry clearance and destination department.
            </p>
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
              <span>Check Pass</span>
            </Button>
          </form>

          {error && (
            <div role="alert" className="alert alert-error py-2.5 text-sm">
              <span>{error}</span>
            </div>
          )}

          {result?.guest && (
            <div className="rounded-xl border border-base-300 bg-base-200/60 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 font-bold">
                  {result.welcome ? (
                    <ShieldCheck className="w-5 h-5 text-success" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="w-5 h-5 text-warning" aria-hidden="true" />
                  )}
                  <span>{result.headline}</span>
                </div>
                <StatusBadge status={result.invitation?.status || 'pending'} />
              </div>

              <div className="text-sm space-y-1.5">
                <div>
                  <span className="text-base-content/60">Visitor:</span>{' '}
                  <strong>{result.guest.fullName}</strong>{' '}
                  <span className="badge badge-primary badge-soft font-mono font-bold ml-1">
                    {result.guest.passToken}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                  <span>
                    <strong>Department:</strong>{' '}
                    {dept?.name ? `${dept.name} (${dept.code})` : 'Assigned Department'}
                  </span>
                </div>

                {[dept?.building, dept?.floor].filter(Boolean).length > 0 && (
                  <div className="flex items-center gap-1.5 text-base-content/80">
                    <MapPin className="w-4 h-4 text-base-content/50 shrink-0" aria-hidden="true" />
                    <span>{[dept.building, dept.floor].filter(Boolean).join(' • ')}</span>
                  </div>
                )}

                {result.invitation?.scheduledDate && (
                  <div className="flex items-center gap-1.5 text-base-content/80">
                    <Calendar className="w-4 h-4 text-base-content/50 shrink-0" aria-hidden="true" />
                    <span>{new Date(result.invitation.scheduledDate).toLocaleString()}</span>
                  </div>
                )}

                <div className="flex items-center gap-1.5 text-base-content/80">
                  <CheckCircle2 className="w-4 h-4 text-base-content/50 shrink-0" aria-hidden="true" />
                  <span>
                    <strong>Gate Check-In:</strong>{' '}
                    {result.guest.checkedIn ? 'Checked In' : 'Not Yet Checked In'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
