import { useState } from 'react';
import api from '../services/api';

export default function Login({ onLogin }) {
  const [phoneNumber, setPhoneNumber] = useState('+251900000001');
  const [password, setPassword] = useState('admin123');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const fillDemo = (phone, pass) => {
    setPhoneNumber(phone);
    setPassword(pass);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.post('/auth/login', { phoneNumber, password });
      localStorage.setItem('token', res.data.token);
      localStorage.setItem('user', JSON.stringify(res.data.user));
      onLogin(res.data.user);
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-wrap">
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Staff Portal Sign In</h2>
        <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>
          Sign in as Admin, Department Lead, or Gatekeeper.
        </p>

        {error && <div className="error-msg">{error}</div>}

        <form onSubmit={handleSubmit}>
          <label>Phone Number</label>
          <input
            type="text"
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
            placeholder="+2519..."
            required
          />

          <label>Password</label>
          <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button
              type="button"
              className="secondary"
              onClick={() => setShowPassword((prev) => !prev)}
              style={{ whiteSpace: 'nowrap', padding: '0.55rem 0.8rem' }}
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>

          <button type="submit" style={{ width: '100%', marginTop: '1rem' }} disabled={loading}>
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div style={{ marginTop: '1.1rem', paddingTop: '0.85rem', borderTop: '1px solid var(--border)' }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--muted)', marginBottom: '0.45rem' }}>
            Quick Seed Accounts:
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <button type="button" className="secondary" onClick={() => fillDemo('+251900000001', 'admin123')}>
              Admin
            </button>
            <button type="button" className="secondary" onClick={() => fillDemo('+251900000002', 'lead123')}>
              Dept Lead
            </button>
            <button type="button" className="secondary" onClick={() => fillDemo('+251900000003', 'gate123')}>
              Gatekeeper
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}