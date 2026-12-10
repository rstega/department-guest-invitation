import { useEffect, useState } from 'react';
import api from '../services/api';
import StatusBadge from '../components/StatusBadge';

const emptyGuest = { fullName: '', phoneNumber: '', idNumber: '' };

export default function DepartmentDashboard() {
  const [invitations, setInvitations] = useState([]);
  const [editingId, setEditingId] = useState(null);

  const [invitationType, setInvitationType] = useState('single');
  const [groupName, setGroupName] = useState('');
  const [purpose, setPurpose] = useState('');
  const [scheduledDate, setScheduledDate] = useState('');
  const [guests, setGuests] = useState([{ ...emptyGuest }]);

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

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

  const resetForm = () => {
    setEditingId(null);
    setInvitationType('single');
    setGroupName('');
    setPurpose('');
    setScheduledDate('');
    setGuests([{ ...emptyGuest }]);
  };

  const handleGuestChange = (index, field, value) => {
    setGuests((prev) => prev.map((g, i) => (i === index ? { ...g, [field]: value } : g)));
  };

  const addGuestRow = () => {
    setInvitationType('group');
    setGuests((prev) => [...prev, { ...emptyGuest }]);
  };

  const removeGuestRow = (index) => {
    setGuests((prev) => {
      const next = prev.filter((_, i) => i !== index);
      if (next.length <= 1) setInvitationType('single');
      return next.length ? next : [{ ...emptyGuest }];
    });
  };

  const startEdit = (inv) => {
    setEditingId(inv._id);
    setInvitationType(inv.guests?.length > 1 ? 'group' : inv.invitationType || 'single');
    setGroupName(inv.groupName || '');
    setPurpose(inv.purpose || '');
    setScheduledDate(inv.scheduledDate ? new Date(inv.scheduledDate).toISOString().slice(0, 16) : '');
    setGuests(
      inv.guests?.length
        ? inv.guests.map((g) => ({
            fullName: g.fullName || '',
            phoneNumber: g.phoneNumber || '',
            idNumber: g.idNumber || '',
          }))
        : [{ ...emptyGuest }]
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');

    const payload = {
      invitationType: guests.length > 1 ? 'group' : invitationType,
      groupName: guests.length > 1 ? groupName : '',
      purpose,
      scheduledDate,
      guests,
    };

    try {
      if (editingId) {
        await api.put(`/invitations/${editingId}/resubmit`, payload);
        setMessage('Invitation updated and resubmitted for Gatekeeper review.');
      } else {
        await api.post('/invitations', payload);
        setMessage('Invitation submitted! Status is now PENDING REVIEW.');
      }
      resetForm();
      loadInvitations();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save invitation');
    }
  };

  return (
    <div className="grid-2">
      <div className="card">
        <h2 style={{ marginTop: 0 }}>
          {editingId ? 'Edit & Resubmit Invitation' : 'Create Guest / Group Invitation'}
        </h2>

        {message && <div className="success-msg">{message}</div>}
        {error && <div className="error-msg">{error}</div>}

        <form onSubmit={handleSubmit}>
          <label>Visitor Type</label>
          <select
            value={guests.length > 1 ? 'group' : invitationType}
            onChange={(e) => {
              const val = e.target.value;
              setInvitationType(val);
              if (val === 'group' && guests.length === 1) {
                setGuests([{ ...emptyGuest }, { ...emptyGuest }]);
              }
            }}
          >
            <option value="single">Single Guest</option>
            <option value="group">Group Delegation</option>
          </select>

          {(invitationType === 'group' || guests.length > 1) && (
            <>
              <label>Delegation / Group Name</label>
              <input
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="e.g. Supplier Audit Team"
                required
              />
            </>
          )}

          <label>Purpose of Visit</label>
          <input
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            placeholder="e.g. Technical inspection & briefing"
            required
          />

          <label>Scheduled Date &amp; Time</label>
          <input
            type="datetime-local"
            value={scheduledDate}
            onChange={(e) => setScheduledDate(e.target.value)}
            required
          />

          <h3 style={{ marginTop: '1.1rem', marginBottom: '0.25rem' }}>Guest Roster ({guests.length})</h3>
          {guests.map((g, idx) => (
            <div key={idx} className="inv-card" style={{ padding: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>Guest #{idx + 1}</strong>
                {guests.length > 1 && (
                  <button type="button" className="danger" onClick={() => removeGuestRow(idx)}>
                    Remove
                  </button>
                )}
              </div>

              <label>Full Name</label>
              <input
                value={g.fullName}
                onChange={(e) => handleGuestChange(idx, 'fullName', e.target.value)}
                placeholder="Guest full name"
                required
              />

              <label>Phone Number</label>
              <input
                value={g.phoneNumber}
                onChange={(e) => handleGuestChange(idx, 'phoneNumber', e.target.value)}
                placeholder="+2519..."
                required
              />

              <label>ID / Passport Number (Optional)</label>
              <input
                value={g.idNumber}
                onChange={(e) => handleGuestChange(idx, 'idNumber', e.target.value)}
                placeholder="ID number"
              />
            </div>
          ))}

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
            <button type="button" className="secondary" onClick={addGuestRow}>
              + Add Another Guest
            </button>
            <button type="submit">
              {editingId ? 'Resubmit Invitation' : 'Submit Invitation'}
            </button>
            {editingId && (
              <button type="button" className="secondary" onClick={resetForm}>
                Cancel Edit
              </button>
            )}
          </div>
        </form>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Department Invitations ({invitations.length})</h2>
        {invitations.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>No invitations submitted yet.</p>
        ) : (
          invitations.map((inv) => (
            <div key={inv._id} className="inv-card">
              <div className="inv-header">
                <div>
                  <strong>{inv.groupName ? `${inv.groupName} — ` : ''}{inv.purpose}</strong>
                  <div style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
                    Dept: {inv.departmentId?.name || 'Department'} • Scheduled:{' '}
                    {new Date(inv.scheduledDate).toLocaleString()}
                  </div>
                </div>
                <StatusBadge status={inv.status} />
              </div>

              {inv.gatekeeperFeedback && (
                <div className="feedback-box">
                  <strong>Gatekeeper Note:</strong> {inv.gatekeeperFeedback}
                </div>
              )}

              {(inv.guests || []).map((g) => (
                <div key={g._id} className="guest-row">
                  <div>
                    <strong>{g.fullName}</strong> ({g.phoneNumber})
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                    {g.passToken && <span className="token-badge">{g.passToken}</span>}
                    <span className={`checkin-tag ${g.checkedIn ? 'checkin-yes' : 'checkin-no'}`}>
                      {g.checkedIn ? 'Arrived' : 'Waiting'}
                    </span>
                  </div>
                </div>
              ))}

              {inv.status === 'sent_back' && (
                <div style={{ marginTop: '0.75rem' }}>
                  <button type="button" className="warn" onClick={() => startEdit(inv)}>
                    Edit &amp; Resubmit
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}