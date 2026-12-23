import { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardList,
  Copy,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Shield,
  ShieldCheck,
  User,
  UserPlus,
  XCircle,
} from 'lucide-react';
import api from '../services/api';
import { hasPermission } from '../lib/authClient';
import { COMMON_VISIT_PURPOSES, useI18n } from '../lib/i18nContext';
import { toUserMessage } from '../lib/errors';
import StatusBadge from '../components/StatusBadge';
import Button from '../components/Button';
import VisitorClearanceCard from '../components/VisitorClearanceCard';
import IdCaptureModal from '../components/scanners/IdCaptureModal';
import GuardRosterPanel from '../components/GuardRosterPanel';

const emptyDoorGuest = {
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

export default function GatekeeperDashboard({ permissions, onSwitchToKiosk }) {
  const { lang, t } = useI18n();

  const canVerify = hasPermission(permissions, 'gate', 'verify');
  const canCheckIn = hasPermission(permissions, 'gate', 'checkin');
  const canRequestEntry = hasPermission(permissions, 'gate', 'request_entry');
  const canReviewQueue = hasPermission(permissions, 'invitation', 'read_all');
  const canApprove = hasPermission(permissions, 'invitation', 'approve');
  const canSendBack = hasPermission(permissions, 'invitation', 'send_back');
  const canReject = hasPermission(permissions, 'invitation', 'reject');
  const canManageGuards =
    hasPermission(permissions, 'guard_roster', 'read') ||
    hasPermission(permissions, 'guard_kiosk', 'manage_token');

  const [subTab, setSubTab] = useState(
    canVerify ? 'verify' : canRequestEntry ? 'door_request' : 'queue'
  );

  const [departments, setDepartments] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [loadingQueue, setLoadingQueue] = useState(false);
  const [selectedDept, setSelectedDept] = useState('ALL');
  const [feedbackMap, setFeedbackMap] = useState({});

  // Verify / Check-In
  const [verifyQuery, setVerifyQuery] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [verdict, setVerdict] = useState(null);
  const [checkinBanner, setCheckinBanner] = useState('');
  const [issuedStayPass, setIssuedStayPass] = useState(null);
  const [resendPhone, setResendPhone] = useState('');
  const [resendTg, setResendTg] = useState('');
  const [resendingPass, setResendingPass] = useState(false);

  // Door Request
  const [doorDeptId, setDoorDeptId] = useState('');
  const [doorPurpose, setDoorPurpose] = useState('');
  const [doorStayHours, setDoorStayHours] = useState(12);
  const [doorGuest, setDoorGuest] = useState({ ...emptyDoorGuest });
  const [submittingDoor, setSubmittingDoor] = useState(false);

  const [scanContext, setScanContext] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoadingQueue(true);
    try {
      const requests = [api.get('/departments')];
      if (canReviewQueue) requests.push(api.get('/invitations'));
      const [deptRes, invRes] = await Promise.all(requests);
      setDepartments(deptRes.data || []);
      if (deptRes.data?.length && !doorDeptId) {
        setDoorDeptId(deptRes.data[0]._id);
      }
      if (invRes) {
        setInvitations(invRes.data || []);
      }
    } catch (err) {
      setError(toUserMessage(err, 'Failed to load gate data.'));
    } finally {
      setLoadingQueue(false);
    }
  }, [canReviewQueue, doorDeptId]);

  useEffect(() => {
    let active = true;
    const requests = [api.get('/departments')];
    if (canReviewQueue) requests.push(api.get('/invitations'));
    Promise.all(requests)
      .then(([deptRes, invRes]) => {
        if (!active) return;
        setDepartments(deptRes.data || []);
        if (deptRes.data?.length) {
          setDoorDeptId((prev) => prev || deptRes.data[0]._id);
        }
        if (invRes) setInvitations(invRes.data || []);
      })
      .catch((err) => {
        if (active) setError(toUserMessage(err, 'Failed to load gate data.'));
      })
      .finally(() => {
        if (active) setLoadingQueue(false);
      });
    return () => {
      active = false;
    };
  }, [canReviewQueue]);

  const runVerify = async (payload) => {
    setError('');
    setMessage('');
    setCheckinBanner('');
    setIssuedStayPass(null);
    setVerifying(true);
    try {
      const res = await api.post('/invitations/verify', payload);
      setVerdict(res.data);
    } catch (err) {
      setError(toUserMessage(err, 'Verification failed.'));
      setVerdict(null);
    } finally {
      setVerifying(false);
    }
  };

  const handleManualVerify = (e) => {
    e.preventDefault();
    const raw = verifyQuery.trim();
    if (!raw) return;
    void runVerify({ query: raw });
  };

  const handleConfirmCheckIn = async (guest, currentVerdict) => {
    setError('');
    setMessage('');
    setCheckingIn(true);
    try {
      const res = await api.post('/invitations/check-in', {
        guestId: guest._id,
        scannedPhotoDataUrl: currentVerdict?.scanned?.photoDataUrl || '',
      });
      setCheckinBanner(res.data.message);
      if (res.data.stayPass) {
        setIssuedStayPass({
          guestId: res.data.guest?._id,
          ...res.data.stayPass,
        });
        setResendPhone(res.data.guest?.phoneNumber || '');
        setResendTg(res.data.guest?.telegramChatId || '');
      }
      setVerdict((prev) =>
        prev
          ? {
              ...prev,
              clearance: 'ALREADY_CHECKED_IN',
              trafficColor: 'green',
              stayStatus: 'VALID',
              welcome: false,
              headline: 'VALID STAY — CHECKED IN ON PREMISE',
              guest: res.data.guest,
              invitation: res.data.invitation || prev.invitation,
            }
          : prev
      );
      await loadData();
    } catch (err) {
      setError(toUserMessage(err, 'Check-in failed.'));
    } finally {
      setCheckingIn(false);
    }
  };

  const handleResendStayPass = async (e) => {
    e.preventDefault();
    if (!issuedStayPass?.guestId) return;
    setResendingPass(true);
    setError('');
    try {
      const res = await api.post('/invitations/stay-pass/resend', {
        guestId: issuedStayPass.guestId,
        phoneNumber: resendPhone,
        telegramChatId: resendTg,
      });
      setIssuedStayPass((prev) => (prev ? { ...prev, ...res.data.delivery } : prev));
      setMessage(`Stay ID ${issuedStayPass.passToken} dispatch attempted (SMS: ${res.data.delivery?.sms}, Telegram: ${res.data.delivery?.telegram}).`);
    } catch (err) {
      setError(toUserMessage(err, 'Failed to re-send stay pass.'));
    } finally {
      setResendingPass(false);
    }
  };

  const handleSwitchToDoorRequest = (prefillGuest) => {
    setDoorGuest({
      ...emptyDoorGuest,
      fullName: prefillGuest?.fullName || '',
      phoneNumber: prefillGuest?.phoneNumber || '',
      idType: prefillGuest?.idType || 'manual',
      idNumber: prefillGuest?.idNumber || '',
      dateOfBirth: prefillGuest?.dateOfBirth || '',
      sex: prefillGuest?.sex || '',
      nationality: prefillGuest?.nationality || '',
      expiryDate: prefillGuest?.expiryDate || '',
      photoDataUrl: prefillGuest?.photoDataUrl || '',
    });
    setSubTab('door_request');
  };

  const handleDoorRequestSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setSubmittingDoor(true);
    try {
      const res = await api.post('/invitations/door-request', {
        departmentId: doorDeptId,
        purpose: doorPurpose,
        stayHours: doorStayHours,
        guest: doorGuest,
      });
      const deptName = res.data.departmentId?.name || 'target department';
      const botNote = res.data.botNotification?.sent
        ? ' Bot notification sent to department.'
        : '';
      setMessage(`Door entry request sent to ${deptName}.${botNote}`);
      setDoorPurpose('');
      setDoorGuest({ ...emptyDoorGuest });
      await loadData();
    } catch (err) {
      setError(toUserMessage(err, 'Could not submit door entry request.'));
    } finally {
      setSubmittingDoor(false);
    }
  };

  const handleDecision = async (id, action) => {
    setError('');
    setMessage('');
    const note = (feedbackMap[id] || '').trim();
    if (action === 'send_back' && !note) {
      setError('Please enter a feedback note before sending back an invitation.');
      return;
    }
    try {
      const res = await api.patch(`/invitations/${id}/decision`, { action, feedback: note });
      setMessage(`Invitation updated: ${res.data.status.toUpperCase()}`);
      await loadData();
    } catch (err) {
      setError(toUserMessage(err, 'Decision failed.'));
    }
  };

  const handleModalCaptured = (data) => {
    if (!scanContext) return;
    if (scanContext.target === 'verify') {
      if (data.idType === 'fayda' && data.rawCredential) {
        void runVerify({ faydaQrText: data.rawCredential });
      } else {
        void runVerify({
          idNumber: data.idNumber || '',
          fullName: data.fullName || '',
          scannedProfile: {
            fullName: data.fullName || '',
            idType: data.idType || 'passport',
            idNumber: data.idNumber || '',
            dateOfBirth: data.dateOfBirth || '',
            sex: data.sex || '',
            nationality: data.nationality || '',
            expiryDate: data.expiryDate || '',
            photoDataUrl: data.photoDataUrl || '',
          },
        });
      }
    } else if (scanContext.target === 'door') {
      setDoorGuest((prev) => ({ ...prev, ...data }));
    }
  };

  const visibleInvitations =
    selectedDept === 'ALL'
      ? invitations
      : invitations.filter((inv) => inv.departmentId?._id === selectedDept);

  return (
    <div className="space-y-5">
      {/* Responsive Sub-Tabs */}
      <div
        role="tablist"
        className="flex flex-wrap gap-1.5 bg-base-100 border border-base-300 rounded-2xl p-1.5"
      >
        {canVerify && (
          <button
            type="button"
            role="tab"
            className={`btn btn-sm gap-1.5 min-h-10 ${
              subTab === 'verify' ? 'btn-primary' : 'btn-ghost'
            }`}
            onClick={() => setSubTab('verify')}
          >
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('verifyTab')}</span>
          </button>
        )}
        {canRequestEntry && (
          <button
            type="button"
            role="tab"
            className={`btn btn-sm gap-1.5 min-h-10 ${
              subTab === 'door_request' ? 'btn-primary' : 'btn-ghost'
            }`}
            onClick={() => setSubTab('door_request')}
          >
            <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('doorRequestTab')}</span>
          </button>
        )}
        {canReviewQueue && (
          <button
            type="button"
            role="tab"
            className={`btn btn-sm gap-1.5 min-h-10 ${
              subTab === 'queue' ? 'btn-primary' : 'btn-ghost'
            }`}
            onClick={() => setSubTab('queue')}
          >
            <ClipboardList className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {t('reviewQueueTab')} ({invitations.length})
            </span>
          </button>
        )}
        {canManageGuards && (
          <button
            type="button"
            role="tab"
            className={`btn btn-sm gap-1.5 min-h-10 ${
              subTab === 'guards' ? 'btn-primary' : 'btn-ghost'
            }`}
            onClick={() => setSubTab('guards')}
          >
            <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t('guardRosterTab')}</span>
          </button>
        )}
      </div>

      {message && (
        <div role="status" className="alert alert-success text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}
      {checkinBanner && (
        <div role="status" className="alert alert-success text-sm font-semibold">
          <ShieldCheck className="w-5 h-5 shrink-0" />
          <span>{checkinBanner}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="alert alert-error text-sm">
          <span>{error}</span>
        </div>
      )}

      {/* TAB 1: Verify & Check-In */}
      {subTab === 'verify' && canVerify && (
        <div className="space-y-4">
          <div className="card bg-base-100 border border-base-300 shadow-sm">
            <div className="card-body p-5 gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold">{t('gateVerifyTitle')}</h2>
                  <p className="text-xs text-base-content/70">{t('gateVerifyHint')}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setScanContext({ target: 'verify', mode: 'fayda' })}
                  >
                    <QrCode className="w-4 h-4" />
                    {t('scanFayda')}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setScanContext({ target: 'verify', mode: 'passport' })}
                  >
                    <BookOpen className="w-4 h-4" />
                    {t('scanPassport')}
                  </Button>
                </div>
              </div>

              <form onSubmit={handleManualVerify} className="flex flex-col sm:flex-row gap-2">
                <input
                  className="input input-bordered flex-1 font-mono"
                  value={verifyQuery}
                  onChange={(e) => setVerifyQuery(e.target.value)}
                  placeholder={t('verifyPlaceholder')}
                  required
                />
                <Button type="submit" loading={verifying}>
                  <Search className="w-4 h-4" />
                  {t('verifyVisitor')}
                </Button>
              </form>
            </div>
          </div>

          <VisitorClearanceCard
            verdict={verdict}
            onCheckIn={handleConfirmCheckIn}
            checkingIn={checkingIn}
            onRequestEntry={handleSwitchToDoorRequest}
            canCheckIn={canCheckIn}
            canRequestEntry={canRequestEntry}
          />

          {issuedStayPass && (
            <div className="card bg-base-100 border-2 border-success shadow-sm">
              <div className="card-body p-5 gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-base flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-success" />
                    <span>Stay Pass Issued:</span>
                    <span className="badge badge-success font-mono font-bold text-sm py-3">
                      {issuedStayPass.passToken}
                    </span>
                  </div>
                  <span className={`badge badge-sm ${issuedStayPass.telegram === 'sent' ? 'badge-success' : 'badge-ghost'}`}>
                    Telegram Direct: {issuedStayPass.telegram}
                  </span>
                </div>

                {issuedStayPass.telegramDeepLink && (
                  <div className="text-xs bg-primary/10 border border-primary/30 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Guest Telegram Check Link:{' '}
                      <code className="font-mono font-semibold">{issuedStayPass.telegramDeepLink}</code>
                    </span>
                    <button
                      type="button"
                      className="btn btn-xs btn-primary gap-1"
                      onClick={() => void navigator.clipboard?.writeText(issuedStayPass.telegramDeepLink)}
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy Bot Link
                    </button>
                  </div>
                )}

                <div className="rounded-xl bg-base-200 border border-base-300 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <code className="font-mono break-all flex-1">{issuedStayPass.smsText}</code>
                  <button
                    type="button"
                    className="btn btn-xs btn-outline gap-1"
                    onClick={() => void navigator.clipboard?.writeText(issuedStayPass.smsText)}
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy Pass Details
                  </button>
                </div>

                <form onSubmit={handleResendStayPass} className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                  <input
                    className="input input-bordered input-sm w-full font-mono"
                    placeholder="Guest Telegram Chat ID (from /start in bot)"
                    value={resendTg}
                    onChange={(e) => setResendTg(e.target.value)}
                  />
                  <Button type="submit" size="sm" variant="primary" loading={resendingPass}>
                    <Send className="w-3.5 h-3.5" />
                    Send Stay ID via Telegram Bot
                  </Button>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Door Security Walk-in Request to a Precise Department */}
      {subTab === 'door_request' && canRequestEntry && (
        <div className="card bg-base-100 border border-base-300 shadow-sm max-w-3xl">
          <div className="card-body p-5 sm:p-6 gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">{t('doorRequestTitle')}</h2>
                <p className="text-xs text-base-content/70">{t('doorRequestHint')}</p>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => setScanContext({ target: 'door', mode: 'fayda' })}
                >
                  <QrCode className="w-4 h-4" />
                  {t('scanFayda')}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setScanContext({ target: 'door', mode: 'passport' })}
                >
                  <BookOpen className="w-4 h-4" />
                  {t('scanPassport')}
                </Button>
              </div>
            </div>

            {doorGuest.photoDataUrl && (
              <div className="flex items-center gap-4 rounded-xl bg-base-200/70 border border-base-300 p-3">
                <img
                  src={doorGuest.photoDataUrl}
                  alt={doorGuest.fullName}
                  className="w-16 h-20 rounded-lg object-cover border border-base-300"
                />
                <div className="text-sm">
                  <div className="font-bold">{doorGuest.fullName}</div>
                  <div className="text-xs font-mono text-base-content/75">
                    {doorGuest.idType.toUpperCase()} {doorGuest.idNumber ? `• ${doorGuest.idNumber}` : ''}{' '}
                    {doorGuest.dateOfBirth ? `• DOB ${doorGuest.dateOfBirth}` : ''}
                  </div>
                </div>
              </div>
            )}

            <form onSubmit={handleDoorRequestSubmit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="form-control w-full">
                  <span className="label-text font-semibold text-sm mb-1">{t('targetDept')}</span>
                  <select
                    className="select select-bordered w-full"
                    value={doorDeptId}
                    onChange={(e) => setDoorDeptId(e.target.value)}
                    required
                  >
                    <option value="">{t('selectDept')}</option>
                    {departments.map((d) => (
                      <option key={d._id} value={d._id}>
                        {d.name} ({d.code}) {[d.building, d.floor].filter(Boolean).join(' • ')}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="form-control w-full">
                  <span className="label-text font-semibold text-sm mb-1">{t('idSource')}</span>
                  <select
                    className="select select-bordered w-full"
                    value={doorGuest.idType}
                    onChange={(e) => setDoorGuest((p) => ({ ...p, idType: e.target.value }))}
                  >
                    <option value="fayda">Fayda QR</option>
                    <option value="passport">Passport</option>
                    <option value="national_id">National ID</option>
                    <option value="manual">Manual Entry</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <label className="form-control w-full">
                  <span className="label-text font-semibold text-sm mb-1">{t('visitorName')}</span>
                  <input
                    className="input input-bordered w-full"
                    value={doorGuest.fullName}
                    onChange={(e) => setDoorGuest((p) => ({ ...p, fullName: e.target.value }))}
                    placeholder="Full name"
                    required
                  />
                </label>
                <label className="form-control w-full">
                  <span className="label-text font-semibold text-sm mb-1">{t('idNumberLabel')}</span>
                  <input
                    className="input input-bordered w-full font-mono"
                    value={doorGuest.idNumber}
                    onChange={(e) => setDoorGuest((p) => ({ ...p, idNumber: e.target.value }))}
                    placeholder="ID number"
                  />
                </label>
                <label className="form-control w-full">
                  <span className="label-text font-semibold text-sm mb-1">{t('phoneLabel')}</span>
                  <input
                    className="input input-bordered w-full"
                    value={doorGuest.phoneNumber}
                    onChange={(e) => setDoorGuest((p) => ({ ...p, phoneNumber: e.target.value }))}
                    placeholder="+2519..."
                  />
                </label>
                <label className="form-control w-full">
                  <span className="label-text font-semibold text-sm mb-1">Stay Duration</span>
                  <select
                    className="select select-bordered w-full"
                    value={doorStayHours}
                    onChange={(e) => setDoorStayHours(Number(e.target.value))}
                  >
                    <option value={4}>4 hours</option>
                    <option value={8}>8 hours</option>
                    <option value={12}>12 hours</option>
                    <option value={24}>24 hours</option>
                    <option value={168}>7 days</option>
                  </select>
                </label>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-base-content/70">{t('quickPurposes')}</div>
                <div className="flex flex-wrap gap-1.5">
                  {COMMON_VISIT_PURPOSES.map((item) => {
                    const label = lang === 'am' ? item.am : item.en;
                    const active = doorPurpose === label;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setDoorPurpose(label)}
                        className={`btn btn-xs rounded-full ${
                          active ? 'btn-primary' : 'btn-outline border-base-300'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="form-control w-full">
                <span className="label-text font-semibold text-sm mb-1">{t('purposeLabel')}</span>
                <input
                  className="input input-bordered w-full"
                  value={doorPurpose}
                  onChange={(e) => setDoorPurpose(e.target.value)}
                  placeholder="e.g. Delivery / Official Meeting"
                  required
                />
              </label>

              <div className="flex justify-end pt-2">
                <Button type="submit" variant="primary" loading={submittingDoor}>
                  <Send className="w-4 h-4" />
                  {t('sendDoorRequest')}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 3: Review Queue */}
      {subTab === 'queue' && canReviewQueue && (
        <div className="card bg-base-100 border border-base-300 shadow-sm">
          <div className="card-body p-5 gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold">
                {t('reviewQueueTab')} ({visibleInvitations.length})
              </h2>
              <div className="flex items-center gap-2 flex-wrap">
                <select
                  className="select select-bordered select-sm"
                  value={selectedDept}
                  onChange={(e) => setSelectedDept(e.target.value)}
                >
                  <option value="ALL">All Departments ({invitations.length})</option>
                  {departments.map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </select>
                <button type="button" className="btn btn-sm btn-ghost gap-1" onClick={loadData}>
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  {t('refresh')}
                </button>
              </div>
            </div>

            {loadingQueue ? (
              <div className="py-10 text-center text-base-content/60">
                <span className="loading loading-spinner loading-md" />
              </div>
            ) : visibleInvitations.length === 0 ? (
              <div className="py-10 text-center text-sm text-base-content/60 border border-dashed border-base-300 rounded-xl">
                No invitations in queue.
              </div>
            ) : (
              <div className="space-y-3">
                {visibleInvitations.map((inv) => {
                  const dept = inv.departmentId;
                  return (
                    <div
                      key={inv._id}
                      className="rounded-xl border border-base-300 bg-base-200/40 p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="badge badge-primary badge-soft font-semibold gap-1">
                              <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                              {dept?.name || 'Department'} ({dept?.code || 'DEPT'})
                            </span>
                            {inv.source === 'door_request' && (
                              <span className="badge badge-info badge-sm font-semibold">Door Request</span>
                            )}
                          </div>
                          <div className="font-bold">{inv.groupName || inv.purpose}</div>
                          <div className="text-xs text-base-content/70">
                            Host: {inv.createdByName || 'Staff'} • Scheduled:{' '}
                            {new Date(inv.scheduledDate).toLocaleString()}
                          </div>
                        </div>
                        <StatusBadge status={inv.status} />
                      </div>

                      <div className="space-y-2">
                        {(inv.guests || []).map((g) => (
                          <div
                            key={g._id}
                            className="flex items-center justify-between gap-3 flex-wrap rounded-lg bg-base-100 border border-base-300 px-3 py-2 text-sm"
                          >
                            <div className="flex items-center gap-2.5">
                              {g.photoDataUrl ? (
                                <img
                                  src={g.photoDataUrl}
                                  alt={g.fullName}
                                  className="w-9 h-11 rounded object-cover border border-base-300"
                                />
                              ) : (
                                <div className="w-9 h-11 rounded bg-base-200 flex items-center justify-center">
                                  <User className="w-4 h-4 text-base-content/40" aria-hidden="true" />
                                </div>
                              )}
                              <div>
                                <div className="font-semibold">{g.fullName}</div>
                                <div className="text-xs font-mono text-base-content/65">
                                  {[g.phoneNumber, g.idNumber && `${g.idType?.toUpperCase() || 'ID'}: ${g.idNumber}`]
                                    .filter(Boolean)
                                    .join(' • ')}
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
                                {g.checkedIn ? 'Checked In' : 'Not Arrived'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>

                      {inv.gatekeeperFeedback && (
                        <div className="alert alert-warning py-2 text-xs">
                          <span>
                            <strong>Note:</strong> {inv.gatekeeperFeedback}
                          </span>
                        </div>
                      )}

                      {(canApprove || canSendBack || canReject) && (
                        <div className="space-y-2 pt-1">
                          <input
                            className="input input-bordered input-sm w-full"
                            value={feedbackMap[inv._id] || ''}
                            onChange={(e) =>
                              setFeedbackMap((prev) => ({ ...prev, [inv._id]: e.target.value }))
                            }
                            placeholder="Review note (required for Send Back, optional for Approve/Reject)"
                          />
                          <div className="flex flex-wrap gap-2">
                            {canApprove && (
                              <Button
                                size="sm"
                                variant="success"
                                onClick={() => handleDecision(inv._id, 'approve')}
                              >
                                <CheckCircle2 className="w-4 h-4" />
                                Approve &amp; Issue Pass
                              </Button>
                            )}
                            {canSendBack && (
                              <Button
                                size="sm"
                                variant="warning"
                                onClick={() => handleDecision(inv._id, 'send_back')}
                              >
                                <RotateCcw className="w-4 h-4" />
                                Send Back
                              </Button>
                            )}
                            {canReject && (
                              <Button
                                size="sm"
                                variant="error"
                                onClick={() => handleDecision(inv._id, 'reject')}
                              >
                                <XCircle className="w-4 h-4" />
                                {t('deny')}
                              </Button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Guard Roster & Kiosk */}
      {subTab === 'guards' && canManageGuards && (
        <GuardRosterPanel permissions={permissions} onSwitchToKiosk={onSwitchToKiosk} />
      )}

      <IdCaptureModal
        open={Boolean(scanContext)}
        initialMode={scanContext?.mode || 'fayda'}
        onClose={() => setScanContext(null)}
        onCaptured={handleModalCaptured}
      />
    </div>
  );
}
