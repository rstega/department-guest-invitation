import { useEffect, useState } from 'react';
import api from '../services/api';
import StatusBadge from '../components/StatusBadge';

export default function GatekeeperDashboard() {
  const [invitations, setInvitations] = useState([]);
  const [selectedDept, setSelectedDept] = useState('ALL');
  const [feedbackMap, setFeedbackMap] = useState({});
  const [checkinInput, setCheckinInput] = useState('');
  const [checkinResult, setCheckinResult] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadInvitations = async () => {
    try {
      const res = await api.get('/invitations');
      setInvitations(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load invitations');
    }
  };

  useEffect(() => {
    loadInvitations();
  }, []);

  const handleDecision = async (id, action) => {
    setError('');
    setMessage('');
    const note = (feedbackMap[id] || '').trim();

    if (action === 'send_back' && !note) {
      setError('Please enter a feedback note before sending back an invitation.');
      return;
    }

    try {
      const res = await api.patch(`/invitations/${id}/decision`, {
        action,
        feedback: note,
      });
      setMessage(`Invitation updated: ${res.data.status.toUpperCase()}`);
      loadInvitations();
    } catch (err) {
      setError(err.response?.data?.message || 'Decision failed');
    }
  };

  const handleCheckIn = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setCheckinResult(null);

    try {
      const trimmed = checkinInput.trim();
      const isToken = trimmed.toUpperCase().startsWith('PASS-');
      const payload = isToken ? { passToken: trimmed } : { phoneNumber: trimmed };
      const res = await api.post('/invitations/check-in', payload);
      setCheckinResult(res.data);
      setCheckinInput('');
      loadInvitations();
    } catch (err) {
      setError(err.response?.data?.message || 'Check-in denied');
    }
  };

  // Distinct departments present in the invitation queue
  const deptOptions = Array.from(
    new Map(
      invitations
        .filter((inv) => inv.departmentId?._id)
        .map((inv) => [inv.departmentId._id, inv.departmentId])
    ).values()
  );

  const visibleInvitations =
    selectedDept === 'ALL'
      ? invitations
      : invitations.filter((inv) => inv.departmentId?._id === selectedDept);

  return (
    <div>
      {message && <div className="success-msg">{message}</div>}
      {error && <div className="error-msg">{error}</div>}

      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <h2 style={{ marginTop: 0 }}>Gate Arrival Check-In (Verify Pass &amp; Inviting Department)</h2>
        <form onSubmit={handleCheckIn} style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <input
            style={{ flex: 1, minWidth: '240px' }}
            value={checkinInput}
            onChange={(e) => setCheckinInput(e.target.value)}
            placeholder="Scan or enter PASS-XXXXXX or guest phone number"
            required
          />
          <button type="submit" className="success">
            Verify &amp; Check In Guest
          </button>
        </form>

        {checkinResult && (
          <div className="success-msg" style={{ marginTop: '0.85rem' }}>
            <div style={{ fontSize: '1.02rem', fontWeight: 700 }}>{checkinResult.message}</div>
            {checkinResult.department && (
              <div style={{ marginTop: '0.25rem' }}>
                <strong>Allowed Department:</strong> {checkinResult.department.name} (
                {checkinResult.department.code})
                {[checkinResult.department.building, checkinResult.department.floor].filter(Boolean)
                  .length > 0 &&
                  ` • Location: ${[
                    checkinResult.department.building,
                    checkinResult.department.floor,
                  ]
                    .filter(Boolean)
                    .join(', ')}`}
                {checkinResult.purpose ? ` • Purpose: ${checkinResult.purpose}` : ''}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem',
            marginBottom: '1rem',
          }}
        >
          <h2 style={{ margin: 0 }}>All Department Invitations ({visibleInvitations.length})</h2>
          <div style={{ minWidth: '220px' }}>
            <select value={selectedDept} onChange={(e) => setSelectedDept(e.target.value)}>
              <option value="ALL">All Departments ({invitations.length})</option>
              {deptOptions.map((d) => (
                <option key={d._id} value={d._id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>
        </div>

        {visibleInvitations.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>No invitations in queue.</p>
        ) : (
          visibleInvitations.map((inv) => {
            const dept = inv.departmentId;
            return (
              <div key={inv._id} className="inv-card">
                <div className="inv-header">
                  <div>
                    <div
                      style={{
                        display: 'inline-block',
                        background: '#dbeafe',
                        color: '#1e40af',
                        padding: '0.2rem 0.6rem',
                        borderRadius: '6px',
                        fontWeight: 700,
                        fontSize: '0.85rem',
                        marginBottom: '0.35rem',
                      }}
                    >
                      Inviting Dept: {dept?.name || 'Department'} ({dept?.code || 'DEPT'})
                      {[dept?.building, dept?.floor].filter(Boolean).length > 0 &&
                        ` • ${[dept.building, dept.floor].filter(Boolean).join(', ')}`}
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '1rem' }}>
                      {inv.groupName || inv.purpose}
                    </div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
                      Purpose: {inv.purpose} • Invited by: {inv.createdBy?.fullName || 'Dept Lead'} (
                      {inv.hostPhoneNumber}) • Date: {new Date(inv.scheduledDate).toLocaleString()}
                    </div>
                  </div>
                  <StatusBadge status={inv.status} />
                </div>

                {(inv.guests || []).map((g) => (
                  <div key={g._id} className="guest-row">
                    <div>
                      <strong>{g.fullName}</strong> • {g.phoneNumber}
                      {g.idNumber ? ` • ID: ${g.idNumber}` : ''}
                    </div>
                    <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                      {g.passToken && <span className="token-badge">{g.passToken}</span>}
                      <span className={`checkin-tag ${g.checkedIn ? 'checkin-yes' : 'checkin-no'}`}>
                        {g.checkedIn ? 'Checked In' : 'Not Arrived'}
                      </span>
                    </div>
                  </div>
                ))}

                {inv.gatekeeperFeedback && (
                  <div className="feedback-box">
                    <strong>Note:</strong> {inv.gatekeeperFeedback}
                  </div>
                )}

                <div style={{ marginTop: '0.75rem' }}>
                  <input
                    value={feedbackMap[inv._id] || ''}
                    onChange={(e) =>
                      setFeedbackMap((prev) => ({ ...prev, [inv._id]: e.target.value }))
                    }
                    placeholder="Feedback note (required for Send Back, optional for Approve/Reject)"
                  />
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                    <button
                      type="button"
                      className="success"
                      onClick={() => handleDecision(inv._id, 'approve')}
                    >
                      Approve &amp; Issue Pass
                    </button>
                    <button
                      type="button"
                      className="warn"
                      onClick={() => handleDecision(inv._id, 'send_back')}
                    >
                      Send Back to Dept
                    </button>
                    <button
                      type="button"
                      className="danger"
                      onClick={() => handleDecision(inv._id, 'reject')}
                    >
                      Reject
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}