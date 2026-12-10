// src/components/Navbar.jsx
export default function Navbar({ user, onLogout, view, setView }) {
  return (
    <header className="topbar">
      <h1>Department Guest &amp; Group Invitation System</h1>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          className="secondary"
          onClick={() => setView(view === 'pass' ? 'dashboard' : 'pass')}
        >
          {view === 'pass' ? 'Back to App' : 'Guest Pass Lookup'}
        </button>

        {user && (
          <>
            <span style={{ fontSize: '0.9rem', color: '#cbd5e1' }}>
              {user.fullName} ({user.role === 'gatekeeper' ? 'Gatekeeper' : user.department?.code || 'Department'})
            </span>
            <button type="button" className="secondary" onClick={onLogout}>
              Logout
            </button>
          </>
        )}
      </div>
    </header>
  );
}