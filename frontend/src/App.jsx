// src/App.jsx
import { useState } from 'react';
import Navbar from './components/Navbar';
import LoginPage from './pages/LoginPage';
import DepartmentDashboard from './pages/DepartmentDashboard';
import GatekeeperDashboard from './pages/GatekeeperDashboard';
import GuestPassLookup from './pages/GuestPassLookup';

export default function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('user');
    return saved ? JSON.parse(saved) : null;
  });
  const [view, setView] = useState('dashboard');

  const handleLogin = (data) => {
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    setUser(data.user);
    setView('dashboard');
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    setView('dashboard');
  };

  return (
    <div>
      <Navbar user={user} onLogout={handleLogout} view={view} setView={setView} />
      <main className="container">
        {view === 'pass' ? (
          <GuestPassLookup />
        ) : !user ? (
          <LoginPage onLogin={handleLogin} />
        ) : user.role === 'gatekeeper' ? (
          <GatekeeperDashboard />
        ) : (
          <DepartmentDashboard user={user} />
        )}
      </main>
    </div>
  );
}