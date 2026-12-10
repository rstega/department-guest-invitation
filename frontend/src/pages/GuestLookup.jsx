import { useState } from 'react';
import api from '../services/api';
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
      const trimmed = query.trim();
      const isToken = trimmed.toUpperCase().startsWith('PASS-');
      const params = isToken ? { passToken: trimmed } : { phoneNumber: trimmed };
      const res = await api.get('/invitations/lookup', { params });
      setResult(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Pass not found');
    } finally {
      setLoading(false);
    }
  };

  const dept = result?.invitation?.departmentId;

  return (
    <div className="card" style={{ maxWidth: '640px', margin: '0 auto' }}>
      <h2 style={{ marginTop: 0 }}>Guest Pass &amp; Destination Lookup</h2>
      <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>
        Enter your phone number or issued <code>PASS-...</code> code to see your approval status and target department.
      </p>

      <form onSubmit={handleLookup}>
        <label>Phone Number or Pass Code</label>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="+2519... or PASS-XXXXXX"
          required
        />
        <button type="submit" style={{ marginTop: '0.85rem' }} disabled={loading}>
          {loading ? 'Searching...' : 'Look Up Pass'}
        </button>
      </form>

      {error && <div className="error-msg" style={{ marginTop: '0.9rem' }}>{error}</div>}

      {result?.guest && (
        <div className="inv-card" style={{ marginTop: '1rem' }}>
          <div className="inv-header">
            <div>
              <strong>{result.guest.fullName}</strong>
              <div style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
                Phone: {result.guest.phoneNumber}
              </div>
            </div>
            <StatusBadge status={result.invitation?.status || 'pending'} />
          </div>

          <p style={{ margin: '0.65rem 0 0.25rem' }}>
            <strong>Pass Code:</strong>{' '}
            {result.guest.passToken ? (
              <span className="token-badge">{result.guest.passToken}</span>
            ) : (
              'Pending Gatekeeper Approval'
            )}
          </p>
          <p style={{ margin: '0.25rem 0' }}>
            <strong>Destination Department:</strong>{' '}
            {dept?.name ? `${dept.name} (${dept.code})` : 'Assigned Department'}
            {[dept?.building, dept?.floor].filter(Boolean).length > 0 &&
              ` — ${[dept.building, dept.floor].filter(Boolean).join(', ')}`}
          </p>
          {result.invitation?.purpose && (
            <p style={{ margin: '0.25rem 0' }}>
              <strong>Purpose:</strong> {result.invitation.purpose}
            </p>
          )}
          {result.invitation?.scheduledDate && (
            <p style={{ margin: '0.25rem 0' }}>
              <strong>Scheduled Visit:</strong>{' '}
              {new Date(result.invitation.scheduledDate).toLocaleString()}
            </p>
          )}
          <p style={{ margin: '0.25rem 0' }}>
            <strong>Gate Check-In Status:</strong>{' '}
            {result.guest.checkedIn ? 'Checked In' : 'Not Yet Checked In'}
          </p>
        </div>
      )}
    </div>
  );
}