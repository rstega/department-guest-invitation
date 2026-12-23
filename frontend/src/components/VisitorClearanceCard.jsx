import {
  AlertTriangle,
  Building2,
  CalendarCheck,
  Clock,
  Fingerprint,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  User,
} from 'lucide-react';
import Button from './Button';
import { useI18n } from '../lib/i18nContext';

const TRAFFIC_THEME = {
  green: {
    cardBorder: 'border-2 border-success',
    headerClass: 'bg-success text-success-content',
    badgeClass: 'badge-success',
    Icon: ShieldCheck,
  },
  yellow: {
    cardBorder: 'border-2 border-warning',
    headerClass: 'bg-warning text-warning-content',
    badgeClass: 'badge-warning',
    Icon: AlertTriangle,
  },
  red: {
    cardBorder: 'border-2 border-error',
    headerClass: 'bg-error text-error-content',
    badgeClass: 'badge-error',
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

  const derivedColor =
    verdict.trafficColor ||
    (verdict.clearance === 'WELCOME' || verdict.clearance === 'ALREADY_CHECKED_IN'
      ? 'green'
      : verdict.clearance === 'PENDING' || verdict.clearance === 'SENT_BACK'
        ? 'yellow'
        : 'red');

  const cfg = TRAFFIC_THEME[derivedColor] || TRAFFIC_THEME.red;
  const { Icon } = cfg;
  const guest = verdict.guest || {};
  const invitation = verdict.invitation || null;
  const dept = invitation?.departmentId || null;

  return (
    <div data-traffic={derivedColor} className={`card bg-base-100 shadow-sm overflow-hidden ${cfg.cardBorder}`}>
      {/* Traffic-Light Status Banner */}
      <div className={`px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 ${cfg.headerClass}`}>
        <div className="flex items-center gap-2.5 font-bold text-sm sm:text-base">
          <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>{verdict.headline || 'VISITOR STATUS'}</span>
        </div>
        <span className="badge badge-neutral font-bold">
          {verdict.welcome ? t('allowedIn') : verdict.stayStatus || (derivedColor === 'green' ? 'VALID' : derivedColor === 'yellow' ? 'PENDING / CHECK' : t('holdDoNotAdmit'))}
        </span>
      </div>

      {/* Body: Photo + Identity + Stay Dates + Department */}
      <div className="card-body p-5 gap-4">
        {verdict.detail && <p className="text-sm text-base-content/80">{verdict.detail}</p>}

        <div className="flex flex-col sm:flex-row gap-4 items-start">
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

        {/* Target Department & Approved / Valid-Until Dates */}
        {invitation && (
          <div className="rounded-xl bg-base-200/70 border border-base-300 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="flex items-start gap-2">
              <Building2 className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="text-xs uppercase tracking-wide text-base-content/60 font-semibold">
                  {t('destDept')}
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
                {t('visitDetails')}
              </div>
              <div className="font-medium">{invitation.purpose}</div>
              <div className="text-xs text-base-content/70 mt-0.5">
                Host: {invitation.createdByName || 'Staff'}
              </div>
            </div>

            <div className="flex items-start gap-2">
              <CalendarCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="text-xs uppercase tracking-wide text-base-content/60 font-semibold">
                  Approved Date
                </div>
                <div className="font-mono text-xs">
                  {invitation.reviewedAt
                    ? new Date(invitation.reviewedAt).toLocaleString()
                    : invitation.scheduledDate
                      ? new Date(invitation.scheduledDate).toLocaleString()
                      : 'Pending'}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <Clock className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="text-xs uppercase tracking-wide text-base-content/60 font-semibold">
                  Stay Valid Until
                </div>
                <div className="font-mono text-xs">
                  {invitation.validUntil ? new Date(invitation.validUntil).toLocaleString() : '—'}
                </div>
              </div>
            </div>
          </div>
        )}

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
