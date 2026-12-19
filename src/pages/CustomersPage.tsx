import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Edit3, FileText, Plus, Power, Search } from 'lucide-react';
import { ApiError, apiFetch } from '../lib/api';
import { formatINR } from '../lib/format';
import { CustomerFormModal } from '../components/customers/CustomerFormModal';
import { CustomerLedgerDrawer } from '../components/customers/CustomerLedgerDrawer';
import { PaginationControls } from '../components/common/PaginationControls';
import { AppLoader } from '../components/common/AppLoader';
import {
  toPaginationControlsProps,
  useServerPagination,
} from '../hooks/usePagination';
import type { Customer, PaginatedResponse } from '../types/pharmacy';

export function CustomersPage() {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState('');
  const [includeInactive, setIncludeInactive] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [ledgerCustomerId, setLedgerCustomerId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const customersPage = useServerPagination(`${query}|${includeInactive}`);

  const { data: customersRes, isLoading } = useQuery({
    queryKey: ['customers', query, includeInactive, customersPage.page],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(customersPage.page),
        pageSize: String(customersPage.pageSize),
      });
      if (query.trim()) params.set('q', query.trim());
      if (includeInactive) params.set('includeInactive', 'true');
      return apiFetch<PaginatedResponse<Customer>>(`/customers?${params.toString()}`);
    },
    placeholderData: (prev) => prev,
  });

  const customers = customersRes?.items ?? [];

  const toggleStatusMutation = useMutation({
    mutationFn: (c: Customer) =>
      apiFetch<Customer>(`/customers/${c.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !c.isActive }),
      }),
    onSuccess: async (updated) => {
      setNotice(
        updated.isActive
          ? `Reactivated "${updated.name}".`
          : `Deactivated "${updated.name}".`,
      );
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
    },
  });

  return (
    <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Customers &amp; Credit Accounts</h1>
          <p className="text-xs text-slate-500">
            Register customers, configure default discounts and credit limits, and view ledger statements.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setNotice(null);
            setIsCreateOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
        >
          <Plus className="h-3.5 w-3.5" />
          Register Customer
        </button>
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs">
        <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[260px]">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search customers by name or mobile number..."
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
          <span>Show inactive customers</span>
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
            : 'Unable to update customer status'}
        </div>
      )}

      <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:flex-1 lg:min-h-0">
        <div className="overflow-auto lg:flex-1 lg:min-h-0">
          <div className="md:hidden divide-y divide-slate-100">
            {isLoading ? (
              <div className="flex justify-center px-3 py-6">
                <AppLoader label="Loading customers..." />
              </div>
            ) : customers.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-slate-400">
                No customers found.
              </p>
            ) : (
              customers.map((c) => (
                <div
                  key={c.id}
                  className={`p-3 space-y-2 text-xs ${!c.isActive ? 'bg-slate-50/70 opacity-75' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-900">{c.name}</span>
                        {c.isDefaultCash && (
                          <span className="rounded border border-teal-200 bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800">
                            Default Cash
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {c.phone ?? 'No phone'}
                        {c.email ? ` · ${c.email}` : ''}
                      </div>
                      {c.aadhaarMasked && (
                        <div className="mt-1 inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600">
                          ID: {c.aadhaarMasked}
                        </div>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold tabular-nums text-slate-900">
                        {formatINR(Number(c.currentBalance))}
                      </div>
                      <div className="text-[10px] text-slate-500">Outstanding</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {c.isActive ? (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                          Active
                        </span>
                      ) : (
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                          Inactive
                        </span>
                      )}
                      <span>Disc {Number(c.defaultDiscountPct)}%</span>
                      <span>
                        ·{' '}
                        {c.isCreditAllowed
                          ? Number(c.creditLimit) > 0
                            ? `Limit ${formatINR(Number(c.creditLimit))}`
                            : 'Credit Unlimited'
                          : 'Cash Only'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setLedgerCustomerId(c.id)}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <FileText className="h-3 w-3" />
                        Ledger
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNotice(null);
                          setEditingCustomer(c);
                        }}
                        title="Edit customer"
                        className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100"
                      >
                        <Edit3 className="h-3 w-3" />
                      </button>
                      {!c.isDefaultCash && (
                        <button
                          type="button"
                          disabled={toggleStatusMutation.isPending}
                          onClick={() => toggleStatusMutation.mutate(c)}
                          title={c.isActive ? 'Deactivate customer' : 'Reactivate customer'}
                          className={`rounded border bg-white p-1 ${
                            c.isActive
                              ? 'border-rose-200 text-rose-600 hover:bg-rose-50'
                              : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'
                          }`}
                        >
                          <Power className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <table className="hidden md:table w-full min-w-[720px] text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
            <tr>
              <th className="px-3 py-2">Customer</th>
              <th className="px-3 py-2">Mobile &amp; Email</th>
              <th className="px-3 py-2">Default Discount</th>
              <th className="px-3 py-2">Credit Eligibility</th>
              <th className="px-3 py-2 text-right">Outstanding</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center">
                  <AppLoader label="Loading customers..." />
                </td>
              </tr>
            ) : customers.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-slate-400">
                  No customers found.
                </td>
              </tr>
            ) : (
              customers.map((c) => (
                <tr key={c.id} className={!c.isActive ? 'bg-slate-50/70 opacity-75' : 'hover:bg-slate-50/70'}>
                  <td className="px-3 py-1.5">
                    <div className="font-medium text-slate-900">
                      {c.name}
                      {c.isDefaultCash && (
                        <span className="ml-2 rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800 border border-teal-200">
                          Default Cash
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate max-w-[240px]">
                      {c.address ?? '—'}
                    </div>
                    {c.aadhaarMasked && (
                      <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                        Aadhaar: {c.aadhaarMasked}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-1.5">
                    <div className="text-slate-900">{c.phone ?? '—'}</div>
                    <div className="text-[11px] text-slate-400">{c.email ?? '—'}</div>
                  </td>
                  <td className="px-3 py-1.5">{Number(c.defaultDiscountPct)}%</td>
                  <td className="px-3 py-1.5">
                    {c.isCreditAllowed ? (
                      <span className="font-medium text-slate-800">
                        Limit:{' '}
                        {Number(c.creditLimit) > 0
                          ? formatINR(Number(c.creditLimit))
                          : 'Unlimited'}
                      </span>
                    ) : (
                      <span className="text-slate-500">Cash Only</span>
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-right font-semibold text-slate-900">
                    {formatINR(Number(c.currentBalance))}
                  </td>
                  <td className="px-3 py-1.5">
                    {c.isActive ? (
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
                        onClick={() => setLedgerCustomerId(c.id)}
                        title="View customer ledger statement"
                        className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <FileText className="h-3 w-3" />
                        Ledger
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNotice(null);
                          setEditingCustomer(c);
                        }}
                        title="Edit customer"
                        className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                      >
                        <Edit3 className="h-3 w-3" />
                      </button>
                      {!c.isDefaultCash && (
                        <button
                          type="button"
                          disabled={toggleStatusMutation.isPending}
                          onClick={() => toggleStatusMutation.mutate(c)}
                          title={c.isActive ? 'Deactivate customer' : 'Reactivate customer'}
                          className={`rounded border p-1 ${
                            c.isActive
                              ? 'border-rose-200 text-rose-600 hover:bg-rose-50'
                              : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'
                          }`}
                        >
                          <Power className="h-3 w-3" />
                        </button>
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
          {...toPaginationControlsProps(customersRes, customersPage.setPage)}
        />
      </div>

      {(isCreateOpen || editingCustomer) && (
        <CustomerFormModal
          customer={editingCustomer}
          onClose={() => {
            setIsCreateOpen(false);
            setEditingCustomer(null);
          }}
          onSaved={(msg) => setNotice(msg)}
        />
      )}

      {ledgerCustomerId && (
        <CustomerLedgerDrawer
          customerId={ledgerCustomerId}
          onClose={() => setLedgerCustomerId(null)}
        />
      )}
    </div>
  );
}
