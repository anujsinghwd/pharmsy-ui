import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Edit3, FileText, Plus, Power, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiFetch } from '../lib/api';
import { formatINR } from '../lib/format';
import { SupplierFormModal } from '../components/suppliers/SupplierFormModal';
import { SupplierLedgerDrawer } from '../components/suppliers/SupplierLedgerDrawer';
import { PaginationControls } from '../components/common/PaginationControls';
import { AppLoader } from '../components/common/AppLoader';
import {
  toPaginationControlsProps,
  useServerPagination,
} from '../hooks/usePagination';
import type { PaginatedResponse, Supplier } from '../types/pharmacy';

export function SuppliersPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canEdit =
    user?.role === 'OWNER' ||
    user?.role === 'STOCK_MANAGER' ||
    user?.role === 'PHARMACIST';

  const [query, setQuery] = useState('');
  const [includeInactive, setIncludeInactive] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [ledgerSupplierId, setLedgerSupplierId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const suppliersPage = useServerPagination(`${query}|${includeInactive}`);

  const { data: suppliersRes, isLoading } = useQuery({
    queryKey: ['suppliers', query, includeInactive, suppliersPage.page],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(suppliersPage.page),
        pageSize: String(suppliersPage.pageSize),
      });
      if (query.trim()) params.set('q', query.trim());
      if (includeInactive) params.set('includeInactive', 'true');
      return apiFetch<PaginatedResponse<Supplier>>(`/suppliers?${params.toString()}`);
    },
    placeholderData: (prev) => prev,
  });

  const suppliers = suppliersRes?.items ?? [];

  const toggleStatusMutation = useMutation({
    mutationFn: (s: Supplier) =>
      apiFetch<Supplier>(`/suppliers/${s.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !s.isActive }),
      }),
    onSuccess: async (updated) => {
      setNotice(
        updated.isActive
          ? `Reactivated "${updated.name}".`
          : `Deactivated "${updated.name}" (historical transactions remain accessible).`,
      );
      await queryClient.invalidateQueries({ queryKey: ['suppliers'] });
    },
  });

  return (
    <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Suppliers</h1>
          <p className="text-xs text-slate-500">
            Manage supplier profiles, GSTINs, payables, purchase/payment history, and ledger statements.
          </p>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={() => {
              setNotice(null);
              setIsCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Supplier
          </button>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs">
        <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[260px]">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search suppliers by name, contact person, phone, or GSTIN..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-teal-600 focus:outline-none"
          />
        </div>

        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={includeInactive}
            onChange={(e) => setIncludeInactive(e.target.checked)}
            className="rounded text-teal-700 focus:ring-teal-600"
          />
          <span>Show inactive suppliers</span>
        </label>
      </div>

      {notice && (
        <div className="flex shrink-0 items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {toggleStatusMutation.isError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {toggleStatusMutation.error instanceof ApiError
            ? toggleStatusMutation.error.message
            : 'Unable to update supplier status'}
        </div>
      )}

      <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:flex-1 lg:min-h-0">
        <div className="overflow-auto lg:flex-1 lg:min-h-0">
          <div className="md:hidden divide-y divide-slate-100">
            {isLoading ? (
              <div className="flex justify-center px-3 py-6">
                <AppLoader label="Loading suppliers..." />
              </div>
            ) : suppliers.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-slate-400">
                No suppliers found.
              </p>
            ) : (
              suppliers.map((s) => (
                <div
                  key={s.id}
                  className={`p-3 space-y-2 text-xs ${!s.isActive ? 'bg-slate-50/70 opacity-75' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{s.name}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {s.contactPerson ? `${s.contactPerson} · ` : ''}
                        {s.phone}
                      </div>
                      {s.gstin && (
                        <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                          GSTIN: {s.gstin}
                        </div>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold tabular-nums text-slate-900">
                        {formatINR(Number(s.currentBalance))}
                      </div>
                      <div className="text-[10px] text-slate-500">Payable</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                    <div className="flex items-center gap-1.5">
                      {s.isActive ? (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                          Active
                        </span>
                      ) : (
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                          Inactive
                        </span>
                      )}
                      <span className="tabular-nums">
                        Opening {formatINR(Number(s.openingBalance ?? 0))}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setLedgerSupplierId(s.id)}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <FileText className="h-3 w-3" />
                        Ledger
                      </button>
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setNotice(null);
                              setEditingSupplier(s);
                            }}
                            title="Edit supplier"
                            className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100"
                          >
                            <Edit3 className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={toggleStatusMutation.isPending}
                            onClick={() => toggleStatusMutation.mutate(s)}
                            title={s.isActive ? 'Deactivate supplier' : 'Reactivate supplier'}
                            className={`rounded border bg-white p-1 ${
                              s.isActive
                                ? 'border-rose-200 text-rose-600 hover:bg-rose-50'
                                : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'
                            }`}
                          >
                            <Power className="h-3 w-3" />
                          </button>
                        </>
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
              <th className="px-3 py-2">Supplier / Contact</th>
              <th className="px-3 py-2">Phone &amp; Email</th>
              <th className="px-3 py-2">GSTIN &amp; Address</th>
              <th className="px-3 py-2 text-right">Opening</th>
              <th className="px-3 py-2 text-right">Outstanding</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center">
                  <AppLoader label="Loading suppliers..." />
                </td>
              </tr>
            ) : suppliers.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-slate-400">
                  No suppliers found.
                </td>
              </tr>
            ) : (
              suppliers.map((s) => (
                <tr key={s.id} className={!s.isActive ? 'bg-slate-50/70 opacity-75' : 'hover:bg-slate-50/70'}>
                  <td className="px-3 py-1.5">
                    <div className="font-medium text-slate-900">{s.name}</div>
                    <div className="text-[11px] text-slate-500">{s.contactPerson ?? '—'}</div>
                  </td>
                  <td className="px-3 py-1.5">
                    <div className="text-slate-900">{s.phone}</div>
                    <div className="text-[11px] text-slate-400">{s.email ?? '—'}</div>
                  </td>
                  <td className="px-3 py-1.5">
                    <div className="font-mono text-slate-800">{s.gstin ?? '—'}</div>
                    <div className="text-[11px] text-slate-400 truncate max-w-[220px]">
                      {s.address ?? '—'}
                    </div>
                  </td>
                  <td className="px-3 py-1.5 text-right text-slate-600">
                    {formatINR(Number(s.openingBalance ?? 0))}
                  </td>
                  <td className="px-3 py-1.5 text-right font-semibold text-slate-900">
                    {formatINR(Number(s.currentBalance))}
                  </td>
                  <td className="px-3 py-1.5">
                    {s.isActive ? (
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-medium text-emerald-800">
                        Active
                      </span>
                    ) : (
                      <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                        Inactive
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setLedgerSupplierId(s.id)}
                        title="View supplier ledger statement"
                        className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <FileText className="h-3 w-3" />
                        Ledger
                      </button>
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setNotice(null);
                              setEditingSupplier(s);
                            }}
                            title="Edit supplier"
                            className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                          >
                            <Edit3 className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={toggleStatusMutation.isPending}
                            onClick={() => toggleStatusMutation.mutate(s)}
                            title={s.isActive ? 'Deactivate supplier' : 'Reactivate supplier'}
                            className={`rounded border p-1 ${
                              s.isActive
                                ? 'border-rose-200 text-rose-600 hover:bg-rose-50'
                                : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'
                            }`}
                          >
                            <Power className="h-3 w-3" />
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
          {...toPaginationControlsProps(suppliersRes, suppliersPage.setPage)}
        />
      </div>

      {(isCreateOpen || editingSupplier) && (
        <SupplierFormModal
          supplier={editingSupplier}
          onClose={() => {
            setIsCreateOpen(false);
            setEditingSupplier(null);
          }}
          onSaved={(msg) => setNotice(msg)}
        />
      )}

      {ledgerSupplierId && (
        <SupplierLedgerDrawer
          supplierId={ledgerSupplierId}
          onClose={() => setLedgerSupplierId(null)}
        />
      )}
    </div>
  );
}
