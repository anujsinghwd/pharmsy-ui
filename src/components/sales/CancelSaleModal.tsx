import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, X } from 'lucide-react';
import { ApiError, apiFetch } from '../../lib/api';
import { formatINR } from '../../lib/format';
import type { SaleInvoice } from '../../types/pharmacy';

interface CancelSaleModalProps {
  invoice: SaleInvoice;
  onClose: () => void;
  onCancelled: (message: string) => void;
}

export function CancelSaleModal({
  invoice,
  onClose,
  onCancelled,
}: CancelSaleModalProps) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch<SaleInvoice>(`/sales/${invoice.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason.trim() }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['sales'] });
      await queryClient.invalidateQueries({ queryKey: ['sale-detail', invoice.id] });
      await queryClient.invalidateQueries({ queryKey: ['inventory-batches'] });
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onCancelled(`Cancelled invoice ${invoice.invoiceNumber} and restored stock.`);
      onClose();
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    mutation.mutate();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 lg:backdrop-blur-[4px] p-3 sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2 text-rose-700">
            <AlertTriangle className="h-5 w-5" />
            <h2 className="text-base font-bold text-slate-900">
              Cancel Invoice {invoice.invoiceNumber}
            </h2>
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
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            Finalized invoices are preserved in audit history (never deleted). Cancelling restores
            sold batch quantities and reverses any unpaid balance due ({formatINR(Number(invoice.balanceDue))}).
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Cancellation Reason (min 5 chars) *
            </label>
            <textarea
              required
              minLength={5}
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Wrong batch/strength billed by operator; re-billing required"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-rose-500 focus:outline-none"
            />
          </div>

          {mutation.isError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {mutation.error instanceof ApiError
                ? mutation.error.message
                : 'Failed to cancel invoice'}
            </div>
          )}

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Keep Invoice
            </button>
            <button
              type="submit"
              disabled={mutation.isPending || reason.trim().length < 5}
              className="rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
            >
              {mutation.isPending ? 'Cancelling...' : 'Confirm Cancellation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
