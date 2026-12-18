import { useState } from 'react';
import { AlertTriangle, CalendarX2, LogOut, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatShortDate } from '../../lib/format';
import { AppLoader } from './AppLoader';

export function SubscriptionExpiredScreen() {
  const { user, logout, refreshSession } = useAuth();
  const [checking, setChecking] = useState(false);

  const sub = user?.subscription;
  const isSuspended = sub?.effectiveStatus === 'SUSPENDED';

  async function handleRefresh() {
    setChecking(true);
    try {
      await refreshSession();
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="min-h-[100dvh] bg-white flex items-center justify-center px-4 py-8 pt-safe pb-safe">
      <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 shadow-sm text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-700 border border-rose-200">
          {isSuspended ? (
            <AlertTriangle className="h-6 w-6" />
          ) : (
            <CalendarX2 className="h-6 w-6" />
          )}
        </div>

        <h1 className="mt-4 text-lg font-bold text-slate-900">
          {isSuspended ? 'Subscription Suspended' : 'Pharmacy Subscription Expired'}
        </h1>
        <p className="mt-1 text-xs font-medium text-slate-500">
          {user?.pharmacyName ?? 'Pharmacy Store'} · @{user?.username}
        </p>

        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-3 text-xs text-rose-800 leading-relaxed">
          {sub?.message ??
            'Your pharmacy subscription has expired. Please contact the platform administrator to renew your plan.'}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 text-left text-xs">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="text-[11px] text-slate-500">Plan</div>
            <div className="mt-0.5 font-semibold text-slate-900">
              {sub?.plan ?? 'TRIAL'}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="text-[11px] text-slate-500">
              {isSuspended ? 'Status' : 'Expired On'}
            </div>
            <div className="mt-0.5 font-semibold text-rose-700">
              {isSuspended
                ? 'SUSPENDED'
                : sub?.endsAt
                  ? formatShortDate(sub.endsAt)
                  : 'Expired'}
            </div>
          </div>
        </div>

        {sub?.notes && (
          <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-[11px] text-slate-600">
            <span className="font-semibold text-slate-800">Admin Note:</span>{' '}
            {sub.notes}
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            disabled={checking}
            onClick={() => void handleRefresh()}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {checking ? (
              <>
                <AppLoader inline size="xs" className="text-white [&_svg]:text-white" />
                <span>Checking...</span>
              </>
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Check Renewal Status</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
