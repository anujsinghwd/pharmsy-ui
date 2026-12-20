import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { ApiError, apiFetch } from '../../lib/api';
import { formatINR, formatShortDate } from '../../lib/format';
import type {
  Customer,
  OpenInvoiceOption,
  PaymentDirection,
  PaymentMode,
  Supplier,
} from '../../types/pharmacy';

interface PaymentFormModalProps {
  initialDirection: PaymentDirection;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function PaymentFormModal({
  initialDirection,
  onClose,
  onSaved,
}: PaymentFormModalProps) {
  const queryClient = useQueryClient();
  const [direction, setDirection] = useState<PaymentDirection>(initialDirection);
  const [partyId, setPartyId] = useState('');
  const [mode, setMode] = useState<PaymentMode>('CASH');
  const [amount, setAmount] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [allocMap, setAllocMap] = useState<Record<string, string>>({});

  const { data: customers = [] } = useQuery({
    queryKey: ['customers', '', false],
    queryFn: () => apiFetch<Customer[]>('/customers'),
    enabled: direction === 'CUSTOMER_RECEIPT',
  });

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers', '', false],
    queryFn: () => apiFetch<Supplier[]>('/suppliers'),
    enabled: direction === 'SUPPLIER_PAYMENT',
  });

  const { data: openInvoices = [] } = useQuery({
    queryKey: ['open-invoices', direction, partyId],
    queryFn: () =>
      apiFetch<OpenInvoiceOption[]>(
        `/payments/open-invoices?direction=${direction}&partyId=${partyId}`,
      ),
    enabled: Boolean(partyId),
  });

  const paymentAmount = Math.max(0, Number(amount || 0));

  const allocatedTotal = useMemo(
    () =>
      Object.values(allocMap).reduce(
        (sum, val) => sum + Math.max(0, Number(val || 0)),
        0,
      ),
    [allocMap],
  );

  const unallocated = Number((paymentAmount - allocatedTotal).toFixed(2));
  const exceedsPayment = allocatedTotal > paymentAmount + 0.001;

  function handleDirectionChange(next: PaymentDirection) {
    setDirection(next);
    setPartyId('');
    setAllocMap({});
  }

  function handlePartyChange(nextId: string) {
    setPartyId(nextId);
    setAllocMap({});
  }

  function autoAllocateOldest() {
    let remaining = paymentAmount;
    const next: Record<string, string> = {};
    for (const inv of openInvoices) {
      if (remaining <= 0) break;
      const alloc = Math.min(remaining, inv.balanceDue);
      if (alloc > 0) {
        next[inv.id] = alloc.toFixed(2);
        remaining = Number((remaining - alloc).toFixed(2));
      }
    }
    setAllocMap(next);
  }

  const mutation = useMutation({
    mutationFn: () => {
      const allocations = Object.entries(allocMap)
        .map(([invoiceId, val]) => ({
          invoiceId,
          amount: Number(Number(val || 0).toFixed(2)),
        }))
        .filter((a) => a.amount > 0);

      return apiFetch('/payments', {
        method: 'POST',
        body: JSON.stringify({
          direction,
          partyId,
          mode,
          amount: Number(paymentAmount.toFixed(2)),
          referenceNumber: referenceNumber.trim() || undefined,
          notes: notes.trim() || undefined,
          allocations,
        }),
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['payments'] });
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
      await queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      await queryClient.invalidateQueries({ queryKey: ['sales'] });
      await queryClient.invalidateQueries({ queryKey: ['purchases'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onSaved(
        direction === 'CUSTOMER_RECEIPT'
          ? `Recorded customer receipt of ${formatINR(paymentAmount)}.`
          : `Recorded supplier payment of ${formatINR(paymentAmount)}.`,
      );
      onClose();
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!partyId || paymentAmount <= 0 || exceedsPayment) return;
    mutation.mutate();
  }

  const partyList =
    direction === 'CUSTOMER_RECEIPT'
      ? customers.filter((c) => !c.isDefaultCash)
      : suppliers;

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-slate-900/45 lg:backdrop-blur-[4px] p-0 sm:items-center sm:p-4">
      <div className="flex h-full w-full flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[92dvh] sm:max-w-2xl sm:rounded-2xl sm:border sm:border-slate-200 sm:shadow-xl">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              {direction === 'CUSTOMER_RECEIPT'
                ? 'Record Customer Receipt'
                : 'Record Supplier Payment'}
            </h2>
            <p className="hidden sm:block mt-0.5 text-xs text-slate-500">
              Supports partial payments, multi-invoice allocation, and unallocated advances.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition-colors hover:bg-slate-200 hover:text-slate-900"
          >
            <X className="h-4 w-4 sm:h-5 sm:w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 min-h-0 flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-white px-4 py-4 sm:px-6 sm:py-5 space-y-5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleDirectionChange('CUSTOMER_RECEIPT')}
              className={`rounded-lg border py-2 text-xs font-semibold ${
                direction === 'CUSTOMER_RECEIPT'
                  ? 'border-teal-700 bg-teal-50 text-teal-800'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              Customer Receipt (In)
            </button>
            <button
              type="button"
              onClick={() => handleDirectionChange('SUPPLIER_PAYMENT')}
              className={`rounded-lg border py-2 text-xs font-semibold ${
                direction === 'SUPPLIER_PAYMENT'
                  ? 'border-teal-700 bg-teal-50 text-teal-800'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              Supplier Payment (Out)
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                {direction === 'CUSTOMER_RECEIPT' ? 'Customer *' : 'Supplier *'}
              </label>
              <select
                required
                value={partyId}
                onChange={(e) => handlePartyChange(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">
                  Select {direction === 'CUSTOMER_RECEIPT' ? 'customer' : 'supplier'}...
                </option>
                {partyList.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} {p.phone ? `(${p.phone})` : ''} · Balance:{' '}
                    {formatINR(Number(p.currentBalance))}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Payment Mode *
              </label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as PaymentMode)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="CARD">Card</option>
                <option value="BANK">Bank Transfer</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Amount (₹) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Transaction Reference #
              </label>
              <input
                type="text"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder="UPI ID / UTR / Cheque #"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Notes</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional remarks"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {partyId && (
            <div className="space-y-2.5 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Allocate Against Open Invoices ({openInvoices.length})
                </h3>
                {openInvoices.length > 0 && paymentAmount > 0 && (
                  <button
                    type="button"
                    onClick={autoAllocateOldest}
                    className="rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                  >
                    Auto-allocate Oldest First
                  </button>
                )}
              </div>

              {openInvoices.length === 0 ? (
                <p className="rounded-lg bg-slate-50 px-3 py-3 text-xs text-slate-500">
                  No open unpaid/partial invoices. This payment will be recorded as unallocated on-account credit.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2">Invoice #</th>
                        <th className="px-3 py-2">Date</th>
                        <th className="px-3 py-2 text-right">Total</th>
                        <th className="px-3 py-2 text-right">Due</th>
                        <th className="px-3 py-2 text-right">Allocate (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {openInvoices.map((inv) => (
                        <tr key={inv.id}>
                          <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                            {inv.invoiceNumber}
                          </td>
                          <td className="px-3 py-2 text-slate-500">
                            {formatShortDate(inv.invoiceDate)}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {formatINR(inv.totalAmount)}
                          </td>
                          <td className="px-3 py-2 text-right font-medium text-amber-700">
                            {formatINR(inv.balanceDue)}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              max={inv.balanceDue}
                              value={allocMap[inv.id] ?? ''}
                              onChange={(e) =>
                                setAllocMap((prev) => ({
                                  ...prev,
                                  [inv.id]: e.target.value,
                                }))
                              }
                              placeholder="0.00"
                              className="w-24 rounded border border-slate-300 px-2 py-1 text-right"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex flex-wrap justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                <span>
                  Allocated: <strong>{formatINR(allocatedTotal)}</strong>
                </span>
                <span className={exceedsPayment ? 'text-rose-700 font-semibold' : 'text-amber-700 font-semibold'}>
                  {exceedsPayment
                    ? 'Allocated total exceeds payment amount!'
                    : `Unallocated: ${formatINR(Math.max(0, unallocated))}`}
                </span>
              </div>
            </div>
          )}

          {mutation.isError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {mutation.error instanceof ApiError
                ? mutation.error.message
                : 'Failed to record payment'}
            </div>
          )}
          </div>

          <div className="flex shrink-0 items-center gap-2.5 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgba(15,23,42,0.04)] sm:justify-end sm:gap-3 sm:px-6 sm:py-4 sm:shadow-none">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none rounded-xl sm:rounded-lg border border-slate-300 bg-white px-4 py-2.5 sm:py-2 text-sm font-semibold sm:font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                mutation.isPending || !partyId || paymentAmount <= 0 || exceedsPayment
              }
              className="flex-[2] sm:flex-none rounded-xl sm:rounded-lg bg-teal-700 px-5 py-2.5 sm:py-2 text-sm font-semibold text-white shadow-xs hover:bg-teal-800 disabled:opacity-50"
            >
              {mutation.isPending ? 'Saving...' : 'Save Payment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
