import { useState } from 'react';
import {
  Building2,
  ChevronDown,
  History,
  KeyRound,
  Languages,
  Lock,
  LogOut,
  Menu,
  Moon,
  Search,
  ShieldCheck,
  Sliders,
  Sun,
  UserCheck,
  X,
} from 'lucide-react';
import { hasPermission } from '../lib/authClient';
import { useI18n } from '../lib/i18nContext';

export default function Navbar({
  user,
  permissions,
  activeTab,
  setActiveTab,
  onLogout,
  onSwitchToKiosk,
  onLockGuard,
  theme,
  onToggleTheme,
}) {
  const { lang, toggleLang, t } = useI18n();
  const [mobileOpen, setMobileOpen] = useState(false);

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

  const canManageKiosk = hasPermission(permissions, 'guard_kiosk', 'manage_token');

  const navItems = [
    canGate && { id: 'gate', label: t('navGate'), Icon: ShieldCheck },
    canDept && { id: 'department', label: t('navDept'), Icon: Building2 },
    canHistory && { id: 'history', label: t('navHistory'), Icon: History },
    canAdmin && { id: 'admin', label: t('navAdmin'), Icon: Sliders },
    { id: 'lookup', label: t('navLookup'), Icon: Search },
  ].filter(Boolean);

  const selectTab = (id) => {
    setActiveTab(id);
    setMobileOpen(false);
  };

  return (
    <header className="bg-base-100 border-b border-base-300 sticky top-0 z-30 w-full">
      <div className="max-w-7xl mx-auto px-2.5 sm:px-6 h-14 sm:h-16 grid grid-cols-[auto_1fr_auto] lg:flex items-center justify-between gap-2">
        {/* Left: Mobile Drawer Button (or Brand on Desktop) */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            aria-label={mobileOpen ? 'Close menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="btn btn-ghost btn-square btn-sm lg:hidden min-h-10 min-w-10"
            onClick={() => setMobileOpen((o) => !o)}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={() => selectTab(navItems[0]?.id || 'gate')}
            className="hidden lg:flex items-center gap-2 font-bold text-base tracking-tight whitespace-nowrap"
          >
            <span className="w-9 h-9 rounded-xl bg-primary text-primary-content flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" aria-hidden="true" />
            </span>
            <span>{t('brand')}</span>
          </button>

          <span className="hidden md:inline-flex badge badge-primary badge-soft text-[11px] font-bold uppercase whitespace-nowrap">
            {user.roleName || user.role?.replace('_', ' ')}
          </span>
        </div>

        {/* Center: Centered Brand on Small/Tablet Screens + Desktop Horizontal Nav */}
        <div className="flex justify-center min-w-0">
          <button
            type="button"
            onClick={() => selectTab(navItems[0]?.id || 'gate')}
            className="flex lg:hidden items-center justify-center gap-1.5 font-bold text-sm sm:text-base tracking-tight whitespace-nowrap truncate"
          >
            <span className="w-8 h-8 rounded-lg bg-primary text-primary-content flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="truncate">{t('brand')}</span>
          </button>

          <nav
            className="hidden lg:flex items-center gap-1 bg-base-200/70 p-1 rounded-xl border border-base-300"
            aria-label="Primary navigation"
          >
            {navItems.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => selectTab(id)}
                className={`btn btn-sm gap-1.5 whitespace-nowrap rounded-lg ${
                  activeTab === id ? 'btn-primary shadow-xs' : 'btn-ghost'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </nav>
        </div>

        {/* Right: Language, Theme, Account Dropdown */}
        <div className="flex items-center justify-end gap-1 shrink-0">
          <button
            type="button"
            onClick={toggleLang}
            aria-label="Switch language"
            className="btn btn-sm btn-ghost gap-1 px-2 min-h-10 font-semibold whitespace-nowrap"
          >
            <Languages className="w-4 h-4" aria-hidden="true" />
            <span className="text-xs">{lang === 'en' ? 'አማ' : 'EN'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'corporate' ? 'dark' : 'light'} theme`}
            className="btn btn-sm btn-ghost btn-square min-h-10"
          >
            {theme === 'corporate' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>

          <div className="dropdown dropdown-end">
            <button
              type="button"
              tabIndex={0}
              aria-label="Account menu"
              className="btn btn-sm btn-outline border-base-300 gap-1.5 px-2 min-h-10 max-w-[170px]"
            >
              {user.photoDataUrl ? (
                <img
                  src={user.photoDataUrl}
                  alt={user.fullName}
                  className="w-6 h-6 rounded-full object-cover shrink-0"
                />
              ) : (
                <span className="w-6 h-6 rounded-full bg-primary/15 text-primary text-xs font-bold flex items-center justify-center shrink-0">
                  {user.fullName?.charAt(0)?.toUpperCase() || 'U'}
                </span>
              )}
              <span className="truncate hidden sm:inline text-xs font-semibold">{user.fullName}</span>
              <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-60" aria-hidden="true" />
            </button>

            <ul
              tabIndex={0}
              className="dropdown-content menu bg-base-100 rounded-2xl border border-base-300 z-40 w-64 p-2 shadow-lg mt-2 space-y-1"
            >
              <li className="px-3 py-2 border-b border-base-200 pointer-events-none">
                <div className="flex flex-col items-start gap-0.5 p-0">
                  <span className="font-bold text-sm">{user.fullName}</span>
                  <span className="text-xs text-base-content/65">
                    {user.roleName || user.role}
                    {deptLabel ? ` • ${deptLabel}` : ''}
                  </span>
                </div>
              </li>

              {user.isGuardKioskSession ? (
                <li>
                  <button type="button" onClick={onLockGuard} className="text-warning font-medium">
                    <Lock className="w-4 h-4" />
                    <span>{t('lockGuard')}</span>
                  </button>
                </li>
              ) : (
                canManageKiosk && (
                  <li>
                    <button type="button" onClick={onSwitchToKiosk} className="text-primary font-medium">
                      <KeyRound className="w-4 h-4" />
                      <span>{t('switchToKiosk')}</span>
                    </button>
                  </li>
                )
              )}

              <li>
                <button type="button" onClick={onLogout} className="text-error font-medium">
                  <LogOut className="w-4 h-4" />
                  <span>{t('signOut')}</span>
                </button>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Tablet / Mobile Navigation Drawer */}
      {mobileOpen && (
        <nav
          className="lg:hidden border-t border-base-300 bg-base-100 px-3 py-3 space-y-2"
          aria-label="Mobile navigation"
        >
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="badge badge-primary badge-soft text-[11px] font-bold uppercase">
              {user.roleName || user.role?.replace('_', ' ')}
            </span>
            {deptLabel && <span className="text-xs text-base-content/70 font-medium truncate">{deptLabel}</span>}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {navItems.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => selectTab(id)}
                className={`btn btn-sm justify-start gap-2 min-h-11 ${
                  activeTab === id ? 'btn-primary' : 'btn-ghost bg-base-200/60'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
