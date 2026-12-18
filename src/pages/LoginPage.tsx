import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Cross,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../lib/api';
import { AppLoader } from '../components/common/AppLoader';
import {
  DesktopPharmacyIllustration,
  MobilePharmacySvg,
} from '../components/auth/LoginArtwork';

export function LoginPage() {
  const { login, isAuthenticated, isSuperAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/';

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to={isSuperAdmin ? '/super-admin' : from} replace />;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const signedInUser = await login(username, password);
      if (signedInUser.role === 'SUPER_ADMIN') {
        navigate('/super-admin', { replace: true });
      } else {
        navigate(from === '/super-admin' ? '/' : from, { replace: true });
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-[100dvh] bg-white text-slate-900 pt-safe pb-safe flex flex-col justify-center">
      <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Desktop Illustration & Pharmacy Overview */}
          <div className="hidden lg:col-span-6 lg:flex lg:flex-col lg:items-start lg:justify-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50/70 px-3 py-1 text-[11px] font-semibold text-teal-800">
              <ShieldCheck className="h-3.5 w-3.5 text-teal-700" />
              Retail Pharmacy Management PWA
            </div>

            <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-900">
              Simple billing, batch stock, and daily ledgers.
            </h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-500">
              Manage purchases, FEFO expiry alerts, POS billing, and supplier/customer balances in one workspace built for retail pharmacies.
            </p>

            <div className="mt-6 flex w-full justify-center lg:justify-start">
              <DesktopPharmacyIllustration />
            </div>

            <div className="mt-4 flex flex-wrap gap-2 text-xs font-medium text-slate-600">
              <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1">
                FEFO Batch Tracking
              </span>
              <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1">
                Fast POS &amp; GST Invoices
              </span>
              <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1">
                Daily Cash Closing
              </span>
            </div>
          </div>

          {/* Login Form Column */}
          <div className="mx-auto w-full max-w-[420px] lg:col-span-6 lg:max-w-md">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-8 shadow-sm">
              {/* Mobile compact SVG header */}
              <div className="mb-4 flex flex-col items-center lg:hidden">
                <MobilePharmacySvg />
              </div>

              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white shadow-xs">
                  <Cross className="h-5 w-5" />
                </div>
                <div>
                  <h1 className="text-lg font-bold tracking-tight text-slate-900">
                    MedDesk Pharmacy
                  </h1>
                  <p className="text-xs text-slate-500">
                    Sign in with your account to continue
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="login-username"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Username
                  </label>
                  <div className="relative mt-1.5">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="login-username"
                      type="text"
                      required
                      autoFocus
                      autoCapitalize="none"
                      autoCorrect="off"
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Enter your username"
                      className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-base text-slate-900 placeholder:text-slate-400 transition focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15 sm:text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Password
                  </label>
                  <div className="relative mt-1.5">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-10 text-base text-slate-900 placeholder:text-slate-400 transition focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15 sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <AppLoader inline size="xs" className="text-white [&_svg]:text-white" />
                      <span>Signing in...</span>
                    </>
                  ) : (
                    <>
                      <span>Sign In</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
                New pharmacy store?{' '}
                <Link
                  to="/register"
                  className="font-semibold text-teal-700 hover:text-teal-800 hover:underline"
                >
                  Register Pharmacy
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
