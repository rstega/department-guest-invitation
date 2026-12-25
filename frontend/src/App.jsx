import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import api from './services/api';
import { authClient, hasPermission } from './lib/authClient';
import { LanguageProvider } from './lib/i18n';
import Navbar from './components/Navbar';
import ErrorBoundary from './components/ErrorBoundary';
import Login from './pages/Login';
import AdminDashboard from './pages/AdminDashboard';
import DepartmentDashboard from './pages/DepartmentDashboard';
import GatekeeperDashboard from './pages/GatekeeperDashboard';
import HistoryPage from './pages/HistoryPage';
import GuestLookup from './pages/GuestLookup';
import GuardKiosk from './pages/GuardKiosk';

function resolveDefaultTab(permissions) {
  if (
    hasPermission(permissions, 'gate', 'verify') ||
    hasPermission(permissions, 'gate', 'request_entry') ||
    hasPermission(permissions, 'invitation', 'read_all')
  ) {
    return 'gate';
  }
  if (
    hasPermission(permissions, 'invitation', 'create') ||
    hasPermission(permissions, 'invitation', 'read_own')
  ) {
    return 'department';
  }
  if (
    hasPermission(permissions, 'department', 'create') ||
    hasPermission(permissions, 'user', 'read') ||
    hasPermission(permissions, 'role', 'read')
  ) {
    return 'admin';
  }
  if (
    hasPermission(permissions, 'history', 'read_all') ||
    hasPermission(permissions, 'history', 'read_own')
  ) {
    return 'history';
  }
  return 'lookup';
}

function getInitialKioskParam() {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  return params.get('kiosk');
}

function isInitialLookupPath() {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return Boolean(params.get('pass'));
}

function isInitialKioskPath() {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.includes('guard-kiosk') || Boolean(getInitialKioskParam());
}

function AppShell() {
  const [kioskTokenParam] = useState(getInitialKioskParam);
  const [sessionState, setSessionState] = useState({ loading: true, user: null, permissions: {} });
  const [activeTab, setActiveTab] = useState(() =>
    isInitialKioskPath() ? 'kiosk' : isInitialLookupPath() ? 'lookup' : 'gate'
  );
  const [theme, setTheme] = useState(() => localStorage.getItem('gbi_theme') || 'corporate');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('gbi_theme', theme);
  }, [theme]);

  const hydrateSession = useCallback(async () => {
    try {
      const res = await api.get('/session');
      if (res.data?.authenticated && res.data.user) {
        const { user, permissions } = res.data;
        setSessionState({ loading: false, user, permissions });
        setActiveTab(resolveDefaultTab(permissions));
      } else {
        setSessionState({ loading: false, user: null, permissions: {} });
      }
    } catch {
      setSessionState({ loading: false, user: null, permissions: {} });
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    api
      .get('/session', { signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return;
        if (res.data?.authenticated && res.data.user) {
          const { user, permissions } = res.data;
          setSessionState({ loading: false, user, permissions });
          if (!isInitialLookupPath()) {
            setActiveTab(resolveDefaultTab(permissions));
          }
        } else {
          setSessionState({ loading: false, user: null, permissions: {} });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setSessionState({ loading: false, user: null, permissions: {} });
        }
      });
    return () => {
      controller.abort();
    };
  }, []);

  const handleLogout = async () => {
    await authClient.signOut().catch(() => {});
    await api.post('/guards/kiosk/lock').catch(() => {});
    setSessionState({ loading: false, user: null, permissions: {} });
    setActiveTab('gate');
  };

  const handleSwitchToKiosk = async (opts = {}) => {
    await api
      .post('/guards/terminals/switch', {
        label: opts.label || 'Main Gate Tablet',
        expiresInHours: opts.expiresInHours || 12,
      })
      .catch(() => {});
    setSessionState({ loading: false, user: null, permissions: {} });
    setActiveTab('kiosk');
  };

  const handleLockGuard = async () => {
    await api.post('/guards/kiosk/lock').catch(() => {});
    setSessionState({ loading: false, user: null, permissions: {} });
    setActiveTab('kiosk');
  };

  if (sessionState.loading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-base-200">
        <div className="text-center space-y-2">
          <span className="loading loading-spinner loading-lg text-primary" />
          <p className="text-sm text-base-content/70">Verifying session…</p>
        </div>
      </div>
    );
  }

  if (!sessionState.user && activeTab === 'kiosk') {
    return (
      <ErrorBoundary title="Guard kiosk error">
        <GuardKiosk
          tokenFromUrl={kioskTokenParam}
          onUnlockedLogin={({ user, permissions }) => {
            setSessionState({ loading: false, user, permissions });
            setActiveTab(resolveDefaultTab(permissions));
          }}
          onGoStaffLogin={() => setActiveTab('gate')}
        />
      </ErrorBoundary>
    );
  }

  if (!sessionState.user && activeTab === 'lookup') {
    return (
      <div className="min-h-[100dvh] bg-base-200 py-8 px-4">
        <div className="max-w-xl mx-auto mb-4 flex items-center justify-between">
          <h1 className="text-lg font-bold">Public Visitor Pass Lookup</h1>
          <button
            type="button"
            className="btn btn-sm btn-ghost gap-1.5"
            onClick={() => setActiveTab('gate')}
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Staff Login</span>
          </button>
        </div>
        <ErrorBoundary title="Lookup error">
          <GuestLookup />
        </ErrorBoundary>
      </div>
    );
  }

  if (!sessionState.user) {
    return (
      <ErrorBoundary title="Sign-in error">
        <Login
          onLogin={({ user, permissions }) => {
            setSessionState({ loading: false, user, permissions });
            setActiveTab(resolveDefaultTab(permissions));
          }}
          onOpenLookup={() => setActiveTab('lookup')}
          onOpenKiosk={() => setActiveTab('kiosk')}
        />
      </ErrorBoundary>
    );
  }

  const { user, permissions } = sessionState;

  return (
    <div className="min-h-[100dvh] bg-base-200 flex flex-col overflow-x-clip">
      <Navbar
        user={user}
        permissions={permissions}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onLogout={handleLogout}
        onSwitchToKiosk={() => void handleSwitchToKiosk()}
        onLockGuard={() => void handleLockGuard()}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'corporate' ? 'business' : 'corporate'))}
      />

      <main className="max-w-7xl w-full mx-auto px-3 sm:px-6 py-5 sm:py-6 flex-1">
        <ErrorBoundary title="Dashboard error" onReset={() => void hydrateSession()}>
          {activeTab === 'lookup' ? (
            <GuestLookup />
          ) : activeTab === 'admin' ? (
            <AdminDashboard />
          ) : activeTab === 'history' ? (
            <HistoryPage permissions={permissions} />
          ) : activeTab === 'department' ? (
            <DepartmentDashboard permissions={permissions} />
          ) : (
            <GatekeeperDashboard
              permissions={permissions}
              onSwitchToKiosk={(opts) => void handleSwitchToKiosk(opts)}
            />
          )}
        </ErrorBoundary>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AppShell />
    </LanguageProvider>
  );
}
