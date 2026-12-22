import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  Edit3,
  Eye,
  PackagePlus,
  Plus,
  RotateCcw,
  ScanLine,
  Search,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { formatINR, formatShortDate } from '../lib/format';
import { PurchaseFormModal } from '../components/purchases/PurchaseFormModal';
import { PurchaseDetailDrawer } from '../components/purchases/PurchaseDetailDrawer';
import { PurchaseReturnModal } from '../components/purchases/PurchaseReturnModal';
import { PurchaseScanModal } from '../components/purchases/PurchaseScanModal';
import { PaginationControls } from '../components/common/PaginationControls';
import { AppLoader } from '../components/common/AppLoader';
import {
  toPaginationControlsProps,
  useServerPagination,
} from '../hooks/usePagination';
import type {
  PaginatedResponse,
  PurchaseFormInitialDraft,
  PurchaseInvoice,
  PurchaseReturnRecord,
  PurchaseSummaryResponse,
  SupplierMinimal,
} from '../types/pharmacy';

type PurchaseTab = 'invoices' | 'returns';

export function PurchasesPage() {
  const { user } = useAuth();
  const canEdit =
    user?.role === 'OWNER' ||
    user?.role === 'STOCK_MANAGER' ||
    user?.role === 'PHARMACIST';

  const [tab, setTab] = useState<PurchaseTab>('invoices');
  const [query, setQuery] = useState('');
  const [returnsQuery, setReturnsQuery] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isScanOpen, setIsScanOpen] = useState(false);
  const [savedScanBillKeys, setSavedScanBillKeys] = useState<string[]>([]);
  const [activeScanDraft, setActiveScanDraft] = useState<{
    billKey: string;
    draft: PurchaseFormInitialDraft;
  } | null>(null);
  const [editingPurchase, setEditingPurchase] = useState<PurchaseInvoice | null>(null);
  const [viewingPurchaseId, setViewingPurchaseId] = useState<string | null>(null);
  const [returningPurchase, setReturningPurchase] = useState<
    PurchaseInvoice | null | undefined
  >(undefined);
  const [loadingActionId, setLoadingActionId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const purchasesPage = useServerPagination(`${query}|${supplierFilter}|${tab}`);
  const returnsPage = useServerPagination(`${returnsQuery}|${tab}`);

  const { data: suppliers = [] } = useQuery({
    queryKey: ['supplier-options', 'minimal'],
    queryFn: () => apiFetch<SupplierMinimal[]>('/suppliers/options?minimal=true'),
  });

  const { data: purchasesRes, isLoading } = useQuery({
    queryKey: ['purchases', query, supplierFilter, purchasesPage.page],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(purchasesPage.page),
        pageSize: String(purchasesPage.pageSize),
      });
      if (query.trim()) params.set('q', query.trim());
      if (supplierFilter) params.set('supplierId', supplierFilter);
      return apiFetch<PurchaseSummaryResponse>(
        `/purchases/summary?${params.toString()}`,
      );
    },
    placeholderData: (prev) => prev,
    enabled: tab === 'invoices',
  });

  async function openFullPurchaseAction(id: string, mode: 'edit' | 'return') {
    setActionError(null);
    setNotice(null);
    setLoadingActionId(`${mode}:${id}`);
    try {
      const full = await apiFetch<PurchaseInvoice>(`/purchases/${id}`);
      if (mode === 'edit') {
        setEditingPurchase(full);
      } else {
        setReturningPurchase(full);
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to load full purchase invoice.',
      );
    } finally {
      setLoadingActionId(null);
    }
  }

  const { data: returnsRes, isLoading: loadingReturns } = useQuery({
    queryKey: ['purchase-returns', returnsQuery, returnsPage.page],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(returnsPage.page),
        pageSize: String(returnsPage.pageSize),
      });
      if (returnsQuery.trim()) params.set('q', returnsQuery.trim());
      return apiFetch<PaginatedResponse<PurchaseReturnRecord>>(
        `/purchases/returns?${params.toString()}`,
      );
    },
    placeholderData: (prev) => prev,
    enabled: tab === 'returns',
  });

  const purchases = purchasesRes?.items ?? [];
  const purchaseSummary = purchasesRes?.summary;
  const purchaseReturns = returnsRes?.items ?? [];

  return (
    <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Purchase Management</h1>
          <p className="text-xs text-slate-500">
            Create, view, modify, print, and return supplier purchase invoices with batch stock updates.
          </p>
        </div>

        <div className="flex w-full sm:w-auto items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setTab('invoices')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === 'invoices'
                ? 'bg-teal-700 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <PackagePlus className="h-3.5 w-3.5" />
            Purchase Invoices
          </button>
          <button
            type="button"
            onClick={() => setTab('returns')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === 'returns'
                ? 'bg-teal-700 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Purchase Returns
          </button>
        </div>
      </div>

      {notice && (
        <div className="flex shrink-0 items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {actionError && (
        <div className="shrink-0 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {actionError}
        </div>
      )}

      {tab === 'invoices' && (
        <>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs">
            <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[220px]">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by supplier invoice # or supplier name..."
                className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-teal-600 focus:outline-none"
              />
            </div>

            <select
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
            >
              <option value="">All Suppliers</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            {canEdit && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setNotice(null);
                    setIsScanOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50"
                >
                  <ScanLine className="h-3.5 w-3.5" />
                  Scan Bill
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNotice(null);
                    setIsCreateOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Purchase Invoice
                </button>
              </div>
            )}
          </div>

          {purchaseSummary && (
            <div className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-5">
              <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-2xs">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  Invoices
                </div>
                <div className="text-sm font-bold tabular-nums text-slate-900">
                  {purchaseSummary.invoiceCount}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-2xs">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  Total GST
                </div>
                <div className="text-sm font-bold tabular-nums text-slate-900">
                  {formatINR(purchaseSummary.totalGst)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-2xs">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  Total Purchase
                </div>
                <div className="text-sm font-bold tabular-nums text-slate-900">
                  {formatINR(purchaseSummary.totalAmount)}
                </div>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 shadow-2xs">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                  Paid
                </div>
                <div className="text-sm font-bold tabular-nums text-emerald-800">
                  {formatINR(purchaseSummary.totalPaid)}
                </div>
              </div>
              <div className="col-span-2 sm:col-span-1 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 shadow-2xs">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                  Payable
                </div>
                <div className="text-sm font-bold tabular-nums text-amber-900">
                  {formatINR(purchaseSummary.totalPayable)}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:flex-1 lg:min-h-0">
            <div className="overflow-auto lg:flex-1 lg:min-h-0">
              <div className="md:hidden divide-y divide-slate-100">
                {isLoading ? (
                  <div className="flex justify-center px-3 py-6">
                    <AppLoader label="Loading purchase invoices..." />
                  </div>
                ) : purchases.length === 0 ? (
                  <p className="px-3 py-6 text-center text-xs text-slate-400">
                    No purchase invoices found.
                  </p>
                ) : (
                  purchases.map((p) => (
                    <div key={p.id} className="p-3 space-y-2 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-semibold text-slate-900">
                              {p.supplierInvoiceNumber}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              · {formatShortDate(p.invoiceDate)}
                            </span>
                          </div>
                          <div className="mt-0.5 font-medium text-slate-800 truncate">
                            {p.supplier.name}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-bold tabular-nums text-slate-900">
                            {formatINR(Number(p.totalAmount))}
                          </div>
                          <span
                            className={`mt-0.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              p.paymentStatus === 'PAID'
                                ? 'bg-emerald-100 text-emerald-800'
                                : p.paymentStatus === 'PARTIAL'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {p.paymentStatus}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                        <div className="tabular-nums">
                          {p.itemCount} item(s) · GST {formatINR(Number(p.gstAmount))}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingPurchaseId(p.id)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Eye className="h-3 w-3" />
                            View
                          </button>
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                disabled={loadingActionId === `return:${p.id}`}
                                onClick={() => void openFullPurchaseAction(p.id, 'return')}
                                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                              >
                                <RotateCcw className="h-3 w-3" />
                                Return
                              </button>
                              <button
                                type="button"
                                disabled={loadingActionId === `edit:${p.id}`}
                                onClick={() => void openFullPurchaseAction(p.id, 'edit')}
                                title="Modify purchase invoice"
                                className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                              >
                                <Edit3 className="h-3 w-3" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <table className="hidden md:table w-full min-w-[680px] text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Invoice #</th>
                    <th className="px-3 py-2">Supplier</th>
                    <th className="px-3 py-2 text-right">Items</th>
                    <th className="px-3 py-2 text-right">GST</th>
                    <th className="px-3 py-2 text-right">Total</th>
                    <th className="px-3 py-2">Payment</th>
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-6 text-center">
                      <AppLoader label="Loading purchase invoices..." />
                    </td>
                  </tr>
                ) : purchases.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-6 text-center text-slate-400">
                      No purchase invoices found.
                    </td>
                  </tr>
                ) : (
                  purchases.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-1.5 text-slate-600 whitespace-nowrap">
                        {formatShortDate(p.invoiceDate)}
                      </td>
                      <td className="px-3 py-1.5 font-mono font-semibold text-slate-900">
                        {p.supplierInvoiceNumber}
                      </td>
                      <td className="px-3 py-1.5 font-medium text-slate-900">{p.supplier.name}</td>
                      <td className="px-3 py-1.5 text-right text-slate-600">
                        {p.itemCount}
                      </td>
                      <td className="px-3 py-1.5 text-right text-slate-600">
                        {formatINR(Number(p.gstAmount))}
                      </td>
                      <td className="px-3 py-1.5 text-right font-semibold text-slate-900">
                        {formatINR(Number(p.totalAmount))}
                      </td>
                      <td className="px-3 py-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                            p.paymentStatus === 'PAID'
                              ? 'bg-emerald-100 text-emerald-800'
                              : p.paymentStatus === 'PARTIAL'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {p.paymentStatus}
                        </span>
                      </td>
                      <td className="px-3 py-1.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingPurchaseId(p.id)}
                            title="View, print, or download purchase record"
                            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Eye className="h-3 w-3" />
                            View
                          </button>
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                disabled={loadingActionId === `return:${p.id}`}
                                onClick={() => void openFullPurchaseAction(p.id, 'return')}
                                title="Return items to supplier"
                                className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                              >
                                <RotateCcw className="h-3 w-3" />
                                Return
                              </button>
                              <button
                                type="button"
                                disabled={loadingActionId === `edit:${p.id}`}
                                onClick={() => void openFullPurchaseAction(p.id, 'edit')}
                                title="Modify purchase invoice"
                                className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                              >
                                <Edit3 className="h-3 w-3" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            </div>
            <PaginationControls
              {...toPaginationControlsProps(purchasesRes, purchasesPage.setPage)}
            />
          </div>
        </>
      )}

      {tab === 'returns' && (
        <>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs">
            <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[240px]">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={returnsQuery}
                onChange={(e) => setReturnsQuery(e.target.value)}
                placeholder="Search returns by return #, supplier, or original invoice #..."
                className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-teal-600 focus:outline-none"
              />
            </div>

            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setNotice(null);
                  setReturningPurchase(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
              >
                <Plus className="h-3.5 w-3.5" />
                New Purchase Return
              </button>
            )}
          </div>

          {purchaseSummary && (
            <div className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-5">
              <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-2xs">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  Invoices
                </div>
                <div className="text-sm font-bold tabular-nums text-slate-900">
                  {purchaseSummary.invoiceCount}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-2xs">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  Total GST
                </div>
                <div className="text-sm font-bold tabular-nums text-slate-900">
                  {formatINR(purchaseSummary.totalGst)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-2xs">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  Total Purchase
                </div>
                <div className="text-sm font-bold tabular-nums text-slate-900">
                  {formatINR(purchaseSummary.totalAmount)}
                </div>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 shadow-2xs">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                  Paid
                </div>
                <div className="text-sm font-bold tabular-nums text-emerald-800">
                  {formatINR(purchaseSummary.totalPaid)}
                </div>
              </div>
              <div className="col-span-2 sm:col-span-1 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 shadow-2xs">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                  Payable
                </div>
                <div className="text-sm font-bold tabular-nums text-amber-900">
                  {formatINR(purchaseSummary.totalPayable)}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:flex-1 lg:min-h-0">
            <div className="overflow-auto lg:flex-1 lg:min-h-0">
              <div className="md:hidden divide-y divide-slate-100">
                {loadingReturns ? (
                  <div className="flex justify-center px-3 py-6">
                    <AppLoader label="Loading purchase returns..." />
                  </div>
                ) : purchaseReturns.length === 0 ? (
                  <p className="px-3 py-6 text-center text-xs text-slate-400">
                    No purchase returns recorded yet.
                  </p>
                ) : (
                  purchaseReturns.map((pr) => (
                    <div key={pr.id} className="p-3 space-y-1.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-semibold text-slate-900">
                              {pr.returnNumber}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              · {formatShortDate(pr.returnDate)}
                            </span>
                          </div>
                          <div className="mt-0.5 font-medium text-slate-800 truncate">
                            {pr.supplier.name}
                            <span className="ml-1.5 font-mono text-[11px] font-normal text-slate-500">
                              Inv {pr.purchaseInvoice?.supplierInvoiceNumber ?? '—'}
                            </span>
                          </div>
                        </div>
                        <div className="font-bold tabular-nums text-slate-900 shrink-0">
                          {formatINR(Number(pr.totalAmount))}
                        </div>
                      </div>
                      <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600 space-y-0.5">
                        {pr.items.map((it) => (
                          <div key={it.id}>
                            {it.batch.medicine.name} · Batch{' '}
                            <span className="font-mono">{it.batch.batchNumber}</span> (
                            {it.qtyBaseUnits} {it.batch.medicine.baseUnit}s)
                          </div>
                        ))}
                        <div className="text-slate-400">Reason: {pr.reason}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <table className="hidden md:table w-full min-w-[680px] text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Return #</th>
                    <th className="px-3 py-2">Original Invoice</th>
                    <th className="px-3 py-2">Supplier</th>
                    <th className="px-3 py-2">Returned Items &amp; Reason</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                  </tr>
                </thead>
              <tbody className="divide-y divide-slate-100">
                {loadingReturns ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-6 text-center">
                      <AppLoader label="Loading purchase returns..." />
                    </td>
                  </tr>
                ) : purchaseReturns.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-6 text-center text-slate-400">
                      No purchase returns recorded yet.
                    </td>
                  </tr>
                ) : (
                  purchaseReturns.map((pr) => (
                    <tr key={pr.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-1.5 text-slate-600 whitespace-nowrap">
                        {formatShortDate(pr.returnDate)}
                      </td>
                      <td className="px-3 py-1.5 font-mono font-semibold text-slate-900">
                        {pr.returnNumber}
                      </td>
                      <td className="px-3 py-1.5 font-mono text-slate-700">
                        {pr.purchaseInvoice?.supplierInvoiceNumber ?? '—'}
                      </td>
                      <td className="px-3 py-1.5 font-medium text-slate-900">
                        {pr.supplier.name}
                      </td>
                      <td className="px-3 py-1.5 text-slate-600 space-y-0.5">
                        {pr.items.map((it) => (
                          <div key={it.id}>
                            {it.batch.medicine.name} · Batch{' '}
                            <span className="font-mono">{it.batch.batchNumber}</span> (
                            {it.qtyBaseUnits} {it.batch.medicine.baseUnit}s)
                          </div>
                        ))}
                        <div className="text-[11px] text-slate-400">Reason: {pr.reason}</div>
                      </td>
                      <td className="px-3 py-1.5 text-right font-semibold text-slate-900">
                        {formatINR(Number(pr.totalAmount))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            </div>
            <PaginationControls
              {...toPaginationControlsProps(returnsRes, returnsPage.setPage)}
            />
          </div>
        </>
      )}

      {isScanOpen && (
        <PurchaseScanModal
          hidden={Boolean(activeScanDraft)}
          savedBillKeys={savedScanBillKeys}
          onClose={() => {
            setIsScanOpen(false);
            setActiveScanDraft(null);
            setSavedScanBillKeys([]);
          }}
          onReviewBill={(billKey, draft) => {
            setActiveScanDraft({ billKey, draft });
          }}
          onBillSaved={(billKey, msg) => {
            setSavedScanBillKeys((prev) =>
              prev.includes(billKey) ? prev : [...prev, billKey],
            );
            setNotice(msg);
          }}
        />
      )}

      {(isCreateOpen || editingPurchase || activeScanDraft) && (
        <PurchaseFormModal
          purchase={editingPurchase}
          initialDraft={activeScanDraft?.draft ?? null}
          onClose={() => {
            setIsCreateOpen(false);
            setEditingPurchase(null);
            setActiveScanDraft(null);
          }}
          onSaved={(msg) => {
            if (activeScanDraft) {
              setSavedScanBillKeys((prev) =>
                prev.includes(activeScanDraft.billKey)
                  ? prev
                  : [...prev, activeScanDraft.billKey],
              );
              setActiveScanDraft(null);
            }
            setNotice(msg);
          }}
        />
      )}

      {viewingPurchaseId && (
        <PurchaseDetailDrawer
          purchaseId={viewingPurchaseId}
          canEdit={canEdit}
          onClose={() => setViewingPurchaseId(null)}
          onEdit={(p) => {
            setViewingPurchaseId(null);
            setEditingPurchase(p);
          }}
        />
      )}

      {returningPurchase !== undefined && (
        <PurchaseReturnModal
          initialPurchase={returningPurchase}
          onClose={() => setReturningPurchase(undefined)}
          onSaved={(msg) => setNotice(msg)}
        />
      )}
    </div>
  );
}
