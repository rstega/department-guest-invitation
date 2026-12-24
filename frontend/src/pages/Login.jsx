import { useState } from 'react';
import { Eye, EyeOff, KeyRound, Languages, Lock, Phone, Search, ShieldCheck } from 'lucide-react';
import { authClient } from '../lib/authClient';
import { useI18n } from '../lib/i18nContext';
import api from '../services/api';
import { toUserMessage } from '../lib/errors';
import Button from '../components/Button';

export default function Login({ onLogin, onOpenLookup, onOpenKiosk }) {
  const { lang, toggleLang, t } = useI18n();
  const [identifier, setIdentifier] = useState('+251900000001');
  const [password, setPassword] = useState('admin1234');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const fillDemo = (id, pass) => {
    setIdentifier(id);
    setPassword(pass);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const cleanId = identifier.trim();
      const isEmail = cleanId.includes('@');
      const authRes = isEmail
        ? await authClient.signIn.email({ email: cleanId, password })
        : await authClient.signIn.username({ username: cleanId.toLowerCase(), password });

      if (authRes?.error) {
        setError(authRes.error.message || 'Invalid phone number/email or password.');
        return;
      }

      const meRes = await api.get('/me');
      onLogin(meRes.data);
    } catch (err) {
      setError(toUserMessage(err, 'Sign in failed. Please check your credentials.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] flex items-center justify-center px-4 py-10 bg-base-200">
      <div className="w-full max-w-md space-y-4">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={toggleLang}
            className="btn btn-sm btn-ghost gap-1.5 font-semibold"
          >
            <Languages className="w-4 h-4" aria-hidden="true" />
            <span>{lang === 'en' ? 'አማርኛ' : 'English'}</span>
          </button>
        </div>

        <div className="card bg-base-100 border border-base-300 shadow-sm">
          <div className="card-body p-6 sm:p-8 gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-primary text-primary-content flex items-center justify-center shrink-0">
                <ShieldCheck className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight">{t('loginTitle')}</h1>
                <p className="text-xs text-base-content/70">{t('loginSubtitle')}</p>
              </div>
            </div>

            {error && (
              <div role="alert" className="alert alert-error py-2.5 text-sm">
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              <label className="form-control w-full">
                <span className="label-text font-semibold text-sm mb-1">{t('phoneOrEmail')}</span>
                <div className="input input-bordered flex items-center gap-2 w-full">
                  <Phone className="w-4 h-4 text-base-content/50 shrink-0" aria-hidden="true" />
                  <input
                    type="text"
                    className="grow bg-transparent outline-none"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="+2519... or email@gbi.local"
                    autoComplete="username"
                    required
                  />
                </div>
              </label>

              <label className="form-control w-full">
                <span className="label-text font-semibold text-sm mb-1">{t('password')}</span>
                <div className="input input-bordered flex items-center gap-2 w-full pr-1">
                  <Lock className="w-4 h-4 text-base-content/50 shrink-0" aria-hidden="true" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="grow bg-transparent outline-none"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="btn btn-ghost btn-xs btn-square"
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>

              <Button type="submit" variant="primary" loading={loading} className="w-full mt-2">
                {loading ? t('signingIn') : t('signIn')}
              </Button>
            </form>

            <div className="pt-3 border-t border-base-300 space-y-2">
              <div className="text-xs font-medium text-base-content/60">{t('quickSeed')}</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  className="btn btn-xs btn-outline"
                  onClick={() => fillDemo('+251900000001', 'admin1234')}
                >
                  Admin
                </button>
                <button
                  type="button"
                  className="btn btn-xs btn-outline"
                  onClick={() => fillDemo('+251900000002', 'lead1234')}
                >
                  Dept Lead (ENG)
                </button>
                <button
                  type="button"
                  className="btn btn-xs btn-outline"
                  onClick={() => fillDemo('+251900000003', 'gate1234')}
                >
                  Gatekeeper
                </button>
                <button
                  type="button"
                  className="btn btn-xs btn-outline"
                  onClick={() => fillDemo('+251900000004', 'sec12345')}
                >
                  Lead Security
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <button type="button" className="btn btn-ghost btn-sm gap-1.5" onClick={onOpenLookup}>
            <Search className="w-4 h-4" aria-hidden="true" />
            <span>{t('visitorCheckPass')}</span>
          </button>
          <button type="button" className="btn btn-ghost btn-sm gap-1.5" onClick={onOpenKiosk}>
            <KeyRound className="w-4 h-4" aria-hidden="true" />
            <span>{t('guardKioskLink')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
