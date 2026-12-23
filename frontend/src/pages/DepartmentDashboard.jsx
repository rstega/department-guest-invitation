import { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Trash2,
  User,
  Users,
  XCircle,
} from 'lucide-react';
import api from '../services/api';
import { hasPermission } from '../lib/authClient';
import { COMMON_VISIT_PURPOSES, useI18n } from '../lib/i18nContext';
import { toUserMessage } from '../lib/errors';
import StatusBadge from '../components/StatusBadge';
import Button from '../components/Button';
import IdCaptureModal from '../components/scanners/IdCaptureModal';

const emptyGuest = {
  fullName: '',
  phoneNumber: '',
  telegramChatId: '',
  idType: 'manual',
  idNumber: '',
  dateOfBirth: '',
  sex: '',
  nationality: '',
  expiryDate: '',
  photoDataUrl: '',
  rawCredential: '',
};

export default function DepartmentDashboard({ permissions }) {
  const { lang, t } = useI18n();
  const [invitations, setInvitations] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [editingId, setEditingId] = useState(null);
  const [invitationType, setInvitationType] = useState('single');
  const [groupName, setGroupName] = useState('');
  const [purpose, setPurpose] = useState('');
  const [scheduledDate, setScheduledDate] = useState(() =>
    new Date(Date.now() + 30 * 60000).toISOString().slice(0, 16)
  );
  const [stayHours, setStayHours] = useState(12);
  const [guests, setGuests] = useState([{ ...emptyGuest }]);

  const [submitting, setSubmitting] = useState(false);
  const [decidingId, setDecidingId] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [scanTarget, setScanTarget] = useState(null); // { index, mode }

  const canCreate = hasPermission(permissions, 'invitation', 'create');
  const canApproveDoor = hasPermission(permissions, 'invitation', 'approve');
  const canRejectDoor = hasPermission(permissions, 'invitation', 'reject');

  const loadInvitations = useCallback(async () => {
    setLoadingList(true);
    setLoadError('');
    try {
      const res = await api.get('/invitations');
      setInvitations(res.data);
    } catch (err) {
      setLoadError(toUserMessage(err, 'Failed to load department invitations.'));
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api
      .get('/invitations')
      .then((res) => {
        if (!active) return;
        setInvitations(res.data);
        setLoadError('');
      })
      .catch((err) => {
        if (active) setLoadError(toUserMessage(err, 'Failed to load department invitations.'));
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setInvitationType('single');
    setGroupName('');
    setPurpose('');
    setScheduledDate(new Date(Date.now() + 30 * 60000).toISOString().slice(0, 16));
    setGuests([{ ...emptyGuest }]);
  };

  const handleGuestChange = (index, field, value) => {
    setGuests((prev) => prev.map((g, i) => (i === index ? { ...g, [field]: value } : g)));
  };

  const applyScannedGuest = (index, scanned) => {
    setGuests((prev) =>
      prev.map((g, i) =>
        i === index
          ? {
              ...g,
              fullName: scanned.fullName || g.fullName,
              idType: scanned.idType || 'manual',
              idNumber: scanned.idNumber || g.idNumber,
              dateOfBirth: scanned.dateOfBirth || '',
              sex: scanned.sex || '',
              nationality: scanned.nationality || '',
              expiryDate: scanned.expiryDate || '',
              photoDataUrl: scanned.photoDataUrl || g.photoDataUrl,
              rawCredential: scanned.rawCredential || '',
            }
          : g
      )
    );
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
    setMessage('');
    setError('');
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
            idType: g.idType || 'manual',
            idNumber: g.idNumber || '',
            dateOfBirth: g.dateOfBirth || '',
            sex: g.sex || '',
            nationality: g.nationality || '',
            expiryDate: g.expiryDate || '',
            photoDataUrl: g.photoDataUrl || '',
            rawCredential: '',
          }))
        : [{ ...emptyGuest }]
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    setSubmitting(true);

    const payload = {
      invitationType: guests.length > 1 ? 'group' : invitationType,
      groupName: guests.length > 1 ? groupName : '',
      purpose,
      scheduledDate,
      stayHours,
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
      await loadInvitations();
    } catch (err) {
      setError(toUserMessage(err, 'Could not save invitation.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDoorDecision = async (invId, action) => {
    setMessage('');
    setError('');
    setDecidingId(invId);
    try {
      const res = await api.patch(`/invitations/${invId}/decision`, {
        action,
        feedback:
          action === 'approve'
            ? 'Approved by host department for premise entry.'
            : 'Entry declined by host department.',
      });
      setMessage(
        action === 'approve'
          ? `Approved door request. Pass issued: ${res.data.guests?.[0]?.passToken || 'PASS'}`
          : 'Door entry request declined.'
      );
      await loadInvitations();
    } catch (err) {
      setError(toUserMessage(err, 'Failed to process door entry request.'));
    } finally {
      setDecidingId(null);
    }
  };

  const doorRequests = invitations.filter(
    (inv) => inv.source === 'door_request' && inv.status === 'pending'
  );
  const regularInvitations = invitations.filter(
    (inv) => !(inv.source === 'door_request' && inv.status === 'pending')
  );

  return (
    <div className="space-y-6">
      {message && (
        <div role="status" className="alert alert-success text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="alert alert-error text-sm">
          <span>{error}</span>
        </div>
      )}

      {/* Highlighted Incoming Door Entry Requests */}
      {doorRequests.length > 0 && (
        <section aria-label="Incoming door entry requests" className="card bg-warning/10 border border-warning/40 shadow-sm">
          <div className="card-body p-5 gap-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Users className="w-5 h-5 text-warning" aria-hidden="true" />
                <span>Visitors Waiting at Door ({doorRequests.length})</span>
              </h2>
              <span className="badge badge-warning font-semibold">Action Required</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {doorRequests.map((inv) => {
                const g = inv.guests?.[0];
                return (
                  <div key={inv._id} className="rounded-xl bg-base-100 border border-base-300 p-4 space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="w-14 h-16 rounded-lg bg-base-200 border border-base-300 overflow-hidden shrink-0 flex items-center justify-center">
                        {g?.photoDataUrl ? (
                          <img src={g.photoDataUrl} alt={g.fullName} className="w-full h-full object-cover" />
                        ) : (
                          <User className="w-6 h-6 text-base-content/40" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold truncate">{g?.fullName || 'Walk-in Visitor'}</div>
                        <div className="text-xs font-mono text-base-content/70">
                          {g?.idType ? `${g.idType.toUpperCase()}: ` : ''}
                          {g?.idNumber || g?.phoneNumber || 'No ID'}
                        </div>
                        <div className="text-xs text-base-content/80 mt-1">{inv.purpose}</div>
                        <div className="text-[11px] text-base-content/60 mt-0.5">
                          Requested by {inv.createdByName || 'Gate Security'}
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-2 justify-end">
                      {canRejectDoor && (
                        <Button
                          size="sm"
                          variant="error"
                          loading={decidingId === inv._id}
                          onClick={() => handleDoorDecision(inv._id, 'reject')}
                        >
                          <XCircle className="w-4 h-4" />
                          Deny
                        </Button>
                      )}
                      {canApproveDoor && (
                        <Button
                          size="sm"
                          variant="success"
                          loading={decidingId === inv._id}
                          onClick={() => handleDoorDecision(inv._id, 'approve')}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Welcome / Allow
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Create / Resubmit Invitation */}
        {canCreate && (
          <section className="card bg-base-100 border border-base-300 shadow-sm lg:col-span-5">
            <div className="card-body p-5 sm:p-6 gap-4">
              <h2 className="text-lg font-bold">
                {editingId ? 'Edit & Resubmit Invitation' : 'Request Visitor Entry'}
              </h2>

              <form onSubmit={handleSubmit} className="space-y-3">
                <label className="form-control w-full">
                  <span className="label-text font-semibold text-sm mb-1">Visitor Type</span>
                  <select
                    className="select select-bordered w-full"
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
                </label>

                {(invitationType === 'group' || guests.length > 1) && (
                  <label className="form-control w-full">
                    <span className="label-text font-semibold text-sm mb-1">Group / Delegation Name</span>
                    <input
                      className="input input-bordered w-full"
                      value={groupName}
                      onChange={(e) => setGroupName(e.target.value)}
                      placeholder="e.g. Supplier Audit Team"
                      required
                    />
                  </label>
                )}

                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-base-content/70 block">
                    {t('quickPurposes')}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {COMMON_VISIT_PURPOSES.map((item) => {
                      const label = lang === 'am' ? item.am : item.en;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setPurpose(label)}
                          className={`btn btn-xs rounded-full ${
                            purpose === label ? 'btn-primary' : 'btn-outline border-base-300'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="form-control w-full">
                  <span className="label-text font-semibold text-sm mb-1">{t('purposeOfVisit')}</span>
                  <input
                    className="input input-bordered w-full"
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    placeholder="e.g. Official Meeting"
                    required
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="form-control w-full">
                    <span className="label-text font-semibold text-sm mb-1">Scheduled Date &amp; Time</span>
                    <input
                      type="datetime-local"
                      className="input input-bordered w-full"
                      value={scheduledDate}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      required
                    />
                  </label>
                  <label className="form-control w-full">
                    <span className="label-text font-semibold text-sm mb-1">Stay Valid For</span>
                    <select
                      className="select select-bordered w-full"
                      value={stayHours}
                      onChange={(e) => setStayHours(Number(e.target.value))}
                    >
                      <option value={4}>4 hours</option>
                      <option value={8}>8 hours</option>
                      <option value={12}>12 hours</option>
                      <option value={24}>24 hours</option>
                      <option value={168}>7 days</option>
                    </select>
                  </label>
                </div>

                <div className="pt-2 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">Guest Roster ({guests.length})</span>
                    <Button size="xs" variant="outline" onClick={addGuestRow}>
                      <Plus className="w-3.5 h-3.5" />
                      Add Guest
                    </Button>
                  </div>

                  {guests.map((g, idx) => (
                    <div key={idx} className="rounded-xl border border-base-300 bg-base-200/50 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-semibold text-sm">Guest #{idx + 1}</span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            className="btn btn-xs btn-outline btn-primary gap-1"
                            onClick={() => setScanTarget({ index: idx, mode: 'fayda' })}
                          >
                            <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                            Fayda QR
                          </button>
                          <button
                            type="button"
                            className="btn btn-xs btn-outline btn-secondary gap-1"
                            onClick={() => setScanTarget({ index: idx, mode: 'passport' })}
                          >
                            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                            Passport
                          </button>
                          {guests.length > 1 && (
                            <button
                              type="button"
                              aria-label={`Remove guest ${idx + 1}`}
                              className="btn btn-xs btn-ghost text-error"
                              onClick={() => removeGuestRow(idx)}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {g.photoDataUrl && (
                        <div className="flex items-center gap-3 bg-base-100 rounded-lg p-2 border border-base-300">
                          <img
                            src={g.photoDataUrl}
                            alt={g.fullName || 'Captured visitor'}
                            className="w-11 h-14 rounded object-cover"
                          />
                          <div className="text-xs">
                            <div className="font-semibold text-success">Photo &amp; ID captured ({g.idType.toUpperCase()})</div>
                            <div className="font-mono text-base-content/70">
                              {[g.dateOfBirth && `DOB ${g.dateOfBirth}`, g.sex && `Sex ${g.sex}`]
                                .filter(Boolean)
                                .join(' • ')}
                            </div>
                          </div>
                        </div>
                      )}

                      <input
                        className="input input-bordered input-sm w-full"
                        value={g.fullName}
                        onChange={(e) => handleGuestChange(idx, 'fullName', e.target.value)}
                        placeholder="Full Name *"
                        required
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          className="input input-bordered input-sm w-full"
                          value={g.phoneNumber}
                          onChange={(e) => handleGuestChange(idx, 'phoneNumber', e.target.value)}
                          placeholder="Phone (+2519...)"
                        />
                        <input
                          className="input input-bordered input-sm w-full font-mono"
                          value={g.idNumber}
                          onChange={(e) => handleGuestChange(idx, 'idNumber', e.target.value)}
                          placeholder="FIN / Passport / ID #"
                        />
                        <input
                          className="input input-bordered input-sm w-full font-mono"
                          value={g.telegramChatId || ''}
                          onChange={(e) => handleGuestChange(idx, 'telegramChatId', e.target.value)}
                          placeholder="Telegram Chat ID (opt)"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex gap-2 pt-2">
                  {editingId && (
                    <Button variant="ghost" onClick={resetForm}>
                      Cancel Edit
                    </Button>
                  )}
                  <Button type="submit" variant="primary" loading={submitting} className="flex-1">
                    {editingId ? 'Resubmit Invitation' : 'Submit Invitation'}
                  </Button>
                </div>
              </form>
            </div>
          </section>
        )}

        {/* Right: Department Invitations List */}
        <section className={`card bg-base-100 border border-base-300 shadow-sm ${canCreate ? 'lg:col-span-7' : 'lg:col-span-12'}`}>
          <div className="card-body p-5 sm:p-6 gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold">Department Invitations ({regularInvitations.length})</h2>
              <button type="button" className="btn btn-sm btn-ghost gap-1.5" onClick={loadInvitations}>
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                Refresh
              </button>
            </div>

            {loadingList ? (
              <div className="py-12 text-center text-base-content/60 space-y-2">
                <span className="loading loading-spinner loading-md" />
                <p className="text-sm">Loading department invitations…</p>
              </div>
            ) : loadError ? (
              <div role="alert" className="alert alert-error text-sm justify-between">
                <span>{loadError}</span>
                <Button size="sm" variant="ghost" onClick={loadInvitations}>
                  Retry
                </Button>
              </div>
            ) : regularInvitations.length === 0 ? (
              <div className="py-12 text-center text-base-content/60 text-sm border border-dashed border-base-300 rounded-xl">
                No invitations submitted yet for your department.
              </div>
            ) : (
              <div className="space-y-3">
                {regularInvitations.map((inv) => (
                  <div key={inv._id} className="rounded-xl border border-base-300 bg-base-200/40 p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold">
                            {inv.groupName ? `${inv.groupName} — ` : ''}
                            {inv.purpose}
                          </span>
                          {inv.source === 'door_request' && (
                            <span className="badge badge-info badge-sm">Door Request</span>
                          )}
                        </div>
                        <div className="text-xs text-base-content/70 mt-0.5">
                          Scheduled: {new Date(inv.scheduledDate).toLocaleString()}
                        </div>
                      </div>
                      <StatusBadge status={inv.status} />
                    </div>

                    {inv.gatekeeperFeedback && (
                      <div className="alert alert-warning py-2 text-xs">
                        <span>
                          <strong>Gatekeeper Note:</strong> {inv.gatekeeperFeedback}
                        </span>
                      </div>
                    )}

                    <div className="space-y-2">
                      {(inv.guests || []).map((g) => (
                        <div
                          key={g._id}
                          className="flex items-center justify-between gap-3 flex-wrap rounded-lg bg-base-100 border border-base-300 px-3 py-2 text-sm"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {g.photoDataUrl ? (
                              <img
                                src={g.photoDataUrl}
                                alt={g.fullName}
                                className="w-8 h-10 rounded object-cover shrink-0 border border-base-300"
                              />
                            ) : (
                              <div className="w-8 h-10 rounded bg-base-200 flex items-center justify-center shrink-0">
                                <User className="w-4 h-4 text-base-content/40" aria-hidden="true" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="font-semibold truncate">{g.fullName}</div>
                              <div className="text-xs text-base-content/65 font-mono">
                                {[g.phoneNumber, g.idNumber && `${g.idType?.toUpperCase() || 'ID'}: ${g.idNumber}`]
                                  .filter(Boolean)
                                  .join(' • ') || 'No contact/ID'}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {g.passToken && (
                              <span className="badge badge-primary badge-soft font-mono font-bold">
                                {g.passToken}
                              </span>
                            )}
                            <span className={`badge badge-sm ${g.checkedIn ? 'badge-success' : 'badge-ghost'}`}>
                              {g.checkedIn ? 'Arrived' : 'Waiting'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>

                    {inv.status === 'sent_back' && (
                      <div className="flex justify-end">
                        <Button size="sm" variant="warning" onClick={() => startEdit(inv)}>
                          <RotateCcw className="w-4 h-4" />
                          Edit &amp; Resubmit
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      <IdCaptureModal
        open={Boolean(scanTarget)}
        initialMode={scanTarget?.mode || 'fayda'}
        onClose={() => setScanTarget(null)}
        onCaptured={(data) => {
          if (scanTarget) applyScannedGuest(scanTarget.index, data);
        }}
      />
    </div>
  );
}
