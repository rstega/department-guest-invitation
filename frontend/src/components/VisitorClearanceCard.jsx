import {
  Building2,
  CheckCircle2,
  Clock,
  Fingerprint,
  MapPin,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  User,
  XCircle,
} from 'lucide-react';
import Button from './Button';
import { useI18n } from '../lib/i18nContext';

const CLEARANCE_STYLE = {
  WELCOME: {
    alertClass: 'alert-success border-success/40 bg-success/10 text-base-content',
    badgeClass: 'badge-success',
    bannerText: 'WELCOME TO PREMISE — CLEARED FOR ENTRY',
    Icon: ShieldCheck,
  },
  ALREADY_CHECKED_IN: {
    alertClass: 'alert-info border-info/40 bg-info/10 text-base-content',
    badgeClass: 'badge-info',
    bannerText: 'ALREADY CHECKED IN',
    Icon: CheckCircle2,
  },
  PENDING: {
    alertClass: 'alert-warning border-warning/40 bg-warning/10 text-base-content',
    badgeClass: 'badge-warning',
    bannerText: 'PENDING APPROVAL — HOLD AT GATE',
    Icon: Clock,
  },
  SENT_BACK: {
    alertClass: 'alert-warning border-warning/40 bg-warning/10 text-base-content',
    badgeClass: 'badge-warning badge-outline',
    bannerText: 'NOT CLEARED — SENT BACK TO DEPARTMENT',
    Icon: RotateCcw,
  },
  DENIED: {
    alertClass: 'alert-error border-error/40 bg-error/10 text-base-content',
    badgeClass: 'badge-error',
    bannerText: 'NOT WELCOME — ENTRY DENIED',
    Icon: XCircle,
  },
  NOT_FOUND: {
    alertClass: 'alert-neutral border-base-300 bg-base-200 text-base-content',
    badgeClass: 'badge-neutral',
    bannerText: 'NO ACTIVE INVITATION — REQUEST ENTRY',
    Icon: ShieldAlert,
  },
};

export default function VisitorClearanceCard({
  verdict,
  onCheckIn,
  checkingIn = false,
  onRequestEntry,
  canCheckIn = false,
  canRequestEntry = false,
}) {
  const { t } = useI18n();
  if (!verdict) return null;

  const cfg = CLEARANCE_STYLE[verdict.clearance] || CLEARANCE_STYLE.NOT_FOUND;
  const { Icon } = cfg;
  const guest = verdict.guest || {};
  const invitation = verdict.invitation || null;
  const dept = invitation?.departmentId || null;

  return (
    <div className="card bg-base-100 border border-base-300 shadow-sm overflow-hidden">
      {/* Top Status Banner */}
      <div className={`px-5 py-3.5 border-b border-base-300 flex flex-wrap items-center justify-between gap-2 ${cfg.alertClass}`}>
        <div className="flex items-center gap-2.5 font-bold text-sm sm:text-base">
          <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>{verdict.headline || cfg.bannerText}</span>
        </div>
        <span className={`badge ${cfg.badgeClass} font-bold`}>
          {verdict.welcome ? t('allowedIn') : verdict.clearance === 'ALREADY_CHECKED_IN' ? 'INSIDE' : t('holdDoNotAdmit')}
        </span>
      </div>

      {/* Body: Photo + Identity + Department Details */}
      <div className="card-body p-5 gap-4">
        {verdict.detail && <p className="text-sm text-base-content/80">{verdict.detail}</p>}

        <div className="flex flex-col sm:flex-row gap-4 items-start">
          {/* Visitor Photo (from Fayda QR or stored profile) */}
          <div className="w-24 h-28 rounded-xl border border-base-300 bg-base-200 overflow-hidden shrink-0 flex items-center justify-center">
            {guest.photoDataUrl ? (
              <img
                src={guest.photoDataUrl}
                alt={guest.fullName ? `${guest.fullName} ID photo` : 'Visitor photo'}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center gap-1 text-base-content/40">
                <User className="w-8 h-8" aria-hidden="true" />
                <span className="text-[11px] font-medium">No Photo</span>
              </div>
            )}
          </div>

          {/* Identity Fields */}
          <div className="flex-1 min-w-0 space-y-2 w-full">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold truncate">{guest.fullName || 'Unknown Visitor'}</h3>
              {guest.idType && (
                <span className="badge badge-outline badge-sm font-mono uppercase">
                  {guest.idType}
                </span>
              )}
              {guest.passToken && (
                <span className="badge badge-primary badge-soft font-mono font-bold">
                  {guest.passToken}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
              <div className="flex items-center gap-1.5 text-base-content/80">
                <Fingerprint className="w-4 h-4 text-base-content/50 shrink-0" aria-hidden="true" />
                <span className="text-base-content/60">ID / FIN:</span>
                <span className="font-mono font-medium truncate">{guest.idNumber || '—'}</span>
              </div>
              <div className="text-base-content/80">
                <span className="text-base-content/60">Phone:</span>{' '}
                <span className="font-mono">{guest.phoneNumber || '—'}</span>
              </div>
              <div className="text-base-content/80">
                <span className="text-base-content/60">DOB:</span>{' '}
                <span className="font-mono">{guest.dateOfBirth || '—'}</span>
              </div>
              <div className="text-base-content/80">
                <span className="text-base-content/60">Sex / Nat:</span>{' '}
                <span className="font-mono">
                  {[guest.sex, guest.nationality].filter(Boolean).join(' • ') || '—'}
                </span>
              </div>
              {guest.expiryDate && (
                <div className="text-base-content/80">
                  <span className="text-base-content/60">Doc Expiry:</span>{' '}
                  <span className="font-mono">{guest.expiryDate}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Target Department & Visit Details */}
        {invitation && (
          <div className="rounded-xl bg-base-200/70 border border-base-300 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
            <div className="flex items-start gap-2">
              <Building2 className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="text-xs uppercase tracking-wide text-base-content/60 font-semibold">
                  Destination Department
                </div>
                <div className="font-semibold">
                  {dept?.name || 'Department'} {dept?.code ? `(${dept.code})` : ''}
                </div>
                {[dept?.building, dept?.floor].filter(Boolean).length > 0 && (
                  <div className="text-xs text-base-content/70 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3 h-3" aria-hidden="true" />
                    {[dept.building, dept.floor].filter(Boolean).join(' • ')}
                  </div>
                )}
              </div>
            </div>

            <div>
              <div className="text-xs uppercase tracking-wide text-base-content/60 font-semibold">
                Visit Details
              </div>
              <div className="font-medium">{invitation.purpose}</div>
              <div className="text-xs text-base-content/70 mt-0.5">
                Host: {invitation.createdByName || 'Staff'} •{' '}
                {invitation.scheduledDate ? new Date(invitation.scheduledDate).toLocaleString() : ''}
              </div>
            </div>
          </div>
        )}

        {/* Action Footer */}
        <div className="flex flex-wrap gap-2 justify-end pt-1">
          {verdict.welcome && canCheckIn && guest._id && (
            <Button variant="success" loading={checkingIn} onClick={() => onCheckIn?.(guest, verdict)}>
              {t('confirmCheckIn')}
            </Button>
          )}
          {verdict.clearance === 'NOT_FOUND' && canRequestEntry && (
            <Button variant="primary" onClick={() => onRequestEntry?.(guest)}>
              {t('requestEntryBtn')}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
