import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  Clock,
  FileCheck2,
  PackageX,
  RefreshCw,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import { formatShortDate, formatUnitStock } from '../../lib/format';
import { getExpiryBadgeProps } from '../documents/documentConstants';
import type {
  DocumentExpiryAlertsResponse,
  InventoryAlertsResponse,
} from '../../types/pharmacy';

type AlertTab = 'low-stock' | 'near-expiry' | 'expired' | 'documents';

export function HeaderAlertsButton() {
  const { user } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<AlertTab>('low-stock');
  const containerRef = useRef<HTMLDivElement | null>(null);

  const { data, isFetching, refetch } = useQuery({
    queryKey: ['inventory-alerts', user?.pharmacyId],
    queryFn: () => apiFetch<InventoryAlertsResponse>('/inventory/alerts'),
    enabled: Boolean(user?.pharmacyId),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });

  const docAlertsQuery = useQuery({
    queryKey: ['document-alerts', user?.pharmacyId],
    queryFn: () => apiFetch<DocumentExpiryAlertsResponse>('/documents/alerts'),
    enabled: Boolean(user?.pharmacyId),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!open) return;
    function onMouseDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function handleToggle() {
    if (!open && (data || docAlertsQuery.data)) {
      if ((data?.counts.expired ?? 0) > 0) setActiveTab('expired');
      else if ((docAlertsQuery.data?.counts.total ?? 0) > 0) setActiveTab('documents');
      else if ((data?.counts.nearExpiry ?? 0) > 0) setActiveTab('near-expiry');
      else setActiveTab('low-stock');
    }
    setOpen((v) => !v);
  }

  const docsCount = docAlertsQuery.data?.counts.total ?? 0;
  const total = (data?.counts.total ?? 0) + docsCount;
  const hasExpired =
    (data?.counts.expired ?? 0) > 0 || (docAlertsQuery.data?.counts.expired ?? 0) > 0;
  const hasWarnings = total > 0;
  const docAlertItems = [
    ...(docAlertsQuery.data?.expiredDocuments ?? []),
    ...(docAlertsQuery.data?.expiringSoonDocuments ?? []),
  ];

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Stock and expiry alerts"
        aria-expanded={open}
        title="Stock & Expiry Alerts (Low Stock, Near Expiry, Expired)"
        className={`relative inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
          open
            ? 'border-teal-600 bg-teal-50 text-teal-800'
            : hasExpired
              ? 'border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100/70'
              : hasWarnings
                ? 'border-amber-200 bg-amber-50/70 text-amber-700 hover:bg-amber-100/70'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
        }`}
      >
        <Bell className="h-4 w-4" />
        {total > 0 && (
          <span
            className={`absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none text-white shadow-xs ${
              hasExpired ? 'bg-rose-600' : 'bg-amber-600'
            }`}
          >
            {total > 99 ? '99+' : total}
          </span>
        )}
      </button>

      {open && (
        <>
          {/* Mobile backdrop */}
          <div
            className="fixed inset-0 z-40 bg-slate-900/35 sm:hidden"
            onClick={() => setOpen(false)}
          />

          <div
            role="dialog"
            aria-label="Stock and Expiry Alerts"
            className="fixed inset-x-3 top-14 z-50 flex max-h-[78dvh] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-10 sm:w-[420px] sm:max-h-[520px]"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <div>
                <h3 className="text-xs font-bold text-slate-900">
                  Stock &amp; Expiry Alerts ({total})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Near-expiry window: next {data?.nearExpiryDays ?? 90} days
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    void refetch();
                    void docAlertsQuery.refetch();
                  }}
                  title="Refresh alerts"
                  className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      isFetching || docAlertsQuery.isFetching ? 'animate-spin' : ''
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close alerts"
                  className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid shrink-0 grid-cols-4 gap-1 border-b border-slate-200 bg-white p-1.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setActiveTab('low-stock')}
                className={`flex items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 transition-colors ${
                  activeTab === 'low-stock'
                    ? 'bg-sky-100 text-sky-900'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <AlertTriangle className="h-3 w-3 text-sky-700 shrink-0" />
                <span className="truncate">Low ({data?.counts.lowStock ?? 0})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('near-expiry')}
                className={`flex items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 transition-colors ${
                  activeTab === 'near-expiry'
                    ? 'bg-amber-100 text-amber-900'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Clock className="h-3 w-3 text-amber-700 shrink-0" />
                <span className="truncate">Near ({data?.counts.nearExpiry ?? 0})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('expired')}
                className={`flex items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 transition-colors ${
                  activeTab === 'expired'
                    ? 'bg-rose-100 text-rose-900'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <PackageX className="h-3 w-3 text-rose-700 shrink-0" />
                <span className="truncate">Exp ({data?.counts.expired ?? 0})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('documents')}
                className={`flex items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 transition-colors ${
                  activeTab === 'documents'
                    ? 'bg-teal-100 text-teal-900'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <FileCheck2 className="h-3 w-3 text-teal-700 shrink-0" />
                <span className="truncate">Docs ({docsCount})</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {activeTab === 'low-stock' &&
                ((data?.lowStockMedicines ?? []).length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-slate-400">
                    All medicines are above minimum stock levels.
                  </p>
                ) : (
                  data!.lowStockMedicines.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">
                          {m.name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {m.code} · Min: {m.minStockLevel} {m.baseUnit}s
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-900">
                        {formatUnitStock(
                          m.available,
                          m.conversionFactor,
                          m.sellingUnit,
                          m.baseUnit,
                        )}
                      </span>
                    </div>
                  ))
                ))}

              {activeTab === 'near-expiry' &&
                ((data?.nearExpiryBatches ?? []).length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-slate-400">
                    No batches expiring within the next {data?.nearExpiryDays ?? 90} days.
                  </p>
                ) : (
                  data!.nearExpiryBatches.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">
                          {b.medicineName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Batch <span className="font-mono">{b.batchNumber}</span> · Exp{' '}
                          {formatShortDate(b.expiryDate)}
                          {b.daysRemaining !== undefined
                            ? ` (${b.daysRemaining}d left)`
                            : ''}
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                        {b.availableBaseUnits} {b.baseUnit}s
                      </span>
                    </div>
                  ))
                ))}

              {activeTab === 'expired' &&
                ((data?.expiredBatches ?? []).length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-slate-400">
                    No expired stock remaining on shelves.
                  </p>
                ) : (
                  data!.expiredBatches.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">
                          {b.medicineName}
                        </div>
                        <div className="text-[11px] text-rose-700">
                          Batch <span className="font-mono">{b.batchNumber}</span> · Expired{' '}
                          {formatShortDate(b.expiryDate)}
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-900">
                        {b.availableBaseUnits} {b.baseUnit}s
                      </span>
                    </div>
                  ))
                ))}

              {activeTab === 'documents' &&
                (docAlertItems.length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-slate-400">
                    No expired or expiring pharmacy documents.
                  </p>
                ) : (
                  docAlertItems.map((doc) => {
                    const badge = getExpiryBadgeProps(doc.expiryStatus, doc.daysRemaining);
                    return (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs hover:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            {doc.title}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {doc.documentNumber ? `#${doc.documentNumber} · ` : ''}
                            Exp {doc.expiryDate ? formatShortDate(doc.expiryDate) : '—'}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.badgeClass}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                    );
                  })
                ))}
            </div>

            <div className="flex shrink-0 items-center justify-between border-t border-slate-200 bg-slate-50 px-3.5 py-2 text-[11px]">
              <Link
                to={
                  activeTab === 'documents'
                    ? '/documents'
                    : activeTab === 'expired'
                      ? '/inventory?filter=expired'
                      : activeTab === 'near-expiry'
                        ? '/inventory?filter=near-expiry'
                        : '/inventory?tab=medicines&lowStock=true'
                }
                onClick={() => setOpen(false)}
                className="font-semibold text-teal-700 hover:underline"
              >
                {activeTab === 'documents' ? 'Open Documents →' : 'Open in Inventory →'}
              </Link>
              <Link
                to={activeTab === 'documents' ? '/settings?tab=integrations' : '/purchases'}
                onClick={() => setOpen(false)}
                className="font-medium text-slate-600 hover:text-slate-900"
              >
                {activeTab === 'documents' ? 'Cloudinary Settings' : 'Reorder Stock'}
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
