// src/pages/GuestPassLookup.jsx
import { useState } from 'react';
import api from '../services/api';
import StatusBadge from '../components/StatusBadge';

export default function GuestPassLookup() {
  const [query, setQuery] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLookup = async (e) => {
    e.preventDefault();
    setError('');
    setResult(null);
    setLoading(true);

    const trimmed = query.trim();
    const params = trimmed.toUpperCase().startsWith('PASS-')
      ? { passToken: trimmed }
      : { phoneNumber: trimmed };

    try {
      const res = await api.get('/invitations/pass', { params });
      setResult(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not find a matching guest pass.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: '540px', margin: '2rem auto' }}>
      <div className="card">
        <h2>Guest Pass Lookup</h2>
        <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>
          Enter a guest phone number or <code>PASS-...</code> token to check approval status and gate check-in.
        </p>

        {error && <div className="error-msg">{error}</div>}

        <form onSubmit={handleLookup}>
          <label>Phone Number or Pass Token</label>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="+2519... or PASS-XXXX"
            required
          />
          <button type="submit" style={{ width: '100%' }} disabled={loading}>
            {loading ? 'Searching...' : 'Check Pass Status'}
          </button>
        </form>

        {result && (
          <div style={{ marginTop: '1.25rem', paddingTop: '1.25rem', borderTop: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>{result.guest?.fullName || 'Guest'}</strong>
              <StatusBadge status={result.invitation?.status || result.status || 'pending'} />
            </div>
            <p style={{ color: 'var(--muted)', fontSize: '0.88rem', margin: '0.4rem 0' }}>
              Department: {result.invitation?.department?.name || result.invitation?.department?.code || 'N/A'}
            </p>
            <p style={{ fontSize: '0.9rem', margin: '0.35rem 0' }}>
              <strong>Pass Token:</strong> {result.guest?.passToken || 'Issued upon approval'}
            </p>
            <p style={{ fontSize: '0.9rem', margin: '0.35rem 0' }}>
              <strong>Check-In Status:</strong> {result.guest?.checkedIn ? 'Checked In' : 'Not Checked In Yet'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}