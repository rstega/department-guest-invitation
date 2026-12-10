// src/pages/GatekeeperDashboard.jsx
import { useEffect, useState } from 'react';
import api from '../services/api';
import StatusBadge from '../components/StatusBadge';

export default function GatekeeperDashboard() {
  const [invitations, setInvitations] = useState([]);
  const [notes, setNotes] = useState({});
  const [checkQuery, setCheckQuery] = useState('');
  const [checkResult, setCheckResult] = useState('');
  const [error, setError] = useState('');

  const loadAll = async () => {
    try {
      const res = await api.get('/invitations');
      setInvitations(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load queue');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleDecision = async (id, action) => {
    setError('');
    try {
      await api.patch(`/invitations/${id}/decision`, {
        action,
        feedback: notes[id] || '',
      });
      loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Action failed');
    }
  };

  const handleCheckIn = async (e) => {
    e.preventDefault();
    setCheckResult('');
    setError('');
    try {
      const isToken = checkQuery.trim().toUpperCase().startsWith('PASS-');
      const payload = isToken ? { passToken: checkQuery.trim() } : { phoneNumber: checkQuery.trim() };
      const res = await api.post('/invitations/check-in', payload);
      setCheckResult(res.data.message || 'Guest checked in!');
      setCheckQuery('');
      loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Check-in failed');
    }
  };

  return (
    <div className="grid-2">
      <div className="card">
        <h2>Gate Arrival Check-In</h2>
        <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>
          Enter an approved guest&apos;s phone number or <code>PASS-...</code> code upon arrival.
        </p>

        {checkResult && <div className="success-msg">{checkResult}</div>}

        <form onSubmit={handleCheckIn}>
          <label>Guest Phone Number or Pass Token</label>
          <input
            value={checkQuery}
            onChange={(e) => setCheckQuery(e.target.value)}
            placeholder="+2519... or PASS-XXXX"
            required
          />
          <button type="submit" className="success" style={{ width: '100%' }}>Verify &amp; Check In Guest</button>
        </form>
      </div>

      <div>
        <h2>All Department Invitations ({invitations.length})</h2>
        {error && <div className="error-msg">{error}</div>}
        {invitations.length === 0 && <div className="card">No invitations submitted yet.</div>}

        {invitations.map((inv) => (
          <div key={inv._id} className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>
                [{inv.department?.code || 'DEPT'}] {inv.groupName || inv.purpose}
              </strong>
              <StatusBadge status={inv.status} />
            </div>
            <p style={{ color: 'var(--muted)', fontSize: '0.88rem', margin: '0.35rem 0' }}>
              Host: {inv.createdBy?.fullName} &bull; {new Date(inv.scheduledDate || inv.visitDate).toLocaleString()}
            </p>

            {inv.guests?.map((g) => (
              <div key={g._id} className="guest-chip">
                <span>{g.fullName} ({g.phoneNumber})</span>
                <span>
                  {g.passToken ? g.passToken : 'Pending'}
                  {g.checkedIn ? ' • Arrived' : ''}
                </span>
              </div>
            ))}

            {inv.status === 'pending' && (
              <div style={{ marginTop: '0.85rem' }}>
                <input
                  placeholder="Feedback note (required if sending back or rejecting)"
                  value={notes[inv._id] || ''}
                  onChange={(e) => setNotes({ ...notes, [inv._id]: e.target.value })}
                />
                <div className="row-actions">
                  <button className="success" onClick={() => handleDecision(inv._id, 'approve')}>Approve &amp; Issue Pass</button>
                  <button className="warning" onClick={() => handleDecision(inv._id, 'send_back')}>Send Back</button>
                  <button className="danger" onClick={() => handleDecision(inv._id, 'reject')}>Reject</button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}