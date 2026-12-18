import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Edit3,
  IndianRupee,
  Link2,
  Plus,
  Search,
  Wallet,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatINR, formatShortDate } from '../lib/format';
import { PaymentFormModal } from '../components/payments/PaymentFormModal';
import { AllocatePaymentModal } from '../components/payments/AllocatePaymentModal';
import { EditPaymentModal } from '../components/payments/EditPaymentModal';
import { DailyCashPanel } from '../components/payments/DailyCashPanel';
import { PaginationControls } from '../components/common/PaginationControls';
import { AppLoader } from '../components/common/AppLoader';
import {
  toPaginationControlsProps,
  useServerPagination,
} from '../hooks/usePagination';
import type {
  Customer,
  PaginatedResponse,
  PaymentDirection,
  PaymentRecord,
  Supplier,
} from '../types/pharmacy';

type PaymentsTab = 'payments' | 'cash';

export function PaymentsPage() {
  const [tab, setTab] = useState<PaymentsTab>('payments');
  const [directionFilter, setDirectionFilter] = useState<'' | PaymentDirection>('');
  const [unallocatedOnly, setUnallocatedOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [creatingDirection, setCreatingDirection] = useState<PaymentDirection | null>(
    null,
  );
  const [allocatingPayment, setAllocatingPayment] = useState<PaymentRecord | null>(null);
  const [editingPayment, setEditingPayment] = useState<PaymentRecord | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const paymentsPage = useServerPagination(
    `${directionFilter}|${unallocatedOnly}|${query}`,
  );

  const { data: paymentsRes, isLoading } = useQuery({
    queryKey: ['payments', directionFilter, unallocatedOnly, query, paymentsPage.page],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(paymentsPage.page),
        pageSize: String(paymentsPage.pageSize),
      });
      if (directionFilter) params.set('direction', directionFilter);
      if (unallocatedOnly) params.set('unallocatedOnly', 'true');
      if (query.trim()) params.set('q', query.trim());
      return apiFetch<PaginatedResponse<PaymentRecord>>(
        `/payments?${params.toString()}`,
      );
    },
    placeholderData: (prev) => prev,
  });

  const payments = paymentsRes?.items ?? [];

  const { data: customers = [] } = useQuery({
    queryKey: ['customers', '', false],
    queryFn: () => apiFetch<Customer[]>('/customers'),
  });

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers', '', false],
    queryFn: () => apiFetch<Supplier[]>('/suppliers'),
  });

  const summary = useMemo(() => {
    const totalReceivables = customers.reduce(
      (sum, c) => sum + Math.max(0, Number(c.currentBalance)),
      0,
    );
    const totalPayables = suppliers.reduce(
      (sum, s) => sum + Math.max(0, Number(s.currentBalance)),
      0,
    );
    const totalUnallocated = payments.reduce(
      (sum, p) => sum + Math.max(0, Number(p.unallocatedAmount)),
      0,
    );
    return { totalReceivables, totalPayables, totalUnallocated };
  }, [customers, suppliers, payments]);

  const customersWithDue = useMemo(
    () =>
      customers
        .filter((c) => Number(c.currentBalance) > 0)
        .sort((a, b) => Number(b.currentBalance) - Number(a.currentBalance)),
    [customers],
  );

  const suppliersWithDue = useMemo(
    () =>
      suppliers
        .filter((s) => Number(s.currentBalance) > 0)
        .sort((a, b) => Number(b.currentBalance) - Number(a.currentBalance)),
    [suppliers],
  );

  return (
    <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">
            Payments &amp; Daily Cash Management
          </h1>
          <p className="text-xs text-slate-500">
            Record customer receipts, supplier payments, multi-invoice allocations, and daily cash closing.
          </p>
        </div>

        <div className="flex w-full sm:w-auto items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setTab('payments')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === 'payments'
                ? 'bg-teal-700 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <IndianRupee className="h-3.5 w-3.5" />
            Payments &amp; Receipts
          </button>
          <button
            type="button"
            onClick={() => setTab('cash')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === 'cash'
                ? 'bg-teal-700 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Wallet className="h-3.5 w-3.5" />
            Daily Cash Closing
          </button>
        </div>
      </div>

      {tab === 'cash' ? (
        <DailyCashPanel />
      ) : (
        <>
          <div className="grid shrink-0 grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Customer Receivables
              </div>
              <div className="mt-0.5 text-lg font-bold text-slate-900">
                {formatINR(summary.totalReceivables)}
              </div>
              <div className="text-[11px] text-slate-500">
                {customersWithDue.length} customer(s) with dues
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Supplier Payables
              </div>
              <div className="mt-0.5 text-lg font-bold text-slate-900">
                {formatINR(summary.totalPayables)}
              </div>
              <div className="text-[11px] text-slate-500">
                {suppliersWithDue.length} supplier(s) with payables
              </div>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 shadow-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-800">
                Unallocated Payments
              </div>
              <div className="mt-0.5 text-lg font-bold text-amber-950">
                {formatINR(summary.totalUnallocated)}
              </div>
              <div className="text-[11px] text-amber-800">
                Available to allocate against invoices
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs">
            <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[200px]">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by customer, supplier, phone, or transaction reference #..."
                className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={directionFilter}
                onChange={(e) => setDirectionFilter(e.target.value as '' | PaymentDirection)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium"
              >
                <option value="">All Transactions</option>
                <option value="CUSTOMER_RECEIPT">Customer Receipts</option>
                <option value="SUPPLIER_PAYMENT">Supplier Payments</option>
              </select>

              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={unallocatedOnly}
                  onChange={(e) => setUnallocatedOnly(e.target.checked)}
                  className="rounded text-teal-700 focus:ring-teal-600"
                />
                <span>Unallocated only</span>
              </label>

              <button
                type="button"
                onClick={() => {
                  setNotice(null);
                  setCreatingDirection('CUSTOMER_RECEIPT');
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Customer Receipt
              </button>
              <button
                type="button"
                onClick={() => {
                  setNotice(null);
                  setCreatingDirection('SUPPLIER_PAYMENT');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-teal-700 bg-white px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Supplier Payment
              </button>
            </div>
          </div>

      {notice && (
        <div className="flex shrink-0 items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:flex-1 lg:min-h-0">
        <div className="overflow-auto lg:flex-1 lg:min-h-0">
          <div className="md:hidden divide-y divide-slate-100">
            {isLoading ? (
              <div className="flex justify-center px-3 py-6">
                <AppLoader label="Loading payment history..." />
              </div>
            ) : payments.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-slate-400">
                No payments recorded yet.
              </p>
            ) : (
              payments.map((p) => {
                const isReceipt = p.direction === 'CUSTOMER_RECEIPT';
                const party = isReceipt ? p.customer : p.supplier;
                const unallocated = Number(p.unallocatedAmount);

                return (
                  <div key={p.id} className="p-3 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isReceipt ? (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                              <ArrowDownLeft className="h-3 w-3" />
                              Receipt
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">
                              <ArrowUpRight className="h-3 w-3" />
                              Paid
                            </span>
                          )}
                          <span className="text-[11px] text-slate-500">
                            {formatShortDate(p.paymentDate)}
                          </span>
                        </div>
                        <div className="mt-1 font-semibold text-slate-900 truncate">
                          {party?.name ?? '—'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {p.mode}
                          {p.referenceNumber || p.notes
                            ? ` · ${p.referenceNumber ?? p.notes}`
                            : ''}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-bold tabular-nums text-slate-900">
                          {formatINR(Number(p.amount))}
                        </div>
                        {unallocated > 0 && (
                          <span className="mt-0.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 tabular-nums">
                            Unalloc: {formatINR(unallocated)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="text-slate-600">
                        {p.allocations.length === 0 ? (
                          <span className="text-slate-400">On-account</span>
                        ) : (
                          <span className="font-mono">
                            {p.allocations
                              .map(
                                (a) =>
                                  `${a.saleInvoice?.invoiceNumber ?? a.purchaseInvoice?.supplierInvoiceNumber} (${formatINR(Number(a.allocatedAmount))})`,
                              )
                              .join(', ')}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        {unallocated > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setNotice(null);
                              setAllocatingPayment(p);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                          >
                            <Link2 className="h-3 w-3" />
                            Allocate
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setNotice(null);
                            setEditingPayment(p);
                          }}
                          title="Edit payment details"
                          className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100"
                        >
                          <Edit3 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <table className="hidden md:table w-full text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
            <tr>
              <th className="px-3 py-2">Date</th>
              <th className="px-3 py-2">Type</th>
              <th className="px-3 py-2">Party</th>
              <th className="px-3 py-2">Mode / Ref #</th>
              <th className="px-3 py-2">Allocations</th>
              <th className="px-3 py-2 text-right">Amount</th>
              <th className="px-3 py-2 text-right">Unallocated</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center">
                  <AppLoader label="Loading payment history..." />
                </td>
              </tr>
            ) : payments.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-slate-400">
                  No payments recorded yet.
                </td>
              </tr>
            ) : (
              payments.map((p) => {
                const isReceipt = p.direction === 'CUSTOMER_RECEIPT';
                const party = isReceipt ? p.customer : p.supplier;
                const unallocated = Number(p.unallocatedAmount);

                return (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-1.5 text-slate-600 whitespace-nowrap">
                      {formatShortDate(p.paymentDate)}
                    </td>
                    <td className="px-3 py-1.5">
                      {isReceipt ? (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-medium text-emerald-800">
                          <ArrowDownLeft className="h-3 w-3" />
                          Receipt
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded bg-sky-100 px-1.5 py-0.5 text-[11px] font-medium text-sky-800">
                          <ArrowUpRight className="h-3 w-3" />
                          Paid
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-1.5">
                      <div className="font-medium text-slate-900">{party?.name ?? '—'}</div>
                      {party && (
                        <div className="text-[11px] text-slate-400">
                          Bal: {formatINR(Number(party.currentBalance))}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-1.5">
                      <div className="font-semibold text-slate-800">{p.mode}</div>
                      <div className="font-mono text-[11px] text-slate-400">
                        {p.referenceNumber ?? p.notes ?? '—'}
                      </div>
                    </td>
                    <td className="px-3 py-1.5 text-slate-600">
                      {p.allocations.length === 0 ? (
                        <span className="text-slate-400">On-account</span>
                      ) : (
                        <div className="space-y-0.5">
                          {p.allocations.map((a) => (
                            <div key={a.id} className="font-mono text-[11px]">
                              {a.saleInvoice?.invoiceNumber ??
                                a.purchaseInvoice?.supplierInvoiceNumber}{' '}
                              ({formatINR(Number(a.allocatedAmount))})
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-1.5 text-right font-semibold text-slate-900">
                      {formatINR(Number(p.amount))}
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      {unallocated > 0 ? (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">
                          {formatINR(unallocated)}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-3 py-1.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {unallocated > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setNotice(null);
                              setAllocatingPayment(p);
                            }}
                            title="Allocate remaining unallocated balance"
                            className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                          >
                            <Link2 className="h-3 w-3" />
                            Allocate
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setNotice(null);
                            setEditingPayment(p);
                          }}
                          title="Edit payment details"
                          className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                        >
                          <Edit3 className="h-3 w-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
            </tbody>
          </table>
        </div>
        <PaginationControls
          {...toPaginationControlsProps(paymentsRes, paymentsPage.setPage)}
        />
      </div>

      <div className="grid shrink-0 grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
          <h2 className="text-xs font-semibold text-slate-900 mb-1.5">
            Customer Outstanding Balances
          </h2>
          {customersWithDue.length === 0 ? (
            <p className="text-xs text-slate-400">No pending customer dues.</p>
          ) : (
            <div className="max-h-24 overflow-y-auto divide-y divide-slate-100 text-xs">
              {customersWithDue.slice(0, 8).map((c) => (
                <div key={c.id} className="flex items-center justify-between py-1">
                  <div>
                    <span className="font-medium text-slate-900">{c.name}</span>
                    <span className="ml-2 text-slate-400">{c.phone ?? ''}</span>
                  </div>
                  <div className="font-semibold text-amber-700">
                    {formatINR(Number(c.currentBalance))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
          <h2 className="text-xs font-semibold text-slate-900 mb-1.5">
            Supplier Payable Balances
          </h2>
          {suppliersWithDue.length === 0 ? (
            <p className="text-xs text-slate-400">No pending supplier payables.</p>
          ) : (
            <div className="max-h-24 overflow-y-auto divide-y divide-slate-100 text-xs">
              {suppliersWithDue.slice(0, 8).map((s) => (
                <div key={s.id} className="flex items-center justify-between py-1">
                  <div>
                    <span className="font-medium text-slate-900">{s.name}</span>
                    <span className="ml-2 text-slate-400">{s.phone}</span>
                  </div>
                  <div className="font-semibold text-rose-700">
                    {formatINR(Number(s.currentBalance))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {creatingDirection && (
        <PaymentFormModal
          initialDirection={creatingDirection}
          onClose={() => setCreatingDirection(null)}
          onSaved={(msg) => setNotice(msg)}
        />
      )}

      {allocatingPayment && (
        <AllocatePaymentModal
          payment={allocatingPayment}
          onClose={() => setAllocatingPayment(null)}
          onSaved={(msg) => setNotice(msg)}
        />
      )}

      {editingPayment && (
        <EditPaymentModal
          payment={editingPayment}
          onClose={() => setEditingPayment(null)}
          onSaved={(msg) => setNotice(msg)}
        />
      )}
        </>
      )}
    </div>
  );
}
