import { useState } from 'react';
import Navbar from './components/Navbar';
import Login from './pages/Login';
import AdminDashboard from './pages/AdminDashboard';
import DepartmentDashboard from './pages/DepartmentDashboard';
import GatekeeperDashboard from './pages/GatekeeperDashboard';
import GuestLookup from './pages/GuestLookup';

export default function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('user');
    return saved ? JSON.parse(saved) : null;
  });
  const [activeTab, setActiveTab] = useState('dashboard');

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    setActiveTab('dashboard');
  };

  if (!user && activeTab === 'lookup') {
    return (
      <div className="container">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h2 style={{ margin: 0 }}>Guest Pass Lookup</h2>
          <button type="button" className="secondary" onClick={() => setActiveTab('dashboard')}>
            Back to Staff Login
          </button>
        </div>
        <GuestLookup />
      </div>
    );
  }

  if (!user) {
    return (
      <div>
        <Login
          onLogin={(loggedInUser) => {
            setUser(loggedInUser);
            setActiveTab('dashboard');
          }}
        />
        <div style={{ textAlign: 'center', marginTop: '0.5rem' }}>
          <button type="button" className="secondary" onClick={() => setActiveTab('lookup')}>
            Guest? Check Your Invitation Pass
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Navbar user={user} activeTab={activeTab} setActiveTab={setActiveTab} onLogout={handleLogout} />
      <main className="container">
        {activeTab === 'lookup' ? (
          <GuestLookup />
        ) : user.role === 'admin' ? (
          <AdminDashboard />
        ) : user.role === 'gatekeeper' ? (
          <GatekeeperDashboard />
        ) : (
          <DepartmentDashboard />
        )}
      </main>
    </div>
  );
}