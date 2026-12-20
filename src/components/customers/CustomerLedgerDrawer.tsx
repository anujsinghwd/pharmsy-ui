import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatINR, formatShortDate } from '../../lib/format';
import { PaginationControls } from '../common/PaginationControls';
import {
  toPaginationControlsProps,
  useServerPagination,
} from '../../hooks/usePagination';
import type { CustomerLedgerResponse } from '../../types/pharmacy';
import { AppLoader } from '../common/AppLoader';

interface CustomerLedgerDrawerProps {
  customerId: string;
  onClose: () => void;
}

type LedgerTab = 'statement' | 'sales' | 'receipts';

export function CustomerLedgerDrawer({ customerId, onClose }: CustomerLedgerDrawerProps) {
  const [tab, setTab] = useState<LedgerTab>('statement');
  const ledgerPage = useServerPagination(`${customerId}|${tab}`);

  const { data, isLoading } = useQuery({
    queryKey: ['customer-ledger', customerId, tab, ledgerPage.page],
    queryFn: () => {
      const params = new URLSearchParams({
        tab,
        page: String(ledgerPage.page),
        pageSize: String(ledgerPage.pageSize),
      });
      return apiFetch<CustomerLedgerResponse>(
        `/customers/${customerId}/ledger?${params.toString()}`,
      );
    },
    placeholderData: (prev) => prev,
  });

  const controlsProps = toPaginationControlsProps(data?.pagination, ledgerPage.setPage);

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40 lg:backdrop-blur-[4px]">
      <div className="flex h-full w-full max-w-3xl flex-col bg-white shadow-xl pt-safe pb-safe">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 sm:px-6 py-3 sm:py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {data?.customer.name ?? 'Customer Ledger'}
            </h2>
            {data && (
              <p className="text-xs text-slate-500">
                {data.customer.phone ?? 'No mobile'}
                {data.customer.aadhaarMasked
                  ? ` · Aadhaar ${data.customer.aadhaarMasked}`
                  : ''}
                {data.customer.isCreditAllowed
                  ? ` · Credit Limit ${formatINR(Number(data.customer.creditLimit))}`
                  : ' · Cash Account'}
                {!data.customer.isActive ? ' · Inactive' : ''}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {isLoading || !data ? (
          <div className="flex flex-1 items-center justify-center p-8">
            <AppLoader label="Loading customer ledger statement..." />
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <SummaryTile label="Opening" value={formatINR(data.summary.openingBalance)} />
              <SummaryTile label="Sales" value={formatINR(data.summary.totalSales)} />
              <SummaryTile label="Returns" value={formatINR(data.summary.totalReturns)} />
              <SummaryTile label="Receipts" value={formatINR(data.summary.totalReceipts)} />
              <SummaryTile
                label="Outstanding"
                value={formatINR(data.summary.outstandingBalance)}
                highlight
              />
            </div>

            <div className="flex gap-2 border-b border-slate-200 pb-2">
              {(
                [
                  {
                    id: 'statement',
                    label: `Ledger Statement (${data.tabCounts?.statement ?? data.statement.length})`,
                  },
                  {
                    id: 'sales',
                    label: `Purchase History (${data.tabCounts?.sales ?? data.sales.length})`,
                  },
                  {
                    id: 'receipts',
                    label: `Receipts (${data.tabCounts?.receipts ?? data.receipts.length})`,
                  },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    tab === t.id
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tab === 'statement' && (
              <div className="overflow-hidden rounded-xl border border-slate-200">
                <div className="overflow-x-auto">
                  <div className="md:hidden divide-y divide-slate-100">
                    {data.statement.map((row) => (
                      <div key={row.id} className="p-3 space-y-1 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900">{row.reference}</div>
                            <div className="text-[11px] text-slate-500">
                              {formatShortDate(row.date)} ·{' '}
                              <span className="font-mono">{row.type}</span>
                            </div>
                            {row.notes && (
                              <div className="text-[11px] text-slate-400">{row.notes}</div>
                            )}
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-bold tabular-nums text-slate-900">
                              {formatINR(row.runningBalance)}
                            </div>
                            <div className="text-[10px] text-slate-400">Balance</div>
                          </div>
                        </div>
                        <div className="flex gap-3 text-[11px] tabular-nums">
                          {row.debit > 0 && (
                            <span className="text-rose-700">Debit +{formatINR(row.debit)}</span>
                          )}
                          {row.credit > 0 && (
                            <span className="text-emerald-700">Credit -{formatINR(row.credit)}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <table className="hidden md:table w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5">Date</th>
                        <th className="px-3 py-2.5">Type</th>
                        <th className="px-3 py-2.5">Reference</th>
                        <th className="px-3 py-2.5 text-right">Debit (+)</th>
                        <th className="px-3 py-2.5 text-right">Credit (-)</th>
                        <th className="px-3 py-2.5 text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.statement.map((row) => (
                        <tr key={row.id}>
                          <td className="px-3 py-2.5 whitespace-nowrap text-slate-600">
                            {formatShortDate(row.date)}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-[11px]">{row.type}</td>
                          <td className="px-3 py-2.5">
                            <div className="font-medium text-slate-900">{row.reference}</div>
                            {row.notes && <div className="text-slate-400">{row.notes}</div>}
                          </td>
                          <td className="px-3 py-2.5 text-right text-rose-700">
                            {row.debit > 0 ? formatINR(row.debit) : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right text-emerald-700">
                            {row.credit > 0 ? formatINR(row.credit) : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                            {formatINR(row.runningBalance)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <PaginationControls {...controlsProps} />
              </div>
            )}

            {tab === 'sales' && (
              <div className="overflow-hidden rounded-xl border border-slate-200">
                <div className="overflow-x-auto">
                  <div className="md:hidden divide-y divide-slate-100">
                    {data.sales.length === 0 ? (
                      <p className="px-3 py-6 text-center text-xs text-slate-400">
                        No purchase history yet.
                      </p>
                    ) : (
                      data.sales.map((s) => (
                        <div key={s.id} className="p-3 space-y-1 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-mono font-semibold text-slate-900">
                                {s.invoiceNumber}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {formatShortDate(s.invoiceDate)} ·{' '}
                                {s.status === 'CANCELLED' ? 'CANCELLED' : s.paymentStatus}
                              </div>
                            </div>
                            <div className="font-bold tabular-nums text-slate-900">
                              {formatINR(Number(s.totalAmount))}
                            </div>
                          </div>
                          <div className="flex gap-3 text-[11px] text-slate-600 tabular-nums">
                            <span className="text-emerald-700">
                              Paid {formatINR(Number(s.paidAmount))}
                            </span>
                            <span className="text-amber-700">
                              Due {formatINR(Number(s.balanceDue))}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <table className="hidden md:table w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5">Date</th>
                        <th className="px-3 py-2.5">Invoice #</th>
                        <th className="px-3 py-2.5">Status</th>
                        <th className="px-3 py-2.5 text-right">Paid</th>
                        <th className="px-3 py-2.5 text-right">Due</th>
                        <th className="px-3 py-2.5 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.sales.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-3 py-6 text-center text-slate-400">
                            No purchase history yet.
                          </td>
                        </tr>
                      ) : (
                        data.sales.map((s) => (
                          <tr key={s.id}>
                            <td className="px-3 py-2.5">{formatShortDate(s.invoiceDate)}</td>
                            <td className="px-3 py-2.5 font-mono font-medium">
                              {s.invoiceNumber}
                            </td>
                            <td className="px-3 py-2.5">
                              {s.status === 'CANCELLED' ? 'CANCELLED' : s.paymentStatus}
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              {formatINR(Number(s.paidAmount))}
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              {formatINR(Number(s.balanceDue))}
                            </td>
                            <td className="px-3 py-2.5 text-right font-semibold">
                              {formatINR(Number(s.totalAmount))}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <PaginationControls {...controlsProps} />
              </div>
            )}

            {tab === 'receipts' && (
              <div className="overflow-hidden rounded-xl border border-slate-200">
                <div className="overflow-x-auto">
                  <div className="md:hidden divide-y divide-slate-100">
                    {data.receipts.length === 0 ? (
                      <p className="px-3 py-6 text-center text-xs text-slate-400">
                        No receipts recorded yet.
                      </p>
                    ) : (
                      data.receipts.map((pay) => (
                        <div key={pay.id} className="flex items-center justify-between gap-2 p-3 text-xs">
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900">
                              {pay.mode} · {formatShortDate(pay.paymentDate)}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {pay.referenceNumber ?? pay.notes ?? '—'}
                            </div>
                          </div>
                          <div className="font-bold tabular-nums text-emerald-700 shrink-0">
                            {formatINR(Number(pay.amount))}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <table className="hidden md:table w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5">Date</th>
                        <th className="px-3 py-2.5">Mode</th>
                        <th className="px-3 py-2.5">Reference / Notes</th>
                        <th className="px-3 py-2.5 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.receipts.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-3 py-6 text-center text-slate-400">
                            No receipts recorded yet.
                          </td>
                        </tr>
                      ) : (
                        data.receipts.map((pay) => (
                          <tr key={pay.id}>
                            <td className="px-3 py-2.5">{formatShortDate(pay.paymentDate)}</td>
                            <td className="px-3 py-2.5">{pay.mode}</td>
                            <td className="px-3 py-2.5">
                              {pay.referenceNumber ?? pay.notes ?? '—'}
                            </td>
                            <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">
                              {formatINR(Number(pay.amount))}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <PaginationControls {...controlsProps} />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function SummaryTile({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-lg border p-3 ${
        highlight ? 'border-teal-200 bg-teal-50' : 'border-slate-200 bg-slate-50'
      }`}
    >
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className="mt-0.5 text-sm font-bold text-slate-900">{value}</div>
    </div>
  );
}
