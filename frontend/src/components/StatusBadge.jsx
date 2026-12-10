// src/components/StatusBadge.jsx
export default function StatusBadge({ status = 'pending' }) {
  return (
    <span className={`badge ${status}`}>
      {status.replace('_', ' ')}
    </span>
  );
}