export default function Navbar({ user, activeTab, setActiveTab, onLogout }) {
  const deptLabel = user?.departmentId?.name
    ? `${user.departmentId.name} (${user.departmentId.code})`
    : null;

  return (
    <header className="navbar">
      <div className="nav-brand">
        <span>Company Guest Pass System</span>
        <span className="role-pill">{user.role.replace('_', ' ')}</span>
        {deptLabel && <span className="role-pill">{deptLabel}</span>}
      </div>

      <div className="nav-actions">
        <span style={{ fontSize: '0.9rem', marginRight: '0.25rem' }}>{user.fullName}</span>
        <button
          className={activeTab === 'dashboard' ? '' : 'secondary'}
          onClick={() => setActiveTab('dashboard')}
        >
          Dashboard
        </button>
        <button
          className={activeTab === 'lookup' ? '' : 'secondary'}
          onClick={() => setActiveTab('lookup')}
        >
          Guest Pass Lookup
        </button>
        <button className="danger" onClick={onLogout}>
          Logout
        </button>
      </div>
    </header>
  );
}