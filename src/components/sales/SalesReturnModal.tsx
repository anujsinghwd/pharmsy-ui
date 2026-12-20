import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, X } from 'lucide-react';
import { ApiError, apiFetch } from '../../lib/api';
import { formatINR, formatShortDate } from '../../lib/format';
import {
  CompactSelect,
  type CompactSelectOption,
} from '../common/CompactSelect';
import type {
  PaymentMode,
  ReturnDisposition,
  SaleInvoice,
} from '../../types/pharmacy';

const DISPOSITION_OPTIONS: Array<CompactSelectOption<ReturnDisposition>> = [
  {
    value: 'RESELLABLE',
    label: 'Resellable',
    description: 'Add back to sellable stock',
    tone: 'emerald',
  },
  {
    value: 'DAMAGED',
    label: 'Damaged',
    description: 'Move to non-sellable quarantine',
    tone: 'amber',
  },
  {
    value: 'OPENED',
    label: 'Opened Pack',
    description: 'Move to non-sellable quarantine',
    tone: 'amber',
  },
  {
    value: 'EXPIRED',
    label: 'Expired',
    description: 'Block from future sales',
    tone: 'rose',
  },
];

const REFUND_MODE_OPTIONS: Array<CompactSelectOption<PaymentMode>> = [
  { value: 'CASH', label: 'Cash Refund', description: 'Paid out from cash drawer', tone: 'teal' },
  { value: 'UPI', label: 'UPI Refund', description: 'Transferred via UPI', tone: 'teal' },
  { value: 'CARD', label: 'Card Reversal', description: 'Card terminal refund', tone: 'slate' },
  { value: 'BANK', label: 'Bank Transfer', description: 'NEFT / IMPS / account transfer', tone: 'slate' },
  { value: 'CREDIT_NOTE', label: 'Customer Credit Note', description: 'Adjust customer balance', tone: 'amber' },
];

interface SalesReturnModalProps {
  initialInvoice?: SaleInvoice | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

interface ReturnLineState {
  batchId: string;
  qtyBaseUnits: number;
  disposition: ReturnDisposition;
  unitPrice: number;
}

export function SalesReturnModal({
  initialInvoice,
  onClose,
  onSaved,
}: SalesReturnModalProps) {
  const queryClient = useQueryClient();
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [selectedInvoice, setSelectedInvoice] = useState<SaleInvoice | null>(
    initialInvoice ?? null,
  );
  const [reason, setReason] = useState('');
  const [refundMode, setRefundMode] = useState<PaymentMode>('CASH');
  const [lines, setLines] = useState<Record<string, ReturnLineState>>(() => {
    if (!initialInvoice) return {};
    const map: Record<string, ReturnLineState> = {};
    for (const item of initialInvoice.items) {
      const expired = new Date(item.batch.expiryDate).getTime() <= Date.now();
      map[item.id] = {
        batchId: item.batchId,
        qtyBaseUnits: 0,
        disposition: expired ? 'EXPIRED' : 'RESELLABLE',
        unitPrice: Number((Number(item.lineTotal) / Math.max(1, item.baseUnitsSold)).toFixed(2)),
      };
    }
    return map;
  });

  const { data: matchingSales = [] } = useQuery({
    queryKey: ['sales-search-return', invoiceSearch],
    queryFn: () => {
      const params = new URLSearchParams({ status: 'FINALIZED' });
      if (invoiceSearch.trim()) params.set('q', invoiceSearch.trim());
      return apiFetch<SaleInvoice[]>(`/sales?${params.toString()}`);
    },
    enabled: !selectedInvoice,
  });

  function selectInvoice(inv: SaleInvoice) {
    setSelectedInvoice(inv);
    const map: Record<string, ReturnLineState> = {};
    for (const item of inv.items) {
      const expired = new Date(item.batch.expiryDate).getTime() <= Date.now();
      map[item.id] = {
        batchId: item.batchId,
        qtyBaseUnits: 0,
        disposition: expired ? 'EXPIRED' : 'RESELLABLE',
        unitPrice: Number((Number(item.lineTotal) / Math.max(1, item.baseUnitsSold)).toFixed(2)),
      };
    }
    setLines(map);
  }

  const activeItems = useMemo(
    () => Object.values(lines).filter((l) => l.qtyBaseUnits > 0),
    [lines],
  );

  const totalRefund = useMemo(
    () => activeItems.reduce((sum, l) => sum + l.qtyBaseUnits * l.unitPrice, 0),
    [activeItems],
  );

  const mutation = useMutation({
    mutationFn: () => {
      if (!selectedInvoice) throw new Error('Select original invoice');
      return apiFetch('/sales/returns', {
        method: 'POST',
        body: JSON.stringify({
          saleInvoiceId: selectedInvoice.id,
          reason: reason.trim(),
          refundMode,
          items: activeItems.map((l) => ({
            batchId: l.batchId,
            qtyBaseUnits: l.qtyBaseUnits,
            disposition: l.disposition,
            unitPrice: l.unitPrice,
          })),
        }),
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['sales'] });
      await queryClient.invalidateQueries({ queryKey: ['sales-returns'] });
      await queryClient.invalidateQueries({ queryKey: ['inventory-batches'] });
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onSaved(
        `Processed sales return against ${selectedInvoice?.invoiceNumber} (${formatINR(totalRefund)}).`,
      );
      onClose();
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedInvoice || activeItems.length === 0) return;
    mutation.mutate();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 lg:backdrop-blur-[4px] p-3 sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900">Process Sales Return</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Reference original invoice, select returned quantities, stock disposition, and refund mode.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!selectedInvoice ? (
          <div className="mt-5 space-y-4">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={invoiceSearch}
                onChange={(e) => setInvoiceSearch(e.target.value)}
                placeholder="Search original invoice # or customer name/phone..."
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
              {matchingSales.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-400">
                  No finalized sales invoices found.
                </p>
              ) : (
                matchingSales.map((inv) => (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => selectInvoice(inv)}
                    className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-slate-50"
                  >
                    <div>
                      <div className="font-mono text-xs font-bold text-slate-900">
                        {inv.invoiceNumber}
                      </div>
                      <div className="text-xs text-slate-500">
                        {inv.customer.name} · {formatShortDate(inv.invoiceDate)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-semibold text-slate-900">
                        {formatINR(Number(inv.totalAmount))}
                      </div>
                      <div className="text-[11px] text-teal-700">Select →</div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="rounded bg-white px-2 py-0.5 font-mono font-bold text-slate-900 border border-slate-200">
                  {selectedInvoice.invoiceNumber}
                </span>
                <span className="font-semibold text-slate-800">
                  {selectedInvoice.customer.name}
                </span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-600">
                  Invoice Total{' '}
                  <strong className="text-slate-900">
                    {formatINR(Number(selectedInvoice.totalAmount))}
                  </strong>
                </span>
                {Number(selectedInvoice.balanceDue) > 0 && (
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">
                    Due {formatINR(Number(selectedInvoice.balanceDue))}
                  </span>
                )}
              </div>
              {!initialInvoice && (
                <button
                  type="button"
                  onClick={() => setSelectedInvoice(null)}
                  className="text-xs font-semibold text-teal-700 hover:underline"
                >
                  Change Invoice
                </button>
              )}
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              {/* Mobile item cards (< sm) */}
              <div className="sm:hidden divide-y divide-slate-100">
                {selectedInvoice.items.map((item) => {
                  const line = lines[item.id];
                  const expired =
                    new Date(item.batch.expiryDate).getTime() <= Date.now();
                  const availableDispositions = expired
                    ? DISPOSITION_OPTIONS.filter((o) => o.value === 'EXPIRED')
                    : DISPOSITION_OPTIONS;

                  return (
                    <div key={`m-${item.id}`} className="p-3 space-y-2.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900">
                            {item.medicine.name}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {item.batch.batchNumber} · Exp{' '}
                            {formatShortDate(item.batch.expiryDate)}
                            {expired ? ' (Expired)' : ''}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-bold tabular-nums text-slate-900">
                            {formatINR(line?.unitPrice ?? 0)}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Sold {item.baseUnitsSold} {item.medicine.baseUnit}s
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-12 items-end gap-2">
                        <div className="col-span-4">
                          <label className="block text-[10px] font-semibold text-slate-500">
                            Return Qty
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={item.baseUnitsSold}
                            value={line?.qtyBaseUnits ?? 0}
                            onChange={(e) => {
                              const val = Math.min(
                                item.baseUnitsSold,
                                Math.max(0, Math.trunc(Number(e.target.value))),
                              );
                              setLines((prev) => ({
                                ...prev,
                                [item.id]: { ...prev[item.id]!, qtyBaseUnits: val },
                              }));
                            }}
                            className="mt-1 h-8 w-full rounded-lg border border-slate-300 px-2 text-center text-xs tabular-nums focus:border-teal-600 focus:outline-none"
                          />
                        </div>
                        <div className="col-span-8">
                          <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                            Stock Disposition
                          </label>
                          <CompactSelect
                            disabled={expired}
                            options={availableDispositions}
                            value={expired ? 'EXPIRED' : line?.disposition ?? 'RESELLABLE'}
                            onChange={(val) =>
                              setLines((prev) => ({
                                ...prev,
                                [item.id]: {
                                  ...prev[item.id]!,
                                  disposition: val,
                                },
                              }))
                            }
                            minMenuWidth={220}
                            size="sm"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Aligned Desktop table (sm+) */}
              <table className="hidden sm:table w-full table-fixed text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <tr>
                    <th className="px-3.5 py-2.5">Medicine / Batch</th>
                    <th className="w-[104px] px-3 py-2.5 text-right">Sold (Base)</th>
                    <th className="w-[88px] px-3 py-2.5 text-center">Return Qty</th>
                    <th className="w-[180px] px-3 py-2.5">Stock Disposition</th>
                    <th className="w-[98px] px-3.5 py-2.5 text-right">Refund / Unit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedInvoice.items.map((item) => {
                    const line = lines[item.id];
                    const expired =
                      new Date(item.batch.expiryDate).getTime() <= Date.now();
                    const availableDispositions = expired
                      ? DISPOSITION_OPTIONS.filter((o) => o.value === 'EXPIRED')
                      : DISPOSITION_OPTIONS;

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/50">
                        <td className="px-3.5 py-2.5 align-middle">
                          <div className="font-semibold text-slate-900 truncate">
                            {item.medicine.name}
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                            {item.batch.batchNumber} · Exp{' '}
                            {formatShortDate(item.batch.expiryDate)}
                            {expired ? ' (Expired)' : ''}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 align-middle text-right whitespace-nowrap tabular-nums text-slate-700">
                          {item.baseUnitsSold} {item.medicine.baseUnit}s
                        </td>
                        <td className="px-3 py-2.5 align-middle text-center">
                          <input
                            type="number"
                            min={0}
                            max={item.baseUnitsSold}
                            value={line?.qtyBaseUnits ?? 0}
                            onChange={(e) => {
                              const val = Math.min(
                                item.baseUnitsSold,
                                Math.max(0, Math.trunc(Number(e.target.value))),
                              );
                              setLines((prev) => ({
                                ...prev,
                                [item.id]: { ...prev[item.id]!, qtyBaseUnits: val },
                              }));
                            }}
                            className="h-8 w-full rounded-lg border border-slate-300 px-2 text-center text-xs font-medium tabular-nums focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                          />
                        </td>
                        <td className="px-3 py-2.5 align-middle">
                          <CompactSelect
                            disabled={expired}
                            options={availableDispositions}
                            value={expired ? 'EXPIRED' : line?.disposition ?? 'RESELLABLE'}
                            onChange={(val) =>
                              setLines((prev) => ({
                                ...prev,
                                [item.id]: {
                                  ...prev[item.id]!,
                                  disposition: val,
                                },
                              }))
                            }
                            minMenuWidth={230}
                            size="sm"
                          />
                        </td>
                        <td className="px-3.5 py-2.5 align-middle text-right font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                          {formatINR(line?.unitPrice ?? 0)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Refund / Credit Mode
                </label>
                <CompactSelect
                  options={
                    selectedInvoice.customer.isDefaultCash
                      ? REFUND_MODE_OPTIONS.filter((o) => o.value !== 'CREDIT_NOTE')
                      : REFUND_MODE_OPTIONS
                  }
                  value={refundMode}
                  onChange={setRefundMode}
                  minMenuWidth={240}
                  size="md"
                />
              </div>

              <div className="flex h-[38px] items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5">
                <span className="text-xs font-semibold text-slate-600">
                  Total Refund / Credit
                </span>
                <span className="text-base font-bold tabular-nums text-slate-900">
                  {formatINR(totalRefund)}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Return Reason *
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Doctor changed prescription; sealed strip returned"
                className="h-[38px] w-full rounded-lg border border-slate-300 px-3 text-xs sm:text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            {mutation.isError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {mutation.error instanceof ApiError
                  ? mutation.error.message
                  : 'Failed to process sales return'}
              </div>
            )}

            <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={mutation.isPending || activeItems.length === 0}
                className="rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {mutation.isPending ? 'Processing...' : 'Save Sales Return'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
