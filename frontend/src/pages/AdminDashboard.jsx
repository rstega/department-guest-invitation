import { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Pencil,
  Send,
  Shield,
  Trash2,
  Users,
} from 'lucide-react';
import api from '../services/api';
import { toUserMessage } from '../lib/errors';
import Button from '../components/Button';

export default function AdminDashboard() {
  const [section, setSection] = useState('departments');
  const [departments, setDepartments] = useState([]);
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [catalog, setCatalog] = useState({});
  const [botConfig, setBotConfig] = useState(null);
  const [botLogs, setBotLogs] = useState([]);

  // Department form
  const [editingDeptId, setEditingDeptId] = useState(null);
  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [building, setBuilding] = useState('');
  const [floor, setFloor] = useState('');
  const [botChatId, setBotChatId] = useState('');

  // Staff User form
  const [editingUserId, setEditingUserId] = useState(null);
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('Staff1234!');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState('department_lead');
  const [departmentId, setDepartmentId] = useState('');

  // RBAC Role builder form
  const [editingRoleSlug, setEditingRoleSlug] = useState(null);
  const [roleSlug, setRoleSlug] = useState('');
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [rolePerms, setRolePerms] = useState({});

  // Bot form
  const [telegramEnabled, setTelegramEnabled] = useState(false);
  const [telegramBotToken, setTelegramBotToken] = useState('');
  const [telegramDefaultChatId, setTelegramDefaultChatId] = useState('');
  const [webhookEnabled, setWebhookEnabled] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [notifyOnArrival, setNotifyOnArrival] = useState(true);
  const [notifyOnDoorRequest, setNotifyOnDoorRequest] = useState(true);
  const [notifyOnInvitationCreated, setNotifyOnInvitationCreated] = useState(false);
  const [notifyOnDecision, setNotifyOnDecision] = useState(true);
  const [smsEnabled, setSmsEnabled] = useState(false);
  const [smsProvider, setSmsProvider] = useState('webhook');
  const [smsApiUrl, setSmsApiUrl] = useState('');
  const [smsApiKey, setSmsApiKey] = useState('');
  const [smsSenderId, setSmsSenderId] = useState('GBI-GATE');
  const [notifyGuestSmsOnApproval, setNotifyGuestSmsOnApproval] = useState(true);
  const [notifyGuestSmsOnCheckIn, setNotifyGuestSmsOnCheckIn] = useState(true);
  const [notifyGuestTelegramOnCheckIn, setNotifyGuestTelegramOnCheckIn] = useState(true);
  const [testDeptId, setTestDeptId] = useState('');

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [deptRes, userRes, roleRes, botRes] = await Promise.all([
        api.get('/admin/departments'),
        api.get('/admin/users'),
        api.get('/admin/roles'),
        api.get('/admin/bot'),
      ]);
      const depts = deptRes.data || [];
      setDepartments(depts);
      setUsers(userRes.data || []);
      setRoles(roleRes.data?.roles || []);
      setCatalog(roleRes.data?.catalog || {});
      if (depts.length > 0 && !departmentId) setDepartmentId(depts[0]._id);

      const cfg = botRes.data?.config;
      setBotConfig(cfg);
      setBotLogs(botRes.data?.logs || []);
      if (cfg) {
        setTelegramEnabled(Boolean(cfg.telegramEnabled));
        setTelegramDefaultChatId(cfg.telegramDefaultChatId || '');
        setWebhookEnabled(Boolean(cfg.webhookEnabled));
        setWebhookUrl(cfg.webhookUrl || '');
        setNotifyOnArrival(Boolean(cfg.notifyOnArrival));
        setNotifyOnDoorRequest(Boolean(cfg.notifyOnDoorRequest));
        setNotifyOnInvitationCreated(Boolean(cfg.notifyOnInvitationCreated));
        setNotifyOnDecision(Boolean(cfg.notifyOnDecision));
        setSmsEnabled(Boolean(cfg.smsEnabled));
        setSmsProvider(cfg.smsProvider || 'webhook');
        setSmsApiUrl(cfg.smsApiUrl || '');
        setSmsSenderId(cfg.smsSenderId || 'GBI-GATE');
        setNotifyGuestSmsOnApproval(Boolean(cfg.notifyGuestSmsOnApproval));
        setNotifyGuestSmsOnCheckIn(Boolean(cfg.notifyGuestSmsOnCheckIn));
        setNotifyGuestTelegramOnCheckIn(Boolean(cfg.notifyGuestTelegramOnCheckIn));
      }
    } catch (err) {
      setError(toUserMessage(err, 'Could not load admin configuration.'));
    }
  }, [departmentId]);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get('/admin/departments'),
      api.get('/admin/users'),
      api.get('/admin/roles'),
      api.get('/admin/bot'),
    ])
      .then(([deptRes, userRes, roleRes, botRes]) => {
        if (!active) return;
        const depts = deptRes.data || [];
        setDepartments(depts);
        setUsers(userRes.data || []);
        setRoles(roleRes.data?.roles || []);
        setCatalog(roleRes.data?.catalog || {});
        if (depts.length > 0) setDepartmentId((prev) => prev || depts[0]._id);

        const cfg = botRes.data?.config;
        setBotConfig(cfg);
        setBotLogs(botRes.data?.logs || []);
        if (cfg) {
          setTelegramEnabled(Boolean(cfg.telegramEnabled));
          setTelegramDefaultChatId(cfg.telegramDefaultChatId || '');
          setWebhookEnabled(Boolean(cfg.webhookEnabled));
          setWebhookUrl(cfg.webhookUrl || '');
          setNotifyOnArrival(Boolean(cfg.notifyOnArrival));
          setNotifyOnDoorRequest(Boolean(cfg.notifyOnDoorRequest));
          setNotifyOnInvitationCreated(Boolean(cfg.notifyOnInvitationCreated));
          setNotifyOnDecision(Boolean(cfg.notifyOnDecision));
          setSmsEnabled(Boolean(cfg.smsEnabled));
          setSmsProvider(cfg.smsProvider || 'webhook');
          setSmsApiUrl(cfg.smsApiUrl || '');
          setSmsSenderId(cfg.smsSenderId || 'GBI-GATE');
          setNotifyGuestSmsOnApproval(Boolean(cfg.notifyGuestSmsOnApproval));
          setNotifyGuestSmsOnCheckIn(Boolean(cfg.notifyGuestSmsOnCheckIn));
          setNotifyGuestTelegramOnCheckIn(Boolean(cfg.notifyGuestTelegramOnCheckIn));
        }
      })
      .catch((err) => {
        if (active) setError(toUserMessage(err, 'Could not load admin configuration.'));
      });
    return () => {
      active = false;
    };
  }, []);

  const resetDeptForm = () => {
    setEditingDeptId(null);
    setDeptName('');
    setDeptCode('');
    setBuilding('');
    setFloor('');
    setBotChatId('');
  };

  const handleSaveDepartment = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    setBusy(true);
    try {
      const payload = { name: deptName, code: deptCode, building, floor, botChatId };
      if (editingDeptId) {
        const res = await api.put(`/admin/departments/${editingDeptId}`, payload);
        setMessage(`Department updated: ${res.data.name} (${res.data.code})`);
      } else {
        const res = await api.post('/admin/departments', payload);
        setMessage(`Department created: ${res.data.name} (${res.data.code})`);
      }
      resetDeptForm();
      await loadAll();
    } catch (err) {
      setError(toUserMessage(err, 'Failed to save department.'));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteDepartment = async (d) => {
    if (!window.confirm(`Delete department "${d.name} (${d.code})"?`)) return;
    setMessage('');
    setError('');
    try {
      const res = await api.delete(`/admin/departments/${d._id}`);
      if (editingDeptId === d._id) resetDeptForm();
      setMessage(res.data.message);
      await loadAll();
    } catch (err) {
      setError(toUserMessage(err, 'Failed to delete department.'));
    }
  };

  const resetUserForm = () => {
    setEditingUserId(null);
    setFullName('');
    setPhoneNumber('');
    setEmail('');
    setPassword('Staff1234!');
    setShowPassword(false);
    setRole('department_lead');
    setDepartmentId(departments[0]?._id || '');
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    setBusy(true);
    try {
      const payload = {
        fullName,
        phoneNumber,
        email,
        password,
        role,
        departmentId: role === 'department_lead' ? departmentId : departmentId || null,
      };
      if (editingUserId) {
        const res = await api.put(`/admin/users/${editingUserId}`, payload);
        setMessage(`Updated staff account: ${res.data.fullName}`);
      } else {
        const res = await api.post('/admin/users', payload);
        setMessage(`Created staff account: ${res.data.fullName} (${res.data.roleName})`);
      }
      resetUserForm();
      await loadAll();
    } catch (err) {
      setError(toUserMessage(err, 'Failed to save staff account.'));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteUser = async (u) => {
    if (!window.confirm(`Delete staff account for ${u.fullName} (${u.phoneNumber})?`)) return;
    setMessage('');
    setError('');
    try {
      const res = await api.delete(`/admin/users/${u._id}`);
      if (editingUserId === u._id) resetUserForm();
      setMessage(res.data.message);
      await loadAll();
    } catch (err) {
      setError(toUserMessage(err, 'Failed to delete staff account.'));
    }
  };

  const togglePermission = (resource, action) => {
    setRolePerms((prev) => {
      const current = prev[resource] || [];
      const next = current.includes(action)
        ? current.filter((a) => a !== action)
        : [...current, action];
      const copy = { ...prev };
      if (next.length > 0) copy[resource] = next;
      else delete copy[resource];
      return copy;
    });
  };

  const applyRolePreset = (preset) => {
    if (preset === 'security') {
      setRolePerms({
        department: ['read'],
        invitation: ['read_all'],
        gate: ['verify', 'checkin', 'request_entry'],
        history: ['read_all'],
      });
    } else if (preset === 'dept') {
      setRolePerms({
        department: ['read'],
        invitation: ['create', 'read_own', 'update_own', 'approve', 'reject'],
        history: ['read_own'],
      });
    } else if (preset === 'auditor') {
      setRolePerms({
        department: ['read'],
        history: ['read_all'],
      });
    } else {
      setRolePerms({});
    }
  };

  const resetRoleForm = () => {
    setEditingRoleSlug(null);
    setRoleSlug('');
    setRoleName('');
    setRoleDesc('');
    setRolePerms({});
  };

  const startEditRole = (r) => {
    setEditingRoleSlug(r.slug);
    setRoleSlug(r.slug);
    setRoleName(r.name);
    setRoleDesc(r.description || '');
    setRolePerms(r.permissions || {});
  };

  const handleSaveRole = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    setBusy(true);
    try {
      if (editingRoleSlug) {
        const res = await api.put(`/admin/roles/${editingRoleSlug}`, {
          name: roleName,
          description: roleDesc,
          permissions: rolePerms,
        });
        setMessage(`Updated RBAC role: ${res.data.name}`);
      } else {
        const res = await api.post('/admin/roles', {
          slug: roleSlug,
          name: roleName,
          description: roleDesc,
          permissions: rolePerms,
        });
        setMessage(`Created custom RBAC role: ${res.data.name} (${res.data.slug})`);
      }
      resetRoleForm();
      await loadAll();
    } catch (err) {
      setError(toUserMessage(err, 'Failed to save RBAC role.'));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRole = async (r) => {
    if (!window.confirm(`Delete custom role "${r.name}"?`)) return;
    setMessage('');
    setError('');
    try {
      const res = await api.delete(`/admin/roles/${r.slug}`);
      if (editingRoleSlug === r.slug) resetRoleForm();
      setMessage(res.data.message);
      await loadAll();
    } catch (err) {
      setError(toUserMessage(err, 'Failed to delete role.'));
    }
  };

  const handleSaveBot = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    setBusy(true);
    try {
      await api.put('/admin/bot', {
        telegramEnabled,
        telegramBotToken: telegramBotToken.trim() || undefined,
        telegramDefaultChatId,
        webhookEnabled,
        webhookUrl,
        webhookSecret: webhookSecret.trim() || undefined,
        notifyOnArrival,
        notifyOnDoorRequest,
        notifyOnInvitationCreated,
        notifyOnDecision,
        smsEnabled,
        smsProvider,
        smsApiUrl,
        smsApiKey: smsApiKey.trim() || undefined,
        smsSenderId,
        notifyGuestSmsOnApproval,
        notifyGuestSmsOnCheckIn,
        notifyGuestTelegramOnCheckIn,
      });
      setTelegramBotToken('');
      setWebhookSecret('');
      setSmsApiKey('');
      setMessage('Bot integration settings saved securely.');
      await loadAll();
    } catch (err) {
      setError(toUserMessage(err, 'Failed to save bot configuration.'));
    } finally {
      setBusy(false);
    }
  };

  const handleTestBot = async () => {
    setMessage('');
    setError('');
    setBusy(true);
    try {
      const res = await api.post('/admin/bot/test', { departmentId: testDeptId || undefined });
      if (res.data?.sent) {
        setMessage('Test notification delivered to configured bot channel(s).');
      } else {
        setError('Bot is not enabled or missing token/chat ID / webhook URL. Check delivery logs below.');
      }
      await loadAll();
    } catch (err) {
      setError(toUserMessage(err, 'Bot test failed.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div
        role="tablist"
        className="flex flex-wrap gap-1.5 bg-base-100 border border-base-300 rounded-2xl p-1.5"
      >
        <button
          type="button"
          role="tab"
          className={`btn btn-sm gap-1.5 min-h-10 ${section === 'departments' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => setSection('departments')}
        >
          <Building2 className="w-4 h-4" aria-hidden="true" />
          <span>Departments ({departments.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          className={`btn btn-sm gap-1.5 min-h-10 ${section === 'users' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => setSection('users')}
        >
          <Users className="w-4 h-4" aria-hidden="true" />
          <span>Staff Accounts ({users.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          className={`btn btn-sm gap-1.5 min-h-10 ${section === 'roles' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => setSection('roles')}
        >
          <KeyRound className="w-4 h-4" aria-hidden="true" />
          <span>Roles &amp; RBAC ({roles.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          className={`btn btn-sm gap-1.5 min-h-10 ${section === 'bot' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => setSection('bot')}
        >
          <Bot className="w-4 h-4" aria-hidden="true" />
          <span>Bot Integration</span>
        </button>
      </div>

      {message && (
        <div role="status" className="alert alert-success text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="alert alert-error text-sm">
          <span>{error}</span>
        </div>
      )}

      {/* SECTION 1: DEPARTMENTS */}
      {section === 'departments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveDepartment}
            className="card bg-base-100 border border-base-300 shadow-sm lg:col-span-5"
          >
            <div className="card-body p-5 gap-3">
              <h2 className="text-lg font-bold">
                {editingDeptId ? 'Edit Department' : 'Create Department'}
              </h2>
              <input
                className="input input-bordered w-full"
                placeholder="Department Name *"
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                required
              />
              <input
                className="input input-bordered w-full font-mono uppercase"
                placeholder="Short Code (e.g. ENG) *"
                value={deptCode}
                onChange={(e) => setDeptCode(e.target.value)}
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  className="input input-bordered w-full"
                  placeholder="Building"
                  value={building}
                  onChange={(e) => setBuilding(e.target.value)}
                />
                <input
                  className="input input-bordered w-full"
                  placeholder="Floor"
                  value={floor}
                  onChange={(e) => setFloor(e.target.value)}
                />
              </div>
              <input
                className="input input-bordered w-full font-mono text-sm"
                placeholder="Department Telegram Bot Chat ID (optional)"
                value={botChatId}
                onChange={(e) => setBotChatId(e.target.value)}
              />
              <div className="flex gap-2 justify-end pt-1">
                {editingDeptId && (
                  <Button variant="ghost" onClick={resetDeptForm}>
                    Cancel
                  </Button>
                )}
                <Button type="submit" loading={busy}>
                  {editingDeptId ? 'Save Department' : 'Add Department'}
                </Button>
              </div>
            </div>
          </form>

          <div className="card bg-base-100 border border-base-300 shadow-sm lg:col-span-7">
            <div className="card-body p-5 gap-3">
              <h2 className="text-lg font-bold">Departments ({departments.length})</h2>
              <div className="space-y-2">
                {departments.map((d) => (
                  <div
                    key={d._id}
                    className="flex items-center justify-between gap-3 flex-wrap rounded-xl bg-base-200/60 border border-base-300 px-3.5 py-2.5"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold">{d.name}</span>
                        <span className="badge badge-primary badge-soft font-mono font-bold">
                          {d.code}
                        </span>
                      </div>
                      <div className="text-xs text-base-content/70">
                        {[d.building, d.floor].filter(Boolean).join(' • ') || 'No location set'}
                        {d.botChatId ? ` • Bot Chat: ${d.botChatId}` : ''}
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        className="btn btn-xs btn-ghost gap-1"
                        onClick={() => {
                          setEditingDeptId(d._id);
                          setDeptName(d.name || '');
                          setDeptCode(d.code || '');
                          setBuilding(d.building || '');
                          setFloor(d.floor || '');
                          setBotChatId(d.botChatId || '');
                        }}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-xs btn-ghost text-error gap-1"
                        onClick={() => handleDeleteDepartment(d)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: STAFF USERS */}
      {section === 'users' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveUser}
            className="card bg-base-100 border border-base-300 shadow-sm lg:col-span-5"
          >
            <div className="card-body p-5 gap-3">
              <h2 className="text-lg font-bold">
                {editingUserId ? 'Edit Staff Account' : 'Create Staff Account'}
              </h2>
              <input
                className="input input-bordered w-full"
                placeholder="Full Name *"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
              <input
                className="input input-bordered w-full"
                placeholder="Phone Number (Login) *"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                required
              />
              <input
                type="email"
                className="input input-bordered w-full"
                placeholder="Email (optional)"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <div className="input input-bordered flex items-center gap-2 w-full pr-1">
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="grow bg-transparent outline-none"
                  placeholder={editingUserId ? 'New Password (blank = keep)' : 'Password (min 8 chars) *'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required={!editingUserId}
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-xs btn-square"
                  onClick={() => setShowPassword((p) => !p)}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <label className="form-control w-full">
                <span className="label-text text-xs font-semibold mb-1">RBAC Role *</span>
                <select
                  className="select select-bordered w-full"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                >
                  {roles.map((r) => (
                    <option key={r.slug} value={r.slug}>
                      {r.name} ({r.slug})
                    </option>
                  ))}
                </select>
              </label>

              <label className="form-control w-full">
                <span className="label-text text-xs font-semibold mb-1">
                  Department {role === 'department_lead' ? '*' : '(Optional)'}
                </span>
                <select
                  className="select select-bordered w-full"
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  required={role === 'department_lead'}
                >
                  <option value="">-- No Department --</option>
                  {departments.map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex gap-2 justify-end pt-1">
                {editingUserId && (
                  <Button variant="ghost" onClick={resetUserForm}>
                    Cancel
                  </Button>
                )}
                <Button type="submit" loading={busy}>
                  {editingUserId ? 'Save Changes' : 'Create Account'}
                </Button>
              </div>
            </div>
          </form>

          <div className="card bg-base-100 border border-base-300 shadow-sm lg:col-span-7">
            <div className="card-body p-5 gap-3">
              <h2 className="text-lg font-bold">Staff Accounts ({users.length})</h2>
              <div className="space-y-2">
                {users.map((u) => (
                  <div
                    key={u._id}
                    className="flex items-center justify-between gap-3 flex-wrap rounded-xl bg-base-200/60 border border-base-300 px-3.5 py-2.5"
                  >
                    <div>
                      <div className="font-bold">
                        {u.fullName}{' '}
                        <span className="font-mono text-xs font-normal text-base-content/70">
                          {u.phoneNumber}
                        </span>
                      </div>
                      <div className="text-xs text-base-content/70 flex items-center gap-1.5 flex-wrap mt-0.5">
                        <span className="badge badge-xs badge-primary badge-soft font-semibold">
                          {u.roleName || u.role}
                        </span>
                        {u.departmentId?.name && (
                          <span>
                            • {u.departmentId.name} ({u.departmentId.code})
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        className="btn btn-xs btn-ghost gap-1"
                        onClick={() => {
                          setEditingUserId(u._id);
                          setFullName(u.fullName || '');
                          setPhoneNumber(u.phoneNumber || '');
                          setEmail(u.email || '');
                          setPassword('');
                          setRole(u.role || 'department_lead');
                          setDepartmentId(u.departmentId?._id || '');
                        }}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-xs btn-ghost text-error gap-1"
                        onClick={() => handleDeleteUser(u)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: RBAC ROLES BUILDER */}
      {section === 'roles' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveRole}
            className="card bg-base-100 border border-base-300 shadow-sm lg:col-span-7"
          >
            <div className="card-body p-5 gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold">
                  {editingRoleSlug ? `Edit Role: ${editingRoleSlug}` : 'Create Custom RBAC Role'}
                </h2>
                <div className="flex gap-1.5 flex-wrap">
                  <button
                    type="button"
                    className="btn btn-xs btn-outline"
                    onClick={() => applyRolePreset('security')}
                  >
                    Security Preset
                  </button>
                  <button
                    type="button"
                    className="btn btn-xs btn-outline"
                    onClick={() => applyRolePreset('dept')}
                  >
                    Dept Preset
                  </button>
                  <button
                    type="button"
                    className="btn btn-xs btn-outline"
                    onClick={() => applyRolePreset('auditor')}
                  >
                    Auditor Preset
                  </button>
                  <button
                    type="button"
                    className="btn btn-xs btn-ghost"
                    onClick={() => applyRolePreset('clear')}
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  className="input input-bordered w-full font-mono text-sm"
                  placeholder="Role slug (e.g. front_desk) *"
                  value={roleSlug}
                  onChange={(e) => setRoleSlug(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
                  disabled={Boolean(editingRoleSlug)}
                  required
                />
                <input
                  className="input input-bordered w-full"
                  placeholder="Display Name (e.g. Front Desk) *"
                  value={roleName}
                  onChange={(e) => setRoleName(e.target.value)}
                  required
                />
              </div>

              <input
                className="input input-bordered w-full"
                placeholder="Role description"
                value={roleDesc}
                onChange={(e) => setRoleDesc(e.target.value)}
              />

              <div className="space-y-3">
                <div className="text-xs font-bold uppercase tracking-wide text-base-content/60">
                  Permissions Matrix
                </div>
                {Object.entries(catalog).map(([resource, def]) => (
                  <div key={resource} className="rounded-xl border border-base-300 bg-base-200/40 p-3">
                    <div className="font-semibold text-sm mb-2 flex items-center gap-1.5">
                      <Shield className="w-4 h-4 text-primary" aria-hidden="true" />
                      <span>{def.label}</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {Object.entries(def.actions).map(([action, label]) => {
                        const checked = (rolePerms[resource] || []).includes(action);
                        return (
                          <label key={action} className="flex items-center gap-2 cursor-pointer text-xs py-1">
                            <input
                              type="checkbox"
                              className="checkbox checkbox-xs checkbox-primary"
                              checked={checked}
                              disabled={editingRoleSlug === 'admin'}
                              onChange={() => togglePermission(resource, action)}
                            />
                            <span>{label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex gap-2 justify-end">
                {editingRoleSlug && (
                  <Button variant="ghost" onClick={resetRoleForm}>
                    Cancel Edit
                  </Button>
                )}
                <Button type="submit" loading={busy} disabled={editingRoleSlug === 'admin'}>
                  {editingRoleSlug ? 'Save Role Permissions' : 'Create Role'}
                </Button>
              </div>
            </div>
          </form>

          <div className="card bg-base-100 border border-base-300 shadow-sm lg:col-span-5">
            <div className="card-body p-5 gap-3">
              <h2 className="text-lg font-bold">Configured Roles ({roles.length})</h2>
              <div className="space-y-2.5">
                {roles.map((r) => {
                  const count = Object.values(r.permissions || {}).reduce(
                    (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
                    0
                  );
                  return (
                    <div
                      key={r.slug}
                      className="rounded-xl border border-base-300 bg-base-200/50 p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold flex items-center gap-2">
                            <span>{r.name}</span>
                            <span className="badge badge-xs badge-outline font-mono">{r.slug}</span>
                            {r.isSystem && <span className="badge badge-xs badge-ghost">System</span>}
                          </div>
                          {r.description && (
                            <p className="text-xs text-base-content/70 mt-0.5">{r.description}</p>
                          )}
                        </div>
                        <span className="badge badge-sm badge-primary badge-soft font-mono">
                          {count} perms
                        </span>
                      </div>

                      <div className="flex gap-1.5 justify-end">
                        <button
                          type="button"
                          className="btn btn-xs btn-ghost gap-1"
                          onClick={() => startEditRole(r)}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          {r.slug === 'admin' ? 'View' : 'Edit'}
                        </button>
                        {!r.isSystem && (
                          <button
                            type="button"
                            className="btn btn-xs btn-ghost text-error gap-1"
                            onClick={() => handleDeleteRole(r)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: BOT INTEGRATION */}
      {section === 'bot' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveBot}
            className="card bg-base-100 border border-base-300 shadow-sm lg:col-span-6"
          >
            <div className="card-body p-5 gap-4">
              <h2 className="text-lg font-bold">Bot Notification Channels</h2>

              <div className="rounded-xl border border-base-300 bg-base-200/40 p-4 space-y-3">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-bold text-sm">Telegram Bot Integration</span>
                  <input
                    type="checkbox"
                    className="toggle toggle-primary"
                    checked={telegramEnabled}
                    onChange={(e) => setTelegramEnabled(e.target.checked)}
                  />
                </label>

                <label className="form-control w-full">
                  <span className="label-text text-xs mb-1">
                    Bot Token {botConfig?.hasTelegramBotToken ? `(Saved: ${botConfig.telegramBotTokenMasked})` : ''}
                  </span>
                  <input
                    type="password"
                    className="input input-bordered input-sm w-full font-mono"
                    placeholder="123456:ABC-DEF... (leave blank to keep existing)"
                    value={telegramBotToken}
                    onChange={(e) => setTelegramBotToken(e.target.value)}
                  />
                </label>

                <label className="form-control w-full">
                  <span className="label-text text-xs mb-1">Default Security / Fallback Chat ID</span>
                  <input
                    className="input input-bordered input-sm w-full font-mono"
                    placeholder="-1001234567890 or user chat ID"
                    value={telegramDefaultChatId}
                    onChange={(e) => setTelegramDefaultChatId(e.target.value)}
                  />
                </label>
              </div>

              <div className="rounded-xl border border-base-300 bg-base-200/40 p-4 space-y-3">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-bold text-sm">Generic Webhook Bot</span>
                  <input
                    type="checkbox"
                    className="toggle toggle-secondary"
                    checked={webhookEnabled}
                    onChange={(e) => setWebhookEnabled(e.target.checked)}
                  />
                </label>

                <input
                  type="url"
                  className="input input-bordered input-sm w-full font-mono"
                  placeholder="https://bot.example.com/webhook"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                />
                <input
                  type="password"
                  className="input input-bordered input-sm w-full font-mono"
                  placeholder={
                    botConfig?.hasWebhookSecret
                      ? 'HMAC Secret (saved — leave blank to keep)'
                      : 'Optional HMAC-SHA256 Signing Secret'
                  }
                  value={webhookSecret}
                  onChange={(e) => setWebhookSecret(e.target.value)}
                />
              </div>

              <div className="rounded-xl border border-base-300 bg-base-200/40 p-4 space-y-3">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-bold text-sm">SMS Gateway (Guest Stay Pass)</span>
                  <input
                    type="checkbox"
                    className="toggle toggle-success"
                    checked={smsEnabled}
                    onChange={(e) => setSmsEnabled(e.target.checked)}
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    className="select select-bordered select-sm w-full"
                    value={smsProvider}
                    onChange={(e) => setSmsProvider(e.target.value)}
                  >
                    <option value="webhook">Generic SMS Webhook</option>
                    <option value="afromessage">AfroMessage (Ethiopia)</option>
                    <option value="twilio">Twilio SMS</option>
                  </select>
                  <input
                    className="input input-bordered input-sm w-full font-mono"
                    placeholder="Sender ID (e.g. GBI-GATE)"
                    value={smsSenderId}
                    onChange={(e) => setSmsSenderId(e.target.value)}
                  />
                </div>

                <input
                  type="url"
                  className="input input-bordered input-sm w-full font-mono"
                  placeholder="SMS API Endpoint URL"
                  value={smsApiUrl}
                  onChange={(e) => setSmsApiUrl(e.target.value)}
                />
                <input
                  type="password"
                  className="input input-bordered input-sm w-full font-mono"
                  placeholder={
                    botConfig?.hasSmsApiKey
                      ? `API Key Saved (${botConfig.smsApiKeyMasked}) — leave blank to keep`
                      : 'SMS API Key / Token'
                  }
                  value={smsApiKey}
                  onChange={(e) => setSmsApiKey(e.target.value)}
                />
                <div className="space-y-1 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      className="checkbox checkbox-xs checkbox-primary"
                      checked={notifyGuestSmsOnApproval}
                      onChange={(e) => setNotifyGuestSmsOnApproval(e.target.checked)}
                    />
                    <span>Send Stay ID via SMS when approved</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      className="checkbox checkbox-xs checkbox-primary"
                      checked={notifyGuestSmsOnCheckIn}
                      onChange={(e) => setNotifyGuestSmsOnCheckIn(e.target.checked)}
                    />
                    <span>Send Stay ID &amp; expiry via SMS when guest checks in</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      className="checkbox checkbox-xs checkbox-primary"
                      checked={notifyGuestTelegramOnCheckIn}
                      onChange={(e) => setNotifyGuestTelegramOnCheckIn(e.target.checked)}
                    />
                    <span>Send Stay ID via Telegram when guest Telegram Chat ID is provided</span>
                  </label>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-bold uppercase tracking-wide text-base-content/60">
                  Bot Trigger Events
                </div>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    className="checkbox checkbox-sm checkbox-primary"
                    checked={notifyOnArrival}
                    onChange={(e) => setNotifyOnArrival(e.target.checked)}
                  />
                  <span>Notify when a visitor arrives &amp; checks in at the gate</span>
                </label>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    className="checkbox checkbox-sm checkbox-primary"
                    checked={notifyOnDoorRequest}
                    onChange={(e) => setNotifyOnDoorRequest(e.target.checked)}
                  />
                  <span>Notify when door security submits a walk-in entry request</span>
                </label>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    className="checkbox checkbox-sm checkbox-primary"
                    checked={notifyOnDecision}
                    onChange={(e) => setNotifyOnDecision(e.target.checked)}
                  />
                  <span>Notify when an invitation is approved / sent back / denied</span>
                </label>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    className="checkbox checkbox-sm checkbox-primary"
                    checked={notifyOnInvitationCreated}
                    onChange={(e) => setNotifyOnInvitationCreated(e.target.checked)}
                  />
                  <span>Notify when a department submits a new invitation</span>
                </label>
              </div>

              <div className="flex flex-wrap gap-2 justify-between items-center pt-2">
                <div className="flex items-center gap-2">
                  <select
                    className="select select-bordered select-sm"
                    value={testDeptId}
                    onChange={(e) => setTestDeptId(e.target.value)}
                  >
                    <option value="">Default Chat</option>
                    {departments.map((d) => (
                      <option key={d._id} value={d._id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                  <Button size="sm" variant="outline" loading={busy} onClick={handleTestBot}>
                    <Send className="w-3.5 h-3.5" />
                    Test Bot
                  </Button>
                </div>

                <Button type="submit" loading={busy}>
                  Save Bot Settings
                </Button>
              </div>
            </div>
          </form>

          <div className="card bg-base-100 border border-base-300 shadow-sm lg:col-span-6">
            <div className="card-body p-5 gap-3">
              <h2 className="text-lg font-bold">Recent Bot Delivery Logs ({botLogs.length})</h2>
              {botLogs.length === 0 ? (
                <p className="text-sm text-base-content/60">No bot notifications dispatched yet.</p>
              ) : (
                <div className="space-y-2 max-h-[480px] overflow-y-auto">
                  {botLogs.map((log) => (
                    <div
                      key={log._id}
                      className="rounded-xl border border-base-300 bg-base-200/50 p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="badge badge-xs badge-outline font-mono uppercase">
                            {log.channel}
                          </span>
                          <span className="font-semibold">{log.event}</span>
                        </div>
                        <span
                          className={`badge badge-xs ${
                            log.status === 'sent' ? 'badge-success' : 'badge-error'
                          }`}
                        >
                          {log.status}
                        </span>
                      </div>
                      <div className="text-base-content/75 line-clamp-2">{log.messagePreview}</div>
                      {log.errorMessage && (
                        <div className="text-error font-mono">{log.errorMessage}</div>
                      )}
                      <div className="text-base-content/50 font-mono">
                        {log.recipient} • {new Date(log.createdAt).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
