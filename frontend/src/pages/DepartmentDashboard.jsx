// src/pages/DepartmentDashboard.jsx
import { useEffect, useState } from 'react';
import api from '../services/api';
import StatusBadge from '../components/StatusBadge';

export default function DepartmentDashboard() {
  const [invitations, setInvitations] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [purpose, setPurpose] = useState('');
  const [scheduledDate, setScheduledDate] = useState('');
  const [groupName, setGroupName] = useState('');
  const [guests, setGuests] = useState([{ fullName: '', phoneNumber: '', idNumber: '' }]);
  const [error, setError] = useState('');

  const loadInvitations = async () => {
    try {
      const res = await api.get('/invitations');
      setInvitations(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load invitations');
    }
  };

  useEffect(() => {
    loadInvitations();
  }, []);

  const updateGuest = (index, field, value) => {
    setGuests((prev) => prev.map((g, i) => (i === index ? { ...g, [field]: value } : g)));
  };

  const addGuestRow = () => setGuests((prev) => [...prev, { fullName: '', phoneNumber: '', idNumber: '' }]);
  const removeGuestRow = (index) => setGuests((prev) => prev.filter((_, i) => i !== index));

  const startResubmit = (inv) => {
    const rawDate = inv.scheduledDate || inv.visitDate || '';
    setEditingId(inv._id);
    setPurpose(inv.purpose);
    setScheduledDate(rawDate ? rawDate.slice(0, 16) : '');
    setGroupName(inv.groupName || '');
    setGuests(
      inv.guests?.length
        ? inv.guests.map((g) => ({ fullName: g.fullName, phoneNumber: g.phoneNumber, idNumber: g.idNumber || '' }))
        : [{ fullName: '', phoneNumber: '', idNumber: '' }]
    );
  };

  const resetForm = () => {
    setEditingId(null);
    setPurpose('');
    setScheduledDate('');
    setGroupName('');
    setGuests([{ fullName: '', phoneNumber: '', idNumber: '' }]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const payload = {
      invitationType: guests.length > 1 ? 'group' : 'single',
      groupName: guests.length > 1 ? groupName : '',
      purpose,
      scheduledDate,
      guests,
    };

    try {
      if (editingId) {
        await api.put(`/invitations/${editingId}/resubmit`, payload);
      } else {
        await api.post('/invitations', payload);
      }
      resetForm();
      loadInvitations();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save invitation');
    }
  };

  return (
    <div className="grid-2">
      <div className="card">
        <h2>{editingId ? 'Edit & Resubmit Invitation' : 'New Guest / Group Invitation'}</h2>
        {error && <div className="error-msg">{error}</div>}

        <form onSubmit={handleSubmit}>
          <label>Purpose of Visit</label>
          <input value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="e.g. Technical inspection" required />

          <label>Visit Date &amp; Time</label>
          <input type="datetime-local" value={scheduledDate} onChange={(e) => setScheduledDate(e.target.value)} required />

          {guests.length > 1 && (
            <>
              <label>Group / Delegation Name</label>
              <input value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="e.g. Vendor Audit Team" />
            </>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '0.5rem 0' }}>
            <strong>Guests ({guests.length})</strong>
            <button type="button" className="secondary" onClick={addGuestRow}>+ Add Guest</button>
          </div>

          {guests.map((guest, idx) => (
            <div key={idx} style={{ padding: '0.75rem', border: '1px solid var(--border)', borderRadius: '8px', marginBottom: '0.75rem' }}>
              <input
                placeholder="Guest Full Name"
                value={guest.fullName}
                onChange={(e) => updateGuest(idx, 'fullName', e.target.value)}
                required
              />
              <input
                placeholder="Guest Phone (+2519...)"
                value={guest.phoneNumber}
                onChange={(e) => updateGuest(idx, 'phoneNumber', e.target.value)}
                required
              />
              <input
                placeholder="ID / Badge Number (optional)"
                value={guest.idNumber}
                onChange={(e) => updateGuest(idx, 'idNumber', e.target.value)}
                style={{ marginBottom: guests.length > 1 ? '0.5rem' : 0 }}
              />
              {guests.length > 1 && (
                <button type="button" className="danger" onClick={() => removeGuestRow(idx)}>Remove</button>
              )}
            </div>
          ))}

          <div className="row-actions">
            <button type="submit">{editingId ? 'Resubmit to Gatekeeper' : 'Submit Invitation'}</button>
            {editingId && <button type="button" className="secondary" onClick={resetForm}>Cancel</button>}
          </div>
        </form>
      </div>

      <div>
        <h2>Department Invitations ({invitations.length})</h2>
        {invitations.length === 0 && <div className="card">No invitations created yet.</div>}

        {invitations.map((inv) => (
          <div key={inv._id} className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>{inv.groupName || inv.purpose}</strong>
              <StatusBadge status={inv.status} />
            </div>
            <p style={{ color: 'var(--muted)', fontSize: '0.88rem', margin: '0.35rem 0' }}>
              Purpose: {inv.purpose} &bull; {new Date(inv.scheduledDate || inv.visitDate).toLocaleString()}
            </p>

            {inv.gatekeeperFeedback && (
              <div className="feedback-box">
                <strong>Gatekeeper Note:</strong> {inv.gatekeeperFeedback}
              </div>
            )}

            {inv.guests?.map((g) => (
              <div key={g._id} className="guest-chip">
                <span>{g.fullName} ({g.phoneNumber})</span>
                <span>
                  {g.passToken ? `Pass: ${g.passToken}` : 'Awaiting pass'}
                  {g.checkedIn ? ' • Checked In' : ''}
                </span>
              </div>
            ))}

            {inv.status === 'sent_back' && (
              <div className="row-actions">
                <button className="warning" onClick={() => startResubmit(inv)}>Edit &amp; Resubmit</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}