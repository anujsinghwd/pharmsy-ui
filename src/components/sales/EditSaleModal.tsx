import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Trash2, X } from 'lucide-react';
import { ApiError, apiFetch } from '../../lib/api';
import { formatINR } from '../../lib/format';
import { SearchableCombobox } from '../common/SearchableCombobox';
import type { Customer, SaleInvoice } from '../../types/pharmacy';

interface EditSaleModalProps {
  invoice: SaleInvoice;
  onClose: () => void;
  onSaved: (message: string) => void;
}

interface EditableSaleLine {
  medicineId: string;
  medicineName: string;
  batchId: string;
  batchNumber: string;
  soldUnitName: string;
  soldQty: number;
  isBaseUnit: boolean;
  discountPct: number;
  unitPrice: number;
  conversionFactor: number;
  gstRate: number;
}

function deriveInitialCustomerDiscountPct(invoice: SaleInvoice): number {
  const afterItemDisc =
    Number(invoice.subtotal) - Number(invoice.itemDiscountTotal);
  if (afterItemDisc <= 0 || Number(invoice.customerDiscountAmount) <= 0) return 0;
  return Number(
    ((Number(invoice.customerDiscountAmount) / afterItemDisc) * 100).toFixed(2),
  );
}

export function EditSaleModal({ invoice, onClose, onSaved }: EditSaleModalProps) {
  const queryClient = useQueryClient();

  const [customerId, setCustomerId] = useState(invoice.customerId);
  const [customerDiscountPct, setCustomerDiscountPct] = useState<number>(() =>
    deriveInitialCustomerDiscountPct(invoice),
  );
  const [reason, setReason] = useState('');
  const [lines, setLines] = useState<EditableSaleLine[]>(() =>
    invoice.items.map((item) => ({
      medicineId: item.medicineId,
      medicineName: item.medicine.name,
      batchId: item.batchId,
      batchNumber: item.batch.batchNumber,
      soldUnitName: item.soldUnitName,
      soldQty: item.soldQty,
      isBaseUnit:
        item.medicine.conversionFactor > 1 &&
        item.soldUnitName === item.medicine.baseUnit,
      discountPct: Number(item.discountPct),
      unitPrice: Number(item.unitPrice),
      conversionFactor: item.medicine.conversionFactor,
      gstRate: Number(item.gstRate),
    })),
  );

  const { data: customers = [] } = useQuery({
    queryKey: ['customers', ''],
    queryFn: () => apiFetch<Customer[]>('/customers'),
  });

  const totals = useMemo(() => {
    let subtotal = 0;
    let itemDiscountTotal = 0;
    let gstAmount = 0;

    for (const line of lines) {
      const baseUnits = line.isBaseUnit
        ? line.soldQty
        : line.soldQty * line.conversionFactor;
      const gross = baseUnits * line.unitPrice;
      const disc = (gross * line.discountPct) / 100;
      const net = gross - disc;
      const gst = (net * line.gstRate) / 100;
      subtotal += gross;
      itemDiscountTotal += disc;
      gstAmount += gst;
    }

    const afterItem = subtotal - itemDiscountTotal;
    const customerDiscountAmount = (afterItem * customerDiscountPct) / 100;
    const grandTotal = Math.max(
      0,
      afterItem - customerDiscountAmount + gstAmount,
    );
    return {
      subtotal,
      itemDiscountTotal,
      customerDiscountAmount,
      gstAmount,
      grandTotal,
    };
  }, [lines, customerDiscountPct]);

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch<SaleInvoice>(`/sales/${invoice.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          customerId,
          customerDiscountPct,
          reason: reason.trim(),
          items: lines.map((l) => ({
            medicineId: l.medicineId,
            batchId: l.batchId,
            soldUnitName: l.soldUnitName,
            soldQty: l.soldQty,
            isBaseUnit: l.isBaseUnit,
            discountPct: l.discountPct,
          })),
        }),
      }),
    onSuccess: async (updated) => {
      await queryClient.invalidateQueries({ queryKey: ['sales'] });
      await queryClient.invalidateQueries({ queryKey: ['sale-detail', invoice.id] });
      await queryClient.invalidateQueries({ queryKey: ['sale-audit', invoice.id] });
      await queryClient.invalidateQueries({ queryKey: ['inventory-batches'] });
      await queryClient.invalidateQueries({ queryKey: ['medicines'] });
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
      onSaved(
        `Modified invoice ${updated.invoiceNumber} with audit record (New total: ${formatINR(Number(updated.totalAmount))}).`,
      );
      onClose();
    },
  });

  function updateLine(idx: number, patch: Partial<EditableSaleLine>) {
    setLines((prev) =>
      prev.map((line, i) => (i === idx ? { ...line, ...patch } : line)),
    );
  }

  function removeLine(idx: number) {
    setLines((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    mutation.mutate();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 lg:backdrop-blur-[4px] p-3 sm:p-4">
      <div className="flex max-h-[92dvh] w-full max-w-3xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 sm:px-6 py-3 sm:py-4">
          <div className="flex items-center gap-2 text-teal-700">
            <Pencil className="h-5 w-5" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Modify Sale Invoice {invoice.invoiceNumber}
              </h2>
              <p className="text-xs text-slate-500">
                Original and updated values are recorded in the immutable audit trail.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Customer
              </label>
              <SearchableCombobox
                options={customers
                  .filter((c) => c.isActive || c.id === customerId)
                  .map((c) => ({
                    id: c.id,
                    title: c.name,
                    subtitle: c.phone ?? (c.isDefaultCash ? 'Walk-in Cash Account' : 'No phone'),
                    badge: c.isCreditAllowed
                      ? `Due ${formatINR(Number(c.currentBalance))}`
                      : 'Cash',
                    badgeTone: c.isCreditAllowed ? 'amber' : 'slate',
                  }))}
                value={customerId}
                onChange={setCustomerId}
                placeholder="Select customer..."
                searchPlaceholder="Search customer by name or mobile..."
                minMenuWidth={300}
                maxVisibleRows={4}
                size="sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Customer Discount %
              </label>
              <input
                type="number"
                min={0}
                max={50}
                step={0.5}
                value={customerDiscountPct}
                onChange={(e) =>
                  setCustomerDiscountPct(Math.max(0, Number(e.target.value)))
                }
                className="mt-1 h-8 w-full rounded-lg border border-slate-300 px-3 text-xs focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">Medicine / Batch</th>
                  <th className="px-3 py-2.5">Unit</th>
                  <th className="px-3 py-2.5 text-right">Qty</th>
                  <th className="px-3 py-2.5 text-right">Disc %</th>
                  <th className="px-3 py-2.5 text-right">Est. Line Total</th>
                  <th className="px-3 py-2.5 text-right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lines.map((line, idx) => {
                  const baseUnits = line.isBaseUnit
                    ? line.soldQty
                    : line.soldQty * line.conversionFactor;
                  const gross = baseUnits * line.unitPrice;
                  const net = gross * (1 - line.discountPct / 100);
                  const total = net * (1 + line.gstRate / 100);
                  return (
                    <tr key={`${line.batchId}-${idx}`}>
                      <td className="px-3 py-2">
                        <div className="font-medium text-slate-900">
                          {line.medicineName}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          Batch {line.batchNumber}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-slate-600">{line.soldUnitName}</td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          min={1}
                          value={line.soldQty}
                          onChange={(e) =>
                            updateLine(idx, {
                              soldQty: Math.max(1, Number(e.target.value) || 1),
                            })
                          }
                          className="w-20 rounded border border-slate-300 px-2 py-1 text-right"
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={0.5}
                          value={line.discountPct}
                          onChange={(e) =>
                            updateLine(idx, {
                              discountPct: Math.max(
                                0,
                                Math.min(100, Number(e.target.value) || 0),
                              ),
                            })
                          }
                          className="w-20 rounded border border-slate-300 px-2 py-1 text-right"
                        />
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-slate-900">
                        {formatINR(total)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          disabled={lines.length <= 1}
                          onClick={() => removeLine(idx)}
                          title="Remove item"
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs sm:grid-cols-3">
            <div>
              <div className="text-slate-500">Original Total</div>
              <div className="font-semibold text-slate-900">
                {formatINR(Number(invoice.totalAmount))}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Already Paid</div>
              <div className="font-semibold text-emerald-700">
                {formatINR(Number(invoice.paidAmount))}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Updated Estimated Total</div>
              <div className="font-bold text-teal-800">
                {formatINR(totals.grandTotal)}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Modification Reason (min 3 chars) *
            </label>
            <textarea
              required
              minLength={3}
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Customer added 2 extra tablets / corrected customer discount"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          {mutation.isError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {mutation.error instanceof ApiError
                ? mutation.error.message
                : 'Failed to modify sale invoice'}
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
              disabled={mutation.isPending || reason.trim().length < 3}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {mutation.isPending ? 'Saving...' : 'Save Modification'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
