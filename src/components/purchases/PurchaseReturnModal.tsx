import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, X } from 'lucide-react';
import { ApiError, apiFetch } from '../../lib/api';
import { formatINR, formatShortDate } from '../../lib/format';
import {
  SearchableCombobox,
  type SearchableOption,
} from '../common/SearchableCombobox';
import type { PurchaseInvoice, SupplierOption } from '../../types/pharmacy';

interface PurchaseReturnModalProps {
  initialPurchase?: PurchaseInvoice | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

interface ReturnLineState {
  batchId: string;
  qtyBaseUnits: number;
  unitPrice: number;
}

export function PurchaseReturnModal({
  initialPurchase,
  onClose,
  onSaved,
}: PurchaseReturnModalProps) {
  const queryClient = useQueryClient();
  const [supplierFilter, setSupplierFilter] = useState(
    initialPurchase?.supplierId ?? '',
  );
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [selectedPurchase, setSelectedPurchase] = useState<PurchaseInvoice | null>(
    initialPurchase ?? null,
  );
  const [reason, setReason] = useState('');

  const [lines, setLines] = useState<Record<string, ReturnLineState>>(() => {
    if (!initialPurchase) return {};
    const map: Record<string, ReturnLineState> = {};
    for (const item of initialPurchase.items) {
      const basePrice = Number(
        (Number(item.purchasePrice) / Math.max(1, item.medicine.conversionFactor)).toFixed(2),
      );
      map[item.id] = {
        batchId: item.batchId,
        qtyBaseUnits: 0,
        unitPrice: basePrice,
      };
    }
    return map;
  });

  const { data: suppliers = [] } = useQuery({
    queryKey: ['supplier-options', 'full'],
    queryFn: () => apiFetch<SupplierOption[]>('/suppliers/options'),
    enabled: !selectedPurchase,
  });

  const { data: matchingPurchases = [] } = useQuery({
    queryKey: ['purchases-search-return', invoiceSearch, supplierFilter],
    queryFn: () => {
      const params = new URLSearchParams();
      if (invoiceSearch.trim()) params.set('q', invoiceSearch.trim());
      if (supplierFilter) params.set('supplierId', supplierFilter);
      const qs = params.toString();
      return apiFetch<PurchaseInvoice[]>(`/purchases${qs ? `?${qs}` : ''}`);
    },
    enabled: !selectedPurchase,
  });

  function selectPurchase(inv: PurchaseInvoice) {
    setSelectedPurchase(inv);
    const map: Record<string, ReturnLineState> = {};
    for (const item of inv.items) {
      const basePrice = Number(
        (Number(item.purchasePrice) / Math.max(1, item.medicine.conversionFactor)).toFixed(2),
      );
      map[item.id] = {
        batchId: item.batchId,
        qtyBaseUnits: 0,
        unitPrice: basePrice,
      };
    }
    setLines(map);
  }

  const supplierOptions = useMemo<SearchableOption[]>(
    () => [
      { id: '', title: 'All Suppliers', subtitle: 'Show invoices from every supplier' },
      ...suppliers.map((s) => ({
        id: s.id,
        title: s.name,
        subtitle: [s.contactPerson, s.phone].filter(Boolean).join(' · '),
        badge:
          Number(s.currentBalance) > 0
            ? `Due ${formatINR(Number(s.currentBalance))}`
            : undefined,
        badgeTone: 'amber' as const,
      })),
    ],
    [suppliers],
  );

  const activeItems = useMemo(
    () => Object.values(lines).filter((l) => l.qtyBaseUnits > 0),
    [lines],
  );

  const totalReturnAmount = useMemo(
    () => activeItems.reduce((sum, l) => sum + l.qtyBaseUnits * l.unitPrice, 0),
    [activeItems],
  );

  const mutation = useMutation({
    mutationFn: () => {
      if (!selectedPurchase) throw new Error('Select original purchase invoice');
      return apiFetch('/purchases/returns', {
        method: 'POST',
        body: JSON.stringify({
          supplierId: selectedPurchase.supplierId,
          purchaseInvoiceId: selectedPurchase.id,
          reason: reason.trim(),
          items: activeItems.map((l) => ({
            batchId: l.batchId,
            qtyBaseUnits: l.qtyBaseUnits,
            isBaseUnit: true,
            unitPrice: l.unitPrice,
            isPricePerSellingUnit: false,
          })),
        }),
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['purchases'] });
      await queryClient.invalidateQueries({ queryKey: ['purchase-returns'] });
      await queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      await queryClient.invalidateQueries({ queryKey: ['inventory-batches'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onSaved(
        `Processed purchase return against ${selectedPurchase?.supplierInvoiceNumber} (${formatINR(totalReturnAmount)}).`,
      );
      onClose();
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPurchase || activeItems.length === 0) return;
    mutation.mutate();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 lg:backdrop-blur-[4px] p-3 sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Process Purchase Return</h2>
            <p className="text-xs text-slate-500">
              Select original purchase invoice, enter return quantities, and adjust batch stock &amp; supplier payable.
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

        {!selectedPurchase ? (
          <div className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600">
                  Filter by Supplier
                </label>
                <SearchableCombobox
                  options={supplierOptions}
                  value={supplierFilter}
                  onChange={setSupplierFilter}
                  placeholder="All Suppliers"
                  searchPlaceholder="Search supplier by name or phone..."
                  minMenuWidth={300}
                  maxVisibleRows={4}
                  size="md"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600">
                  Search Purchase Invoice #
                </label>
                <div className="relative mt-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={invoiceSearch}
                    onChange={(e) => setInvoiceSearch(e.target.value)}
                    placeholder="Search supplier invoice #..."
                    className="h-[38px] w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
              {matchingPurchases.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-400">
                  No purchase invoices found.
                </p>
              ) : (
                matchingPurchases.map((inv) => (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => selectPurchase(inv)}
                    className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-slate-50"
                  >
                    <div>
                      <div className="font-mono text-xs font-bold text-slate-900">
                        {inv.supplierInvoiceNumber}
                      </div>
                      <div className="text-xs text-slate-500">
                        {inv.supplier.name} · {formatShortDate(inv.invoiceDate)}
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
          <form onSubmit={handleSubmit} className="mt-5 space-y-5">
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
              <div>
                <span className="font-mono font-bold text-slate-900">
                  {selectedPurchase.supplierInvoiceNumber}
                </span>{' '}
                · {selectedPurchase.supplier.name} · Total{' '}
                {formatINR(Number(selectedPurchase.totalAmount))}
              </div>
              {!initialPurchase && (
                <button
                  type="button"
                  onClick={() => setSelectedPurchase(null)}
                  className="font-semibold text-teal-700 hover:underline"
                >
                  Change Invoice
                </button>
              )}
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">Medicine / Batch</th>
                    <th className="px-3 py-2.5 text-right">Purchased (Base)</th>
                    <th className="px-3 py-2.5 text-right">In Stock</th>
                    <th className="px-3 py-2.5">Return Qty (Base)</th>
                    <th className="px-3 py-2.5 text-right">Price / Base Unit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedPurchase.items.map((item) => {
                    const line = lines[item.id];
                    const available = item.batch.availableQtyBaseUnits ?? item.qtyBaseUnits;
                    const maxReturnable = Math.min(item.qtyBaseUnits, available);

                    return (
                      <tr key={item.id}>
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-slate-900">
                            {item.medicine.name}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {item.batch.batchNumber} · Exp{' '}
                            {formatShortDate(item.batch.expiryDate)}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {item.qtyBaseUnits} {item.medicine.baseUnit}s
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {available} {item.medicine.baseUnit}s
                        </td>
                        <td className="px-3 py-2.5 align-middle">
                          <input
                            type="number"
                            min={0}
                            max={maxReturnable}
                            value={line?.qtyBaseUnits ?? 0}
                            onChange={(e) => {
                              const val = Math.min(
                                maxReturnable,
                                Math.max(0, Math.trunc(Number(e.target.value))),
                              );
                              setLines((prev) => ({
                                ...prev,
                                [item.id]: { ...prev[item.id]!, qtyBaseUnits: val },
                              }));
                            }}
                            className="h-8 w-20 rounded-lg border border-slate-300 px-2 text-center text-xs font-medium tabular-nums focus:border-teal-600 focus:outline-none"
                          />
                        </td>
                        <td className="px-3 py-2.5 align-middle text-right">
                          <input
                            type="number"
                            step="0.01"
                            min={0}
                            value={line?.unitPrice ?? 0}
                            onChange={(e) =>
                              setLines((prev) => ({
                                ...prev,
                                [item.id]: {
                                  ...prev[item.id]!,
                                  unitPrice: Math.max(0, Number(e.target.value)),
                                },
                              }))
                            }
                            className="h-8 w-24 rounded-lg border border-slate-300 px-2 text-right text-xs font-medium tabular-nums focus:border-teal-600 focus:outline-none"
                          />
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
                  Return Reason *
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Damaged packing / near-expiry supplier return"
                  className="h-[38px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div className="flex h-[38px] items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5">
                <span className="text-xs font-semibold text-slate-600">
                  Supplier Balance Adjustment
                </span>
                <span className="text-base font-bold tabular-nums text-slate-900">
                  -{formatINR(totalReturnAmount)}
                </span>
              </div>
            </div>

            {mutation.isError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {mutation.error instanceof ApiError
                  ? mutation.error.message
                  : 'Failed to process purchase return'}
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
                {mutation.isPending ? 'Processing...' : 'Save Purchase Return'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
