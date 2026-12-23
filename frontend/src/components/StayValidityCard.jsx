import {
  AlertTriangle,
  Building2,
  CalendarCheck,
  Clock,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  User,
} from 'lucide-react';

const CARD_THEME = {
  green: {
    wrapper: 'border-2 border-success bg-success/5',
    header: 'bg-success text-success-content',
    badge: 'badge-success',
    statusLabel: 'VALID',
    Icon: ShieldCheck,
  },
  yellow: {
    wrapper: 'border-2 border-warning bg-warning/5',
    header: 'bg-warning text-warning-content',
    badge: 'badge-warning',
    statusLabel: 'PENDING / CHECK',
    Icon: AlertTriangle,
  },
  red: {
    wrapper: 'border-2 border-error bg-error/5',
    header: 'bg-error text-error-content',
    badge: 'badge-error',
    statusLabel: 'INVALID / EXPIRED',
    Icon: ShieldAlert,
  },
};

function formatRemaining(validUntil) {
  if (!validUntil) return null;
  const diffMs = new Date(validUntil).getTime() - Date.now();
  if (diffMs <= 0) return 'Expired';
  const mins = Math.round(diffMs / 60000);
  if (mins < 60) return `${mins}m left`;
  const hrs = Math.floor(mins / 60);
  const remM = mins % 60;
  return remM > 0 ? `${hrs}h ${remM}m left` : `${hrs}h left`;
}

export default function StayValidityCard({ data }) {
  if (!data) return null;

  const color = data.trafficColor || (data.welcome ? 'green' : 'yellow');
  const theme = CARD_THEME[color] || CARD_THEME.red;
  const { Icon } = theme;
  const guest = data.guest || {};
  const inv = data.invitation || {};
  const dept = inv.departmentId || null;
  const remaining = formatRemaining(inv.validUntil);

  return (
    <div data-traffic={color} className={`card shadow-sm overflow-hidden ${theme.wrapper}`}>
      <div className={`px-5 py-3.5 flex items-center justify-between gap-2 flex-wrap ${theme.header}`}>
        <div className="flex items-center gap-2.5 font-bold text-sm sm:text-base">
          <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>{data.headline || theme.statusLabel}</span>
        </div>
        <span className="badge badge-neutral font-bold uppercase text-xs">
          {data.stayStatus || theme.statusLabel}
        </span>
      </div>

      <div className="card-body p-5 gap-4 bg-base-100">
        {data.detail && <p className="text-sm text-base-content/80">{data.detail}</p>}

        <div className="flex items-center gap-4 flex-wrap">
          <div className="w-16 h-20 rounded-xl border border-base-300 bg-base-200 overflow-hidden shrink-0 flex items-center justify-center">
            {guest.photoDataUrl ? (
              <img src={guest.photoDataUrl} alt={guest.fullName} className="w-full h-full object-cover" />
            ) : (
              <User className="w-7 h-7 text-base-content/40" aria-hidden="true" />
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-lg font-bold">{guest.fullName || 'Unknown Pass'}</h3>
              {guest.passToken && (
                <span className="badge badge-primary badge-soft font-mono font-bold">
                  {guest.passToken}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className={`badge badge-sm ${guest.checkedIn ? 'badge-success' : 'badge-ghost'}`}>
                {guest.checkedIn
                  ? `Checked In${guest.checkedInAt ? ` (${new Date(guest.checkedInAt).toLocaleTimeString()})` : ''}`
                  : 'Not Yet Checked In'}
              </span>
              {remaining && (
                <span className={`badge badge-sm ${color === 'red' ? 'badge-error' : color === 'yellow' ? 'badge-warning' : 'badge-success'} badge-outline font-mono`}>
                  {remaining}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-base-200/70 border border-base-300 p-3.5 text-sm">
          <div className="flex items-start gap-2">
            <CalendarCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <div className="text-xs uppercase tracking-wide text-base-content/60 font-semibold">
                Approved Date
              </div>
              <div className="font-mono text-xs font-semibold">
                {inv.approvedAt
                  ? new Date(inv.approvedAt).toLocaleString()
                  : inv.scheduledDate
                    ? new Date(inv.scheduledDate).toLocaleString()
                    : '—'}
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <Clock className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <div className="text-xs uppercase tracking-wide text-base-content/60 font-semibold">
                Stay Valid Until
              </div>
              <div className="font-mono text-xs font-semibold">
                {inv.validUntil ? new Date(inv.validUntil).toLocaleString() : 'Not set'}
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <Building2 className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <div className="text-xs uppercase tracking-wide text-base-content/60 font-semibold">
                Department
              </div>
              <div className="font-semibold text-xs">
                {dept?.name ? `${dept.name} (${dept.code})` : 'Assigned Department'}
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
              Purpose
            </div>
            <div className="text-xs font-medium">{inv.purpose || '—'}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
