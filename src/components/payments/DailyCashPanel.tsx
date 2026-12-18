import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Lock, Wallet } from 'lucide-react';
import { ApiError, apiFetch } from '../../lib/api';
import { formatINR, formatShortDate } from '../../lib/format';
import { PaginationControls } from '../common/PaginationControls';
import { AppLoader } from '../common/AppLoader';
import {
  toPaginationControlsProps,
  useServerPagination,
} from '../../hooks/usePagination';
import type {
  DailyCashHistoryRecord,
  DailyCashSummary,
  PaginatedResponse,
} from '../../types/pharmacy';

export function DailyCashPanel() {
  const queryClient = useQueryClient();
  const [businessDate, setBusinessDate] = useState(
    () => new Date().toISOString().slice(0, 10),
  );
  const [openingCash, setOpeningCash] = useState('0');
  const [physicalClosingCash, setPhysicalClosingCash] = useState('');
  const [discrepancyReason, setDiscrepancyReason] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const { data: summary, isLoading } = useQuery({
    queryKey: ['cash-daily', businessDate],
    queryFn: () =>
      apiFetch<DailyCashSummary>(`/cash/daily?date=${encodeURIComponent(businessDate)}`),
  });

  const historyPage = useServerPagination();

  const { data: historyRes } = useQuery({
    queryKey: ['cash-history', historyPage.page],
    queryFn: () =>
      apiFetch<PaginatedResponse<DailyCashHistoryRecord>>(
        `/cash/history?page=${historyPage.page}&pageSize=${historyPage.pageSize}`,
      ),
    placeholderData: (prev) => prev,
  });

  const history = historyRes?.items ?? [];

  useEffect(() => {
    if (!summary) return;
    setOpeningCash(String(summary.openingCash));
    setPhysicalClosingCash(
      summary.physicalClosingCash !== null ? String(summary.physicalClosingCash) : '',
    );
    setDiscrepancyReason(summary.discrepancyReason ?? '');
  }, [summary]);

  const parsedOpening = Math.max(0, Number(openingCash || 0));
  const computedExpected = summary
    ? Number(
        (
          parsedOpening +
          summary.cashReceipts -
          summary.cashRefunds -
          summary.supplierCashPayments
        ).toFixed(2),
      )
    : 0;

  const hasPhysical = physicalClosingCash.trim() !== '';
  const parsedPhysical = hasPhysical ? Number(physicalClosingCash) : 0;
  const difference = hasPhysical
    ? Number((parsedPhysical - computedExpected).toFixed(2))
    : 0;
  const requiresExplanation = hasPhysical && difference !== 0;

  const closeMutation = useMutation({
    mutationFn: () =>
      apiFetch('/cash/close', {
        method: 'POST',
        body: JSON.stringify({
          date: businessDate,
          openingCash: parsedOpening,
          physicalClosingCash: parsedPhysical,
          discrepancyReason: discrepancyReason.trim() || undefined,
        }),
      }),
    onSuccess: async () => {
      setNotice(`Saved daily cash closing for ${businessDate}.`);
      await queryClient.invalidateQueries({ queryKey: ['cash-daily', businessDate] });
      await queryClient.invalidateQueries({ queryKey: ['cash-history'] });
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    closeMutation.mutate();
  }

  return (
    <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-xs">
        <div>
          <h2 className="text-xs font-semibold text-slate-900">
            Daily Sales &amp; Payment Reconciliation
          </h2>
          <p className="text-[11px] text-slate-500">
            Payment modes reported separately; compare physical closing cash with expected cash.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-600">Business Date</label>
          <input
            type="date"
            value={businessDate}
            onChange={(e) => {
              setNotice(null);
              setBusinessDate(e.target.value);
            }}
            className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium"
          />
        </div>
      </div>

      {isLoading || !summary ? (
        <div className="flex justify-center rounded-xl border border-slate-200 bg-white p-8">
          <AppLoader label="Loading daily cash summary..." />
        </div>
      ) : (
        <>
          <div className="grid shrink-0 grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <MethodCard
              label="Daily Sales"
              value={formatINR(summary.dailySalesTotal)}
              sub={`${summary.dailySalesCount} bills · Due ${formatINR(summary.dailyCreditPending)}`}
            />
            <MethodCard
              label="Cash Received"
              value={formatINR(summary.cashReceipts)}
              sub="Drawer inflow"
              tone="emerald"
            />
            <MethodCard
              label="UPI Received"
              value={formatINR(summary.upiReceipts)}
              sub="Digital receipt"
            />
            <MethodCard
              label="Card Receipts"
              value={formatINR(summary.cardReceipts)}
              sub="POS terminal"
            />
            <MethodCard
              label="Bank Receipts"
              value={formatINR(summary.bankReceipts)}
              sub="NEFT / IMPS"
            />
            <MethodCard
              label="Cash Outflow"
              value={formatINR(summary.cashRefunds + summary.supplierCashPayments)}
              sub={`Refunds ${formatINR(summary.cashRefunds)} · Paid ${formatINR(summary.supplierCashPayments)}`}
              tone="rose"
            />
          </div>

          <form
            onSubmit={handleSubmit}
            className="shrink-0 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-teal-700" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Cash Drawer Closing ({summary.businessDate})
                  </h3>
                  {summary.closedAt && (
                    <p className="text-[11px] text-slate-500">
                      Last closed {new Date(summary.closedAt).toLocaleString('en-IN')}
                      {summary.closedBy ? ` by ${summary.closedBy.fullName}` : ''}
                    </p>
                  )}
                </div>
              </div>
              {summary.closedAt && (
                <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                  <Lock className="h-3 w-3" />
                  Closed
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700">
                  Opening Cash Balance (₹) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  value={openingCash}
                  onChange={(e) => setOpeningCash(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <div className="text-[11px] font-semibold text-slate-500">
                  Expected Closing Cash
                </div>
                <div className="text-base font-bold text-slate-900">
                  {formatINR(computedExpected)}
                </div>
                <div className="text-[10px] text-slate-400">
                  Opening + Cash In - Refunds - Cash Paid
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700">
                  Physical Closing Cash (₹) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  value={physicalClosingCash}
                  onChange={(e) => setPhysicalClosingCash(e.target.value)}
                  placeholder="Counted cash in drawer"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            {hasPhysical && (
              <div
                className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-xs ${
                  difference === 0
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>
                  {difference === 0
                    ? 'Cash drawer balanced exactly (Difference: ₹0.00).'
                    : difference > 0
                      ? `Excess Cash Difference: +${formatINR(difference)} — explanation required.`
                      : `Cash Shortage Difference: ${formatINR(difference)} — explanation required.`}
                </span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Discrepancy Explanation {requiresExplanation ? '*' : '(Optional)'}
              </label>
              <input
                type="text"
                required={requiresExplanation}
                minLength={requiresExplanation ? 3 : undefined}
                value={discrepancyReason}
                onChange={(e) => setDiscrepancyReason(e.target.value)}
                placeholder="e.g. ₹50 petty cash spent on courier delivery"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            {closeMutation.isError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {closeMutation.error instanceof ApiError
                  ? closeMutation.error.message
                  : 'Failed to close daily cash register'}
              </div>
            )}

            {notice && (
              <div className="flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{notice}</span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={closeMutation.isPending || !hasPhysical}
                className="rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {closeMutation.isPending
                  ? 'Saving Closing...'
                  : summary.closedAt
                    ? 'Update Cash Closing'
                    : 'Close Daily Cash'}
              </button>
            </div>
          </form>

          <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:flex-1 lg:min-h-[170px]">
            <div className="shrink-0 border-b border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-900">
              Recent Daily Cash Closings
            </div>
            <div className="overflow-auto lg:flex-1 lg:min-h-0">
              <div className="md:hidden divide-y divide-slate-100">
                {history.length === 0 ? (
                  <p className="px-3 py-5 text-center text-xs text-slate-400">
                    No daily cash closings recorded yet.
                  </p>
                ) : (
                  history.map((h) => {
                    const diff = Number(h.cashDifference ?? 0);
                    return (
                      <div key={h.id} className="p-3 space-y-1.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-semibold text-slate-900">
                              {formatShortDate(h.businessDate)}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Opening {formatINR(Number(h.openingCash))}
                              {h.closedBy?.fullName ? ` · By ${h.closedBy.fullName}` : ''}
                            </div>
                          </div>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                              diff === 0
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            Diff {diff > 0 ? `+${formatINR(diff)}` : formatINR(diff)}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-700 tabular-nums">
                          <div>
                            Expected: <strong>{formatINR(Number(h.expectedClosingCash))}</strong>
                          </div>
                          <div className="text-right">
                            Physical:{' '}
                            <strong>
                              {h.physicalClosingCash !== null
                                ? formatINR(Number(h.physicalClosingCash))
                                : '—'}
                            </strong>
                          </div>
                        </div>

                        <div className="text-[11px] text-slate-600 tabular-nums">
                          Cash {formatINR(Number(h.cashSales))} · UPI{' '}
                          {formatINR(Number(h.upiSales))} · Card {formatINR(Number(h.cardSales))}{' '}
                          · Bank {formatINR(Number(h.bankSales))}
                        </div>
                        {h.discrepancyReason && (
                          <div className="text-[11px] text-slate-500">
                            Note: {h.discrepancyReason}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              <table className="hidden md:table w-full min-w-[680px] text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2 text-right">Opening</th>
                  <th className="px-3 py-2 text-right">Cash / UPI / Card / Bank</th>
                  <th className="px-3 py-2 text-right">Expected</th>
                  <th className="px-3 py-2 text-right">Physical</th>
                  <th className="px-3 py-2 text-right">Difference</th>
                  <th className="px-3 py-2">Explanation</th>
                  <th className="px-3 py-2">Closed By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-5 text-center text-slate-400">
                      No daily cash closings recorded yet.
                    </td>
                  </tr>
                ) : (
                  history.map((h) => {
                    const diff = Number(h.cashDifference ?? 0);
                    return (
                      <tr key={h.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-1.5 font-medium whitespace-nowrap">
                          {formatShortDate(h.businessDate)}
                        </td>
                        <td className="px-3 py-1.5 text-right">
                          {formatINR(Number(h.openingCash))}
                        </td>
                        <td className="px-3 py-1.5 text-right text-slate-600 whitespace-nowrap">
                          {formatINR(Number(h.cashSales))} / {formatINR(Number(h.upiSales))} /{' '}
                          {formatINR(Number(h.cardSales))} / {formatINR(Number(h.bankSales))}
                        </td>
                        <td className="px-3 py-1.5 text-right">
                          {formatINR(Number(h.expectedClosingCash))}
                        </td>
                        <td className="px-3 py-1.5 text-right font-semibold">
                          {h.physicalClosingCash !== null
                            ? formatINR(Number(h.physicalClosingCash))
                            : '—'}
                        </td>
                        <td
                          className={`px-3 py-1.5 text-right font-semibold ${
                            diff === 0 ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {diff > 0 ? `+${formatINR(diff)}` : formatINR(diff)}
                        </td>
                        <td className="px-3 py-1.5 text-slate-600">
                          {h.discrepancyReason ?? '—'}
                        </td>
                        <td className="px-3 py-1.5 text-slate-600">
                          {h.closedBy?.fullName ?? '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
            </div>
            <PaginationControls
              {...toPaginationControlsProps(historyRes, historyPage.setPage)}
            />
          </div>
        </>
      )}
    </div>
  );
}

function MethodCard({
  label,
  value,
  sub,
  tone = 'default',
}: {
  label: string;
  value: string;
  sub: string;
  tone?: 'default' | 'emerald' | 'rose';
}) {
  const styles = {
    default: 'border-slate-200 bg-white',
    emerald: 'border-emerald-200 bg-emerald-50/70',
    rose: 'border-rose-200 bg-rose-50/70',
  }[tone];

  return (
    <div className={`rounded-xl border p-3.5 shadow-xs ${styles}`}>
      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </div>
      <div className="mt-1 text-base font-bold text-slate-900">{value}</div>
      <div className="mt-0.5 text-[11px] text-slate-500">{sub}</div>
    </div>
  );
}
