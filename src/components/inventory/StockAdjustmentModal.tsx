import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { ApiError, apiFetch } from '../../lib/api';
import { formatShortDate, formatUnitStock } from '../../lib/format';
import type { BatchWithMedicine } from '../../types/pharmacy';

interface StockAdjustmentModalProps {
  batch: BatchWithMedicine;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function StockAdjustmentModal({
  batch,
  onClose,
  onSaved,
}: StockAdjustmentModalProps) {
  const queryClient = useQueryClient();
  const [direction, setDirection] = useState<'INCREASE' | 'DECREASE'>('DECREASE');
  const [isBaseUnit, setIsBaseUnit] = useState(true);
  const [qty, setQty] = useState('1');
  const [reason, setReason] = useState('');

  const rawQty = Math.max(0, Math.trunc(Number(qty || 0)));
  const deltaBaseUnits = isBaseUnit ? rawQty : rawQty * batch.medicine.conversionFactor;
  const signedDelta = direction === 'INCREASE' ? deltaBaseUnits : -deltaBaseUnits;
  const projectedBalance = batch.availableQtyBaseUnits + signedDelta;
  const wouldGoNegative = projectedBalance < 0;

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch('/inventory/adjustments', {
        method: 'POST',
        body: JSON.stringify({
          batchId: batch.id,
          direction,
          qty: rawQty,
          isBaseUnit,
          reason: reason.trim(),
        }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['inventory-batches'] });
      await queryClient.invalidateQueries({ queryKey: ['inventory-medicines'] });
      await queryClient.invalidateQueries({ queryKey: ['inventory-movements'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onSaved(
        `Adjusted ${batch.medicine.name} (Batch ${batch.batchNumber}) by ${signedDelta > 0 ? `+${signedDelta}` : signedDelta} ${batch.medicine.baseUnit}s.`,
      );
      onClose();
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (wouldGoNegative) return;
    mutation.mutate();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 lg:backdrop-blur-[4px] p-3 sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Stock Adjustment</h2>
            <p className="text-xs text-slate-500">
              {batch.medicine.name} · Batch <span className="font-mono">{batch.batchNumber}</span>{' '}
              (Exp {formatShortDate(batch.expiryDate)})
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

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
            Current Available:{' '}
            <strong>
              {formatUnitStock(
                batch.availableQtyBaseUnits,
                batch.medicine.conversionFactor,
                batch.medicine.sellingUnit,
                batch.medicine.baseUnit,
              )}
            </strong>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDirection('INCREASE')}
              className={`rounded-lg border py-2 text-xs font-semibold ${
                direction === 'INCREASE'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              + Increase Stock
            </button>
            <button
              type="button"
              onClick={() => setDirection('DECREASE')}
              className={`rounded-lg border py-2 text-xs font-semibold ${
                direction === 'DECREASE'
                  ? 'border-rose-600 bg-rose-50 text-rose-800'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              - Decrease Stock
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Unit</label>
              <select
                value={isBaseUnit ? 'base' : 'sell'}
                onChange={(e) => setIsBaseUnit(e.target.value === 'base')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="base">{batch.medicine.baseUnit}</option>
                <option value="sell">
                  {batch.medicine.sellingUnit} ({batch.medicine.conversionFactor}{' '}
                  {batch.medicine.baseUnit}s)
                </option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Quantity *</label>
              <input
                type="number"
                min={1}
                required
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div
            className={`rounded-lg px-3 py-2 text-xs ${
              wouldGoNegative
                ? 'border border-rose-200 bg-rose-50 text-rose-700'
                : 'border border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            {wouldGoNegative
              ? `Negative stock is not allowed (projected: ${projectedBalance} ${batch.medicine.baseUnit}s).`
              : `New batch balance after adjustment: ${projectedBalance} ${batch.medicine.baseUnit}s`}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Adjustment Reason *
            </label>
            <textarea
              required
              minLength={3}
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Damaged strip, physical cycle count variance, found unrecorded stock"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          {mutation.isError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {mutation.error instanceof ApiError
                ? mutation.error.message
                : 'Stock adjustment failed'}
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
              disabled={mutation.isPending || wouldGoNegative || rawQty <= 0}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {mutation.isPending ? 'Saving...' : 'Record Adjustment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
