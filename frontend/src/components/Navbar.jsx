import {
  Building2,
  History,
  LogOut,
  Moon,
  Search,
  ShieldCheck,
  Sliders,
  Sun,
  UserCheck,
} from 'lucide-react';
import { hasPermission } from '../lib/authClient';

export default function Navbar({
  user,
  permissions,
  activeTab,
  setActiveTab,
  onLogout,
  theme,
  onToggleTheme,
}) {
  const deptLabel = user?.departmentId?.name
    ? `${user.departmentId.name} (${user.departmentId.code})`
    : null;

  const canGate =
    hasPermission(permissions, 'gate', 'verify') ||
    hasPermission(permissions, 'gate', 'checkin') ||
    hasPermission(permissions, 'gate', 'request_entry') ||
    hasPermission(permissions, 'invitation', 'read_all');

  const canDept =
    hasPermission(permissions, 'invitation', 'create') ||
    hasPermission(permissions, 'invitation', 'read_own');

  const canAdmin =
    hasPermission(permissions, 'department', 'create') ||
    hasPermission(permissions, 'user', 'read') ||
    hasPermission(permissions, 'role', 'read') ||
    hasPermission(permissions, 'bot', 'read');

  const canHistory =
    hasPermission(permissions, 'history', 'read_own') ||
    hasPermission(permissions, 'history', 'read_all');

  const navItems = [
    canGate && { id: 'gate', label: 'Gate & Security', Icon: ShieldCheck },
    canDept && { id: 'department', label: 'Department', Icon: Building2 },
    canHistory && { id: 'history', label: 'History', Icon: History },
    canAdmin && { id: 'admin', label: 'Admin & RBAC', Icon: Sliders },
    { id: 'lookup', label: 'Pass Lookup', Icon: Search },
  ].filter(Boolean);

  return (
    <header className="navbar bg-base-100 border-b border-base-300 sticky top-0 z-30 px-3 sm:px-6 gap-2 flex-wrap">
      <div className="flex-1 min-w-0 flex items-center gap-2.5 flex-wrap">
        <div className="flex items-center gap-2 font-bold text-base sm:text-lg tracking-tight">
          <span className="w-8 h-8 rounded-lg bg-primary text-primary-content flex items-center justify-center shrink-0">
            <UserCheck className="w-4 h-4" aria-hidden="true" />
          </span>
          <span className="truncate">GBI Gate &amp; Visitor Access</span>
        </div>

        <span className="badge badge-primary badge-soft font-semibold uppercase text-xs">
          {user.roleName || user.role?.replace('_', ' ')}
        </span>
        {deptLabel && (
          <span className="badge badge-outline text-xs font-medium hidden sm:inline-flex">
            {deptLabel}
          </span>
        )}
      </div>

      <nav className="flex items-center gap-1.5 flex-wrap" aria-label="Primary navigation">
        {navItems.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`btn btn-sm gap-1.5 ${
              activeTab === id ? 'btn-primary' : 'btn-ghost'
            }`}
          >
            <Icon className="w-4 h-4" aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}

        <div className="divider divider-horizontal mx-0.5 hidden sm:flex" />

        <span className="text-xs font-medium text-base-content/75 hidden md:inline px-1">
          {user.fullName}
        </span>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'corporate' ? 'dark' : 'light'} theme`}
          className="btn btn-sm btn-ghost btn-square"
        >
          {theme === 'corporate' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
        </button>

        <button type="button" onClick={onLogout} className="btn btn-sm btn-outline btn-error gap-1.5">
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </nav>
    </header>
  );
}
