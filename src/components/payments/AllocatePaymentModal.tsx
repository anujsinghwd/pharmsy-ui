import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { ApiError, apiFetch } from '../../lib/api';
import { formatINR, formatShortDate } from '../../lib/format';
import type { OpenInvoiceOption, PaymentRecord } from '../../types/pharmacy';
import { AppLoader } from '../common/AppLoader';

interface AllocatePaymentModalProps {
  payment: PaymentRecord;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function AllocatePaymentModal({
  payment,
  onClose,
  onSaved,
}: AllocatePaymentModalProps) {
  const queryClient = useQueryClient();
  const partyId =
    payment.direction === 'CUSTOMER_RECEIPT'
      ? payment.customerId
      : payment.supplierId;
  const available = Number(payment.unallocatedAmount);
  const [allocMap, setAllocMap] = useState<Record<string, string>>({});

  const { data: openInvoices = [], isLoading } = useQuery({
    queryKey: ['open-invoices', payment.direction, partyId],
    queryFn: () =>
      apiFetch<OpenInvoiceOption[]>(
        `/payments/open-invoices?direction=${payment.direction}&partyId=${partyId}`,
      ),
    enabled: Boolean(partyId),
  });

  const allocatedNow = useMemo(
    () =>
      Object.values(allocMap).reduce(
        (sum, val) => sum + Math.max(0, Number(val || 0)),
        0,
      ),
    [allocMap],
  );
  const exceeds = allocatedNow > available + 0.001;

  const mutation = useMutation({
    mutationFn: () => {
      const allocations = Object.entries(allocMap)
        .map(([invoiceId, val]) => ({
          invoiceId,
          amount: Number(Number(val || 0).toFixed(2)),
        }))
        .filter((a) => a.amount > 0);

      return apiFetch(`/payments/${payment.id}/allocate`, {
        method: 'POST',
        body: JSON.stringify({ allocations }),
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['payments'] });
      await queryClient.invalidateQueries({ queryKey: ['sales'] });
      await queryClient.invalidateQueries({ queryKey: ['purchases'] });
      onSaved(`Allocated ${formatINR(allocatedNow)} from payment.`);
      onClose();
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (allocatedNow <= 0 || exceeds) return;
    mutation.mutate();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 lg:backdrop-blur-[4px] p-3 sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Allocate Unallocated Payment
            </h2>
            <p className="text-xs text-slate-500">
              Available unallocated: <strong>{formatINR(available)}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {isLoading ? (
            <div className="flex justify-center py-6">
              <AppLoader label="Loading open invoices..." />
            </div>
          ) : openInvoices.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              No open unpaid/partial invoices found for this party.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Invoice #</th>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2 text-right">Due</th>
                    <th className="px-3 py-2 text-right">Allocate (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {openInvoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="px-3 py-2 font-mono font-semibold">
                        {inv.invoiceNumber}
                      </td>
                      <td className="px-3 py-2 text-slate-500">
                        {formatShortDate(inv.invoiceDate)}
                      </td>
                      <td className="px-3 py-2 text-right text-amber-700">
                        {formatINR(inv.balanceDue)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          max={Math.min(available, inv.balanceDue)}
                          value={allocMap[inv.id] ?? ''}
                          onChange={(e) =>
                            setAllocMap((prev) => ({ ...prev, [inv.id]: e.target.value }))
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

          {exceeds && (
            <div className="text-xs text-rose-700">
              Total allocated ({formatINR(allocatedNow)}) cannot exceed unallocated amount (
              {formatINR(available)}).
            </div>
          )}

          {mutation.isError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {mutation.error instanceof ApiError
                ? mutation.error.message
                : 'Allocation failed'}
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
              disabled={mutation.isPending || allocatedNow <= 0 || exceeds}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {mutation.isPending ? 'Allocating...' : 'Apply Allocation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
