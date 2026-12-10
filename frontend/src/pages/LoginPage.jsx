// src/pages/LoginPage.jsx
import { useState } from 'react';
import api from '../services/api';

export default function LoginPage({ onLogin }) {
  const [phoneNumber, setPhoneNumber] = useState('+251912010001');
  const [password, setPassword] = useState('Pass1234!');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.post('/auth/login', { phoneNumber, password });
      onLogin(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed. Check your backend server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: '440px', margin: '2.5rem auto' }}>
      <div className="card">
        <h2>Sign In with Phone Number</h2>
        <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>
          Sign in with your department host or gatekeeper credentials.
        </p>

        {error && <div className="error-msg">{error}</div>}

        <form onSubmit={submit}>
          <label>Phone Number</label>
          <input value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} required />

          <label>Password</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />

          <button type="submit" style={{ width: '100%' }} disabled={loading}>
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="row-actions" style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--border)' }}>
          <button
            type="button"
            className="secondary"
            onClick={() => { setPhoneNumber('+251912010001'); setPassword('Pass1234!'); }}
          >
            Fill Dept 01 Lead
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => { setPhoneNumber('+251911999999'); setPassword('Pass1234!'); }}
          >
            Fill Gatekeeper
          </button>
        </div>
      </div>
    </div>
  );
}