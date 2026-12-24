import { CheckCircle2, Clock, RotateCcw, XCircle } from 'lucide-react';

const STATUS_MAP = {
  pending: {
    badgeClass: 'badge-warning',
    label: 'Pending Review',
    Icon: Clock,
  },
  approved: {
    badgeClass: 'badge-success',
    label: 'Approved',
    Icon: CheckCircle2,
  },
  sent_back: {
    badgeClass: 'badge-warning badge-outline',
    label: 'Sent Back',
    Icon: RotateCcw,
  },
  rejected: {
    badgeClass: 'badge-error',
    label: 'Denied',
    Icon: XCircle,
  },
};

export default function StatusBadge({ status = 'pending' }) {
  const norm = String(status).toLowerCase();
  const cfg = STATUS_MAP[norm] || {
    badgeClass: 'badge-ghost',
    label: norm.toUpperCase(),
    Icon: Clock,
  };
  const { Icon } = cfg;

  return (
    <span className={`badge ${cfg.badgeClass} gap-1.5 font-semibold whitespace-nowrap py-3 px-2.5`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}
