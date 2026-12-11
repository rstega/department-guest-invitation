import { useEffect, useState } from 'react';
import api from '../services/api';

export default function AdminDashboard() {
  const [departments, setDepartments] = useState([]);
  const [users, setUsers] = useState([]);

  // Create / Edit Department form
  const [editingDeptId, setEditingDeptId] = useState(null);
  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [building, setBuilding] = useState('');
  const [floor, setFloor] = useState('');

  // Create / Edit Staff User form
  const [editingUserId, setEditingUserId] = useState(null);
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('Pass1234!');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState('department_lead');
  const [departmentId, setDepartmentId] = useState('');

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadData = async () => {
    try {
      const [deptRes, userRes] = await Promise.all([
        api.get('/admin/departments'),
        api.get('/admin/users'),
      ]);
      setDepartments(deptRes.data);
      setUsers(userRes.data);
      if (deptRes.data.length > 0 && !departmentId) {
        setDepartmentId(deptRes.data[0]._id);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load admin data');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const resetDeptForm = () => {
    setEditingDeptId(null);
    setDeptName('');
    setDeptCode('');
    setBuilding('');
    setFloor('');
  };

  const startEditDept = (d) => {
    setMessage('');
    setError('');
    setEditingDeptId(d._id);
    setDeptName(d.name || '');
    setDeptCode(d.code || '');
    setBuilding(d.building || '');
    setFloor(d.floor || '');
  };

  const resetUserForm = () => {
    setEditingUserId(null);
    setFullName('');
    setPhoneNumber('');
    setPassword('Pass1234!');
    setShowPassword(false);
    setRole('department_lead');
    setDepartmentId(departments[0]?._id || '');
  };

  const startEditUser = (u) => {
    setMessage('');
    setError('');
    setEditingUserId(u._id);
    setFullName(u.fullName || '');
    setPhoneNumber(u.phoneNumber || '');
    setPassword('');
    setShowPassword(false);
    setRole(u.role || 'department_lead');
    setDepartmentId(u.departmentId?._id || u.departmentId || departments[0]?._id || '');
  };

  const handleSaveDepartment = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    try {
      const payload = {
        name: deptName,
        code: deptCode,
        building,
        floor,
      };

      if (editingDeptId) {
        const res = await api.put(`/admin/departments/${editingDeptId}`, payload);
        setMessage(`Department updated: ${res.data.name} (${res.data.code})`);
      } else {
        const res = await api.post('/admin/departments', payload);
        setMessage(`Department created: ${res.data.name} (${res.data.code})`);
        setDepartmentId(res.data._id);
      }
      resetDeptForm();
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save department');
    }
  };

  const handleDeleteDepartment = async (d) => {
    const confirmed = window.confirm(`Delete department "${d.name} (${d.code})"?`);
    if (!confirmed) return;

    setMessage('');
    setError('');
    try {
      const res = await api.delete(`/admin/departments/${d._id}`);
      if (editingDeptId === d._id) resetDeptForm();
      setMessage(res.data.message || 'Department deleted');
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete department');
    }
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    try {
      const payload = {
        fullName,
        phoneNumber,
        password,
        role,
        departmentId: role === 'department_lead' ? departmentId : null,
      };

      if (editingUserId) {
        const res = await api.put(`/admin/users/${editingUserId}`, payload);
        setMessage(`Updated account: ${res.data.fullName}`);
      } else {
        const res = await api.post('/admin/users', payload);
        setMessage(`Created ${res.data.role.replace('_', ' ')}: ${res.data.fullName}`);
      }
      resetUserForm();
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save user');
    }
  };

  const handleDeleteUser = async (u) => {
    const confirmed = window.confirm(`Delete account for ${u.fullName} (${u.phoneNumber})?`);
    if (!confirmed) return;

    setMessage('');
    setError('');
    try {
      const res = await api.delete(`/admin/users/${u._id}`);
      if (editingUserId === u._id) resetUserForm();
      setMessage(res.data.message || 'Account deleted');
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete user');
    }
  };

  return (
    <div>
      {message && <div className="success-msg">{message}</div>}
      {error && <div className="error-msg">{error}</div>}

      <div className="grid-2">
        <div className="card">
          <h2 style={{ marginTop: 0 }}>
            {editingDeptId ? '1. Edit Company Department' : '1. Create Company Department'}
          </h2>
          <form onSubmit={handleSaveDepartment}>
            <label>Department Name</label>
            <input
              value={deptName}
              onChange={(e) => setDeptName(e.target.value)}
              placeholder="e.g. Armament Engineering"
              required
            />

            <label>Short Code</label>
            <input
              value={deptCode}
              onChange={(e) => setDeptCode(e.target.value)}
              placeholder="e.g. ARM"
              required
            />

            <div className="grid-2" style={{ gap: '0.75rem' }}>
              <div>
                <label>Building (Optional)</label>
                <input
                  value={building}
                  onChange={(e) => setBuilding(e.target.value)}
                  placeholder="e.g. Block A"
                />
              </div>
              <div>
                <label>Floor (Optional)</label>
                <input
                  value={floor}
                  onChange={(e) => setFloor(e.target.value)}
                  placeholder="e.g. 2nd Floor"
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.9rem' }}>
              <button type="submit">
                {editingDeptId ? 'Save Department' : 'Add Department'}
              </button>
              {editingDeptId && (
                <button type="button" className="secondary" onClick={resetDeptForm}>
                  Cancel Edit
                </button>
              )}
            </div>
          </form>

          <h3 style={{ marginTop: '1.4rem' }}>Departments ({departments.length})</h3>
          {departments.map((d) => (
            <div key={d._id} className="guest-row">
              <div>
                <strong>{d.name}</strong> <span className="token-badge">{d.code}</span>
                <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
                  {[d.building, d.floor].filter(Boolean).join(' • ') || 'No building/floor set'}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <button type="button" className="secondary" onClick={() => startEditDept(d)}>
                  Edit
                </button>
                <button type="button" className="danger" onClick={() => handleDeleteDepartment(d)}>
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>
            {editingUserId ? '2. Edit Staff Account' : '2. Create Department Lead / Gatekeeper'}
          </h2>
          <form onSubmit={handleSaveUser}>
            <label>Full Name</label>
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Armament Head"
              required
            />

            <label>Phone Number (Login)</label>
            <input
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="+251911..."
              required
            />

            <label>
              {editingUserId ? 'New Password (leave blank to keep current)' : 'Password'}
            </label>
            <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={editingUserId ? 'Leave blank to keep existing password' : 'Enter password'}
                required={!editingUserId}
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

            <label>Role</label>
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="department_lead">Department Lead (Own Guests Only)</option>
              <option value="gatekeeper">Gatekeeper (Reviews All Depts &amp; Check-In)</option>
              <option value="admin">Admin</option>
            </select>

            {role === 'department_lead' && (
              <>
                <label>Assign to Department</label>
                <select
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  required
                >
                  <option value="">-- Select Department --</option>
                  {departments.map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </select>
              </>
            )}

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.9rem' }}>
              <button type="submit">
                {editingUserId ? 'Save Changes' : 'Create Account'}
              </button>
              {editingUserId && (
                <button type="button" className="secondary" onClick={resetUserForm}>
                  Cancel Edit
                </button>
              )}
            </div>
          </form>

          <h3 style={{ marginTop: '1.4rem' }}>Staff Accounts ({users.length})</h3>
          {users.map((u) => (
            <div key={u._id} className="guest-row">
              <div>
                <strong>{u.fullName}</strong> — <span>{u.phoneNumber}</span>
                <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
                  {u.role.replace('_', ' ').toUpperCase()}
                  {u.departmentId?.name ? ` • ${u.departmentId.name} (${u.departmentId.code})` : ''}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <button type="button" className="secondary" onClick={() => startEditUser(u)}>
                  Edit
                </button>
                <button type="button" className="danger" onClick={() => handleDeleteUser(u)}>
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}