export default function StatusBadge({ status = 'pending' }) {
  const norm = String(status).toLowerCase();
  const styles = {
    pending: { bg: '#fef3c7', color: '#92400e', label: 'PENDING REVIEW' },
    approved: { bg: '#dcfce7', color: '#166534', label: 'APPROVED' },
    sent_back: { bg: '#ffedd5', color: '#9a3412', label: 'SENT BACK' },
    rejected: { bg: '#fee2e2', color: '#991b1b', label: 'REJECTED' },
  };
  const cfg = styles[norm] || { bg: '#e5e7eb', color: '#374151', label: norm.toUpperCase() };

  return (
    <span
      style={{
        backgroundColor: cfg.bg,
        color: cfg.color,
        padding: '0.2rem 0.65rem',
        borderRadius: '999px',
        fontSize: '0.75rem',
        fontWeight: 700,
        whiteSpace: 'nowrap',
      }}
    >
      {cfg.label}
    </span>
  );
}