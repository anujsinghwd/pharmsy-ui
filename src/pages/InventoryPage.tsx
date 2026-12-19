import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  FileSpreadsheet,
  History,
  Layers,
  PackagePlus,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { formatINR, formatShortDate, formatUnitStock } from '../lib/format';
import { StockAdjustmentModal } from '../components/inventory/StockAdjustmentModal';
import { OpeningStockModal } from '../components/inventory/OpeningStockModal';
import { OpeningStockImportModal } from '../components/inventory/OpeningStockImportModal';
import { PaginationControls } from '../components/common/PaginationControls';
import { AppLoader } from '../components/common/AppLoader';
import {
  toPaginationControlsProps,
  useServerPagination,
} from '../hooks/usePagination';
import type {
  BatchWithMedicine,
  MedicineStockSummary,
  PaginatedResponse,
  StockMovementRecord,
} from '../types/pharmacy';

type InventoryTab = 'batches' | 'medicines' | 'movements' | 'adjustments';
type BatchFilter = 'all' | 'near-expiry' | 'expired';

export function InventoryPage() {
  const { user } = useAuth();
  const canAdjust =
    user?.role === 'OWNER' ||
    user?.role === 'PHARMACIST' ||
    user?.role === 'STOCK_MANAGER';

  const [searchParams] = useSearchParams();
  const initialFilter = (searchParams.get('filter') as BatchFilter) || 'all';
  const initialTab = searchParams.get('tab') as InventoryTab | null;
  const initialLowStock = searchParams.get('lowStock') === 'true';

  const [tab, setTab] = useState<InventoryTab>(
    initialTab === 'medicines' ||
      initialTab === 'movements' ||
      initialTab === 'adjustments'
      ? initialTab
      : 'batches',
  );
  const [batchFilter, setBatchFilter] = useState<BatchFilter>(
    initialFilter === 'near-expiry' || initialFilter === 'expired' ? initialFilter : 'all',
  );
  const [lowStockOnly, setLowStockOnly] = useState(initialLowStock);

  useEffect(() => {
    const paramFilter = searchParams.get('filter');
    const paramTab = searchParams.get('tab');
    const paramLowStock = searchParams.get('lowStock');

    if (paramFilter === 'near-expiry' || paramFilter === 'expired' || paramFilter === 'all') {
      setTab('batches');
      setBatchFilter(paramFilter);
    } else if (paramTab === 'medicines') {
      setTab('medicines');
      if (paramLowStock === 'true') {
        setLowStockOnly(true);
      }
    }
  }, [searchParams]);
  const [movementTypeFilter, setMovementTypeFilter] = useState('');
  const [query, setQuery] = useState('');
  const [adjustingBatch, setAdjustingBatch] = useState<BatchWithMedicine | null>(null);
  const [openingStockOpen, setOpeningStockOpen] = useState(false);
  const [importStockOpen, setImportStockOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const batchesPage = useServerPagination(`${tab}|${batchFilter}|${query}`);
  const medStockPage = useServerPagination(`${tab}|${lowStockOnly}|${query}`);
  const movementsPage = useServerPagination(`${tab}|${movementTypeFilter}`);

  const { data: batchesRes, isLoading: loadingBatches } = useQuery({
    queryKey: ['inventory-batches', batchFilter, query, batchesPage.page],
    queryFn: () => {
      const params = new URLSearchParams({
        filter: batchFilter,
        page: String(batchesPage.page),
        pageSize: String(batchesPage.pageSize),
      });
      if (query.trim()) params.set('q', query.trim());
      return apiFetch<PaginatedResponse<BatchWithMedicine>>(
        `/inventory/batches?${params.toString()}`,
      );
    },
    placeholderData: (prev) => prev,
    enabled: tab === 'batches',
  });

  const { data: medStockRes, isLoading: loadingMedicines } = useQuery({
    queryKey: ['inventory-medicines', lowStockOnly, query, medStockPage.page],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(medStockPage.page),
        pageSize: String(medStockPage.pageSize),
      });
      if (lowStockOnly) params.set('lowStockOnly', 'true');
      if (query.trim()) params.set('q', query.trim());
      return apiFetch<PaginatedResponse<MedicineStockSummary>>(
        `/inventory/medicines?${params.toString()}`,
      );
    },
    placeholderData: (prev) => prev,
    enabled: tab === 'medicines',
  });

  const activeMovementType = tab === 'adjustments' ? 'ADJUSTMENTS' : movementTypeFilter;

  const { data: movementsRes, isLoading: loadingMovements } = useQuery({
    queryKey: ['inventory-movements', activeMovementType, movementsPage.page],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(movementsPage.page),
        pageSize: String(movementsPage.pageSize),
      });
      if (activeMovementType) params.set('type', activeMovementType);
      return apiFetch<PaginatedResponse<StockMovementRecord>>(
        `/inventory/movements?${params.toString()}`,
      );
    },
    placeholderData: (prev) => prev,
    enabled: tab === 'movements' || tab === 'adjustments',
  });

  const batches = batchesRes?.items ?? [];
  const medicineStock = medStockRes?.items ?? [];
  const movements = movementsRes?.items ?? [];

  return (
    <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Batch-wise Inventory</h1>
          <p className="text-xs text-slate-500">
            View batch &amp; medicine stock, opening stock onboarding, alerts, adjustments, and movements.
          </p>
        </div>

        {canAdjust && (
          <div className="flex w-full sm:w-auto items-center gap-2">
            <button
              type="button"
              onClick={() => setImportStockOpen(true)}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-teal-700" />
              Import Stock
            </button>
            <button
              type="button"
              onClick={() => setOpeningStockOpen(true)}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-teal-800"
            >
              <PackagePlus className="h-3.5 w-3.5" />
              Opening Stock
            </button>
          </div>
        )}
      </div>

      <div className="flex shrink-0 gap-1.5 overflow-x-auto no-scrollbar border-b border-slate-200 pb-2">
        {(
          [
            { id: 'batches', label: 'Batch-wise Stock', icon: Layers },
            { id: 'medicines', label: 'Medicine-wise & Low Stock', icon: Boxes },
            { id: 'movements', label: 'Stock Movement History', icon: History },
            { id: 'adjustments', label: 'Adjustment History', icon: SlidersHorizontal },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === t.id
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {notice && (
        <div className="flex shrink-0 items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {(tab === 'batches' || tab === 'medicines') && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs">
          <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[240px]">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                tab === 'batches'
                  ? 'Search by medicine name, code, or batch number...'
                  : 'Search by medicine name, code, or generic salt...'
              }
              className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-teal-600 focus:outline-none"
            />
          </div>

          {tab === 'batches' && (
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'near-expiry', 'expired'] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setBatchFilter(key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${
                    batchFilter === key
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {key.replace('-', ' ')}
                </button>
              ))}
            </div>
          )}

          {tab === 'medicines' && (
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={lowStockOnly}
                onChange={(e) => setLowStockOnly(e.target.checked)}
                className="rounded text-teal-700 focus:ring-teal-600"
              />
              <span>Show low-stock medicines only</span>
            </label>
          )}
        </div>
      )}

      {tab === 'movements' && (
        <div className="flex shrink-0 justify-end">
          <select
            value={movementTypeFilter}
            onChange={(e) => setMovementTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="">All Movement Types</option>
            <option value="OPENING_STOCK">Opening Stock Only</option>
            <option value="PURCHASES">Purchases &amp; Purchase Returns</option>
            <option value="SALES">Sales, Returns &amp; Cancellations</option>
            <option value="ADJUSTMENTS">Stock Adjustments Only</option>
          </select>
        </div>
      )}

      {tab === 'batches' && (
        <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:flex-1 lg:min-h-0">
          <div className="overflow-auto lg:flex-1 lg:min-h-0">
            <div className="md:hidden divide-y divide-slate-100">
              {loadingBatches ? (
                <div className="flex justify-center px-3 py-6">
                  <AppLoader label="Loading batches..." />
                </div>
              ) : batches.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-slate-400">
                  No batches match the current filter.
                </p>
              ) : (
                batches.map((b) => (
                  <div
                    key={b.id}
                    className={`p-3 space-y-2 text-xs ${
                      b.isExpired
                        ? 'bg-rose-50/40'
                        : b.isNearExpiry
                          ? 'bg-amber-50/50'
                          : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">
                          {b.medicine.name}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          <span className="font-mono font-medium text-slate-700">
                            {b.batchNumber}
                          </span>
                          <span>· {b.medicine.code}</span>
                          {!b.medicine.isActive && (
                            <span className="text-rose-600">· Inactive</span>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        {b.isExpired ? (
                          <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-800">
                            Expired
                          </span>
                        ) : b.isNearExpiry ? (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            Near Expiry
                          </span>
                        ) : (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                            Healthy
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div>
                        <span className="font-semibold text-slate-900">
                          {formatUnitStock(
                            b.availableQtyBaseUnits,
                            b.medicine.conversionFactor,
                            b.medicine.sellingUnit,
                            b.medicine.baseUnit,
                          )}
                        </span>
                        <span className="ml-2 text-slate-500">
                          Exp {formatShortDate(b.expiryDate)}
                        </span>
                        {(b.nonSellableQtyBaseUnits ?? 0) > 0 && (
                          <div className="text-rose-700">
                            Quarantined: {b.nonSellableQtyBaseUnits} {b.medicine.baseUnit}s
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-slate-600 tabular-nums">
                          Sell {formatINR(Number(b.sellingPrice))} · MRP {formatINR(Number(b.mrp))}
                        </span>
                        {canAdjust && (
                          <button
                            type="button"
                            onClick={() => {
                              setNotice(null);
                              setAdjustingBatch(b);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <SlidersHorizontal className="h-3 w-3" />
                            Adjust
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <table className="hidden md:table w-full min-w-[740px] text-left text-xs">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-3 py-2">Medicine</th>
                <th className="px-3 py-2">Batch #</th>
                <th className="px-3 py-2">Mfg / Expiry</th>
                <th className="px-3 py-2 text-right">Available Stock</th>
                <th className="px-3 py-2 text-right">Buy / Sell</th>
                <th className="px-3 py-2 text-right">MRP</th>
                <th className="px-3 py-2">Status</th>
                {canAdjust && <th className="px-3 py-2 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingBatches ? (
                <tr>
                  <td colSpan={canAdjust ? 8 : 7} className="px-3 py-6 text-center">
                    <AppLoader label="Loading batches..." />
                  </td>
                </tr>
              ) : batches.length === 0 ? (
                <tr>
                  <td colSpan={canAdjust ? 8 : 7} className="px-3 py-6 text-center text-slate-400">
                    No batches match the current filter.
                  </td>
                </tr>
              ) : (
                batches.map((b) => (
                  <tr
                    key={b.id}
                    className={
                      b.isExpired
                        ? 'bg-rose-50/40'
                        : b.isNearExpiry
                          ? 'bg-amber-50/50'
                          : 'hover:bg-slate-50/70'
                    }
                  >
                    <td className="px-3 py-1.5">
                      <div className="font-medium text-slate-900">{b.medicine.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {b.medicine.code}
                        {!b.medicine.isActive ? ' · Deactivated' : ''}
                      </div>
                    </td>
                    <td className="px-3 py-1.5 font-mono">{b.batchNumber}</td>
                    <td className="px-3 py-1.5">
                      {b.mfgDate && (
                        <div className="text-[11px] text-slate-400">Mfg: {formatShortDate(b.mfgDate)}</div>
                      )}
                      <div className="font-medium text-slate-800">
                        Exp: {formatShortDate(b.expiryDate)}
                      </div>
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      <div className="font-semibold text-slate-900">
                        {formatUnitStock(
                          b.availableQtyBaseUnits,
                          b.medicine.conversionFactor,
                          b.medicine.sellingUnit,
                          b.medicine.baseUnit,
                        )}
                      </div>
                      {(b.nonSellableQtyBaseUnits ?? 0) > 0 && (
                        <div className="text-[11px] text-rose-700">
                          Quarantined: {b.nonSellableQtyBaseUnits} {b.medicine.baseUnit}s
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-1.5 text-right text-slate-600">
                      <div>Buy: {formatINR(Number(b.purchasePrice))}</div>
                      <div>Sell: {formatINR(Number(b.sellingPrice))}</div>
                    </td>
                    <td className="px-3 py-1.5 text-right font-semibold">
                      {formatINR(Number(b.mrp))}
                    </td>
                    <td className="px-3 py-1.5">
                      {b.isExpired ? (
                        <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[11px] font-medium text-rose-800">
                          Expired
                        </span>
                      ) : b.isNearExpiry ? (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
                          Near Expiry
                        </span>
                      ) : (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-medium text-emerald-800">
                          Healthy
                        </span>
                      )}
                    </td>
                    {canAdjust && (
                      <td className="px-3 py-1.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setNotice(null);
                            setAdjustingBatch(b);
                          }}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <SlidersHorizontal className="h-3 w-3" />
                          Adjust
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
          <PaginationControls
            {...toPaginationControlsProps(batchesRes, batchesPage.setPage)}
          />
        </div>
      )}

      {tab === 'medicines' && (
        <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:flex-1 lg:min-h-0">
          <div className="overflow-auto lg:flex-1 lg:min-h-0">
            <div className="md:hidden divide-y divide-slate-100">
              {loadingMedicines ? (
                <div className="flex justify-center px-3 py-6">
                  <AppLoader label="Loading medicine stock..." />
                </div>
              ) : medicineStock.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-slate-400">
                  No medicines match this filter.
                </p>
              ) : (
                medicineStock.map((m) => (
                  <div
                    key={m.id}
                    className={`p-3 space-y-1.5 text-xs ${m.isLowStock ? 'bg-amber-50/40' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{m.name}</div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {m.code} {m.genericSalt ? `· ${m.genericSalt}` : ''}
                        </div>
                      </div>
                      {m.isLowStock ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          <AlertTriangle className="h-3 w-3" />
                          Low Stock
                        </span>
                      ) : (
                        <span className="shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                          In Stock
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                      <div>
                        <span className="font-semibold text-slate-900">
                          {formatUnitStock(
                            m.availableBaseUnits,
                            m.conversionFactor,
                            m.sellingUnit,
                            m.baseUnit,
                          )}
                        </span>{' '}
                        ({m.batchCount} batches · Min {m.minStockLevel})
                      </div>
                      <div className="font-semibold tabular-nums text-slate-900">
                        {formatINR(m.stockValue)}
                      </div>
                    </div>
                    {(m.nearExpiryBaseUnits > 0 || m.expiredBaseUnits > 0) && (
                      <div className="text-[11px]">
                        <span className="text-amber-700">
                          Near-exp: {m.nearExpiryBaseUnits}
                        </span>{' '}
                        ·{' '}
                        <span className="text-rose-700">
                          Expired: {m.expiredBaseUnits} {m.baseUnit}s
                        </span>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <table className="hidden md:table w-full min-w-[680px] text-left text-xs">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-3 py-2">Medicine</th>
                <th className="px-3 py-2 text-right">Batches</th>
                <th className="px-3 py-2 text-right">Sellable Stock</th>
                <th className="px-3 py-2 text-right">Near-Exp / Expired</th>
                <th className="px-3 py-2 text-right">Min Stock</th>
                <th className="px-3 py-2 text-right">Stock Value</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingMedicines ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center">
                    <AppLoader label="Loading medicine stock..." />
                  </td>
                </tr>
              ) : medicineStock.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-slate-400">
                    No medicines match this filter.
                  </td>
                </tr>
              ) : (
                medicineStock.map((m) => (
                  <tr key={m.id} className={m.isLowStock ? 'bg-amber-50/40' : 'hover:bg-slate-50/70'}>
                    <td className="px-3 py-1.5">
                      <div className="font-medium text-slate-900">{m.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {m.code} {m.genericSalt ? `· ${m.genericSalt}` : ''}
                      </div>
                    </td>
                    <td className="px-3 py-1.5 text-right">{m.batchCount}</td>
                    <td className="px-3 py-1.5 text-right font-semibold text-slate-900">
                      {formatUnitStock(
                        m.availableBaseUnits,
                        m.conversionFactor,
                        m.sellingUnit,
                        m.baseUnit,
                      )}
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      <span className="text-amber-700">{m.nearExpiryBaseUnits}</span> /{' '}
                      <span className="text-rose-700">{m.expiredBaseUnits}</span> {m.baseUnit}s
                    </td>
                    <td className="px-3 py-1.5 text-right text-slate-600">
                      {m.minStockLevel} {m.baseUnit}s
                    </td>
                    <td className="px-3 py-1.5 text-right font-semibold">
                      {formatINR(m.stockValue)}
                    </td>
                    <td className="px-3 py-1.5">
                      {m.isLowStock ? (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
                          <AlertTriangle className="h-3 w-3" />
                          Low Stock
                        </span>
                      ) : (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-medium text-emerald-800">
                          In Stock
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
          <PaginationControls
            {...toPaginationControlsProps(medStockRes, medStockPage.setPage)}
          />
        </div>
      )}

      {(tab === 'movements' || tab === 'adjustments') && (
        <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:flex-1 lg:min-h-0">
          <div className="overflow-auto lg:flex-1 lg:min-h-0">
            <div className="md:hidden divide-y divide-slate-100">
              {loadingMovements ? (
                <div className="flex justify-center px-3 py-6">
                  <AppLoader label="Loading stock movements..." />
                </div>
              ) : movements.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-slate-400">
                  No stock movements recorded yet.
                </p>
              ) : (
                movements.map((mv) => (
                  <div key={mv.id} className="p-3 space-y-1.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">
                          {mv.medicine.name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Batch <span className="font-mono">{mv.batch.batchNumber}</span> ·{' '}
                          {new Date(mv.createdAt).toLocaleString('en-IN')}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`font-bold tabular-nums ${
                            mv.qtyChangeBaseUnits >= 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {mv.qtyChangeBaseUnits > 0
                            ? `+${mv.qtyChangeBaseUnits}`
                            : mv.qtyChangeBaseUnits}{' '}
                          {mv.medicine.baseUnit}s
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Bal: {mv.balanceAfterBaseUnits}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-600">
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                          mv.movementType === 'OPENING_STOCK'
                            ? 'bg-indigo-100 text-indigo-800'
                            : 'bg-slate-100 text-slate-800'
                        }`}
                      >
                        {mv.movementType}
                      </span>
                      <span className="truncate text-slate-500">
                        {mv.reason ?? mv.referenceType} · {mv.createdBy.fullName}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <table className="hidden md:table w-full min-w-[680px] text-left text-xs">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-3 py-2">Timestamp</th>
                <th className="px-3 py-2">Medicine / Batch</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2 text-right">Change</th>
                <th className="px-3 py-2 text-right">Balance After</th>
                <th className="px-3 py-2">Reason / Reference</th>
                <th className="px-3 py-2">Employee</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingMovements ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center">
                    <AppLoader label="Loading stock movements..." />
                  </td>
                </tr>
              ) : movements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-slate-400">
                    No stock movements recorded yet.
                  </td>
                </tr>
              ) : (
                movements.map((mv) => (
                  <tr key={mv.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-1.5 text-slate-500 whitespace-nowrap">
                      {new Date(mv.createdAt).toLocaleString('en-IN')}
                    </td>
                    <td className="px-3 py-1.5">
                      <div className="font-medium text-slate-900">{mv.medicine.name}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {mv.batch.batchNumber}
                      </div>
                    </td>
                    <td className="px-3 py-1.5">
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-medium ${
                          mv.movementType === 'OPENING_STOCK'
                            ? 'bg-indigo-100 text-indigo-800'
                            : 'bg-slate-100 text-slate-800'
                        }`}
                      >
                        {mv.movementType}
                      </span>
                    </td>
                    <td
                      className={`px-3 py-1.5 text-right font-semibold ${
                        mv.qtyChangeBaseUnits >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {mv.qtyChangeBaseUnits > 0
                        ? `+${mv.qtyChangeBaseUnits}`
                        : mv.qtyChangeBaseUnits}{' '}
                      {mv.medicine.baseUnit}s
                    </td>
                    <td className="px-3 py-1.5 text-right font-medium text-slate-800">
                      {mv.balanceAfterBaseUnits} {mv.medicine.baseUnit}s
                    </td>
                    <td className="px-3 py-1.5 text-slate-600">
                      <div>{mv.reason ?? mv.referenceType}</div>
                      <div className="font-mono text-[11px] text-slate-400">
                        {mv.referenceId}
                      </div>
                    </td>
                    <td className="px-3 py-1.5">
                      <div className="font-medium text-slate-900">{mv.createdBy.fullName}</div>
                      <div className="text-[11px] text-slate-400">{mv.createdBy.role}</div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
          <PaginationControls
            {...toPaginationControlsProps(movementsRes, movementsPage.setPage)}
          />
        </div>
      )}

      {adjustingBatch && (
        <StockAdjustmentModal
          batch={adjustingBatch}
          onClose={() => setAdjustingBatch(null)}
          onSaved={(msg) => setNotice(msg)}
        />
      )}

      {openingStockOpen && (
        <OpeningStockModal
          onClose={() => setOpeningStockOpen(false)}
          onSaved={(msg) => setNotice(msg)}
        />
      )}

      {importStockOpen && (
        <OpeningStockImportModal
          onClose={() => setImportStockOpen(false)}
          onImported={(msg) => setNotice(msg)}
        />
      )}
    </div>
  );
}
