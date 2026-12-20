import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Info, Plus, Trash2, X } from 'lucide-react';
import { ApiError, apiFetch } from '../../lib/api';
import { formatINR } from '../../lib/format';
import {
  SearchableCombobox,
  type SearchableOption,
} from '../common/SearchableCombobox';
import { MedicineFormModal } from '../medicines/MedicineFormModal';
import type {
  Medicine,
  OpeningStockMedicineOption,
  OpeningStockSaveResponse,
} from '../../types/pharmacy';

const MEDICINE_SEARCH_LIMIT = 15;

interface OpeningStockModalProps {
  onClose: () => void;
  onSaved: (message: string) => void;
}

interface LineDraft {
  medicineId: string;
  batchNumber: string;
  expiryDate: string;
  qty: string;
  isBaseUnit: boolean;
  purchasePrice: string;
  mrp: string;
  sellingPrice: string;
}

function toOpeningStockOption(med: Medicine): OpeningStockMedicineOption {
  return {
    id: med.id,
    code: med.code,
    name: med.name,
    genericSalt: med.genericSalt,
    dosageForm: med.dosageForm,
    baseUnit: med.baseUnit,
    sellingUnit: med.sellingUnit,
    conversionFactor: med.conversionFactor,
    gstRate: Number(med.gstRate),
    mrp: Number(med.mrp),
    defaultPurchasePrice: Number(med.defaultPurchasePrice),
    defaultSellingPrice: Number(med.defaultSellingPrice),
  };
}

function emptyLine(med?: OpeningStockMedicineOption): LineDraft {
  return {
    medicineId: med?.id ?? '',
    batchNumber: '',
    expiryDate: '',
    qty: '1',
    isBaseUnit: false,
    purchasePrice: med ? String(Number(med.defaultPurchasePrice)) : '',
    mrp: med ? String(Number(med.mrp)) : '',
    sellingPrice: med ? String(Number(med.defaultSellingPrice)) : '',
  };
}

export function OpeningStockModal({ onClose, onSaved }: OpeningStockModalProps) {
  const queryClient = useQueryClient();

  const [medSearch, setMedSearch] = useState('');
  const [debouncedMedSearch, setDebouncedMedSearch] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedMedSearch(medSearch.trim());
    }, 200);
    return () => window.clearTimeout(timer);
  }, [medSearch]);

  const { data: medicines = [], isFetching: loadingMedicines } = useQuery({
    queryKey: ['opening-stock-medicines', debouncedMedSearch],
    queryFn: () => {
      const params = new URLSearchParams({
        limit: String(MEDICINE_SEARCH_LIMIT),
      });
      if (debouncedMedSearch) params.set('q', debouncedMedSearch);
      return apiFetch<OpeningStockMedicineOption[]>(
        `/inventory/opening-stock/medicines?${params.toString()}`,
      );
    },
    placeholderData: (prev) => prev,
  });

  const [notes, setNotes] = useState('');
  const [onExistingBatch, setOnExistingBatch] = useState<'ADD' | 'SKIP'>('ADD');
  const [lines, setLines] = useState<LineDraft[]>([emptyLine()]);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [inlineNotice, setInlineNotice] = useState<string | null>(null);
  const [selectedMedicinesById, setSelectedMedicinesById] = useState<
    Record<string, OpeningStockMedicineOption>
  >({});
  const [medicineModalTarget, setMedicineModalTarget] = useState<{
    rowIdx: number | null;
    initialName?: string;
  } | null>(null);

  const allMedicines = useMemo(() => {
    const map = new Map<string, OpeningStockMedicineOption>();
    for (const m of Object.values(selectedMedicinesById)) map.set(m.id, m);
    for (const m of medicines) map.set(m.id, m);
    return Array.from(map.values());
  }, [medicines, selectedMedicinesById]);

  const medicineMap = useMemo(
    () => new Map(allMedicines.map((m) => [m.id, m])),
    [allMedicines],
  );

  const toSearchOption = (m: OpeningStockMedicineOption): SearchableOption => ({
    id: m.id,
    title: m.name,
    code: m.code,
    subtitle: [
      m.genericSalt,
      m.dosageForm,
      `1 ${m.sellingUnit} = ${m.conversionFactor} ${m.baseUnit}s`,
      `MRP ${formatINR(Number(m.mrp))}`,
    ]
      .filter(Boolean)
      .join(' · '),
    badge: `GST ${Number(m.gstRate)}%`,
    badgeTone: 'teal',
  });

  const medicineOptions = useMemo<SearchableOption[]>(
    () => medicines.map(toSearchOption),
    [medicines],
  );

  const summary = useMemo(() => {
    let totalBaseUnits = 0;
    let totalValue = 0;

    for (const line of lines) {
      const med = medicineMap.get(line.medicineId);
      const factor = Math.max(1, med?.conversionFactor ?? 1);
      const rawQty = Math.max(0, Math.trunc(Number(line.qty || 0)));
      const baseUnits = line.isBaseUnit ? rawQty : rawQty * factor;
      const baseCost = Number(line.purchasePrice || 0) / factor;
      totalBaseUnits += baseUnits;
      totalValue += baseUnits * baseCost;
    }

    return { totalBaseUnits, totalValue };
  }, [lines, medicineMap]);

  function updateLine(idx: number, patch: Partial<LineDraft>) {
    setValidationError(null);
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  }

  function handleMedicineSelect(idx: number, medId: string) {
    const med = medicineMap.get(medId);
    if (med) {
      setSelectedMedicinesById((prev) => ({ ...prev, [med.id]: med }));
    }
    updateLine(idx, {
      medicineId: medId,
      purchasePrice: med ? String(Number(med.defaultPurchasePrice)) : '',
      mrp: med ? String(Number(med.mrp)) : '',
      sellingPrice: med ? String(Number(med.defaultSellingPrice)) : '',
    });
  }

  function handleMedicineCreated(msg: string, saved?: Medicine) {
    if (!saved) {
      setInlineNotice(msg);
      return;
    }
    const option = toOpeningStockOption(saved);
    setSelectedMedicinesById((prev) => ({ ...prev, [option.id]: option }));
    void queryClient.invalidateQueries({ queryKey: ['opening-stock-medicines'] });
    const targetRowIdx = medicineModalTarget?.rowIdx ?? null;
    if (targetRowIdx !== null) {
      updateLine(targetRowIdx, {
        medicineId: option.id,
        purchasePrice: String(Number(option.defaultPurchasePrice)),
        mrp: String(Number(option.mrp)),
        sellingPrice: String(Number(option.defaultSellingPrice)),
      });
      setInlineNotice(`${msg} Selected in row #${targetRowIdx + 1}.`);
      return;
    }
    const emptyIdx = lines.findIndex((l) => !l.medicineId);
    if (emptyIdx !== -1) {
      updateLine(emptyIdx, {
        medicineId: option.id,
        purchasePrice: String(Number(option.defaultPurchasePrice)),
        mrp: String(Number(option.mrp)),
        sellingPrice: String(Number(option.defaultSellingPrice)),
      });
      setInlineNotice(`${msg} Selected in row #${emptyIdx + 1}.`);
    } else {
      setLines((prev) => [...prev, emptyLine(option)]);
      setInlineNotice(`${msg} Added as a new row.`);
    }
  }

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch<OpeningStockSaveResponse>('/inventory/opening-stock', {
        method: 'POST',
        body: JSON.stringify({
          notes: notes.trim() || undefined,
          onExistingBatch,
          items: lines.map((l) => ({
            medicineId: l.medicineId,
            batchNumber: l.batchNumber.trim() || undefined,
            expiryDate: l.expiryDate,
            qty: Math.max(1, Math.trunc(Number(l.qty))),
            isBaseUnit: l.isBaseUnit,
            purchasePrice: Number(l.purchasePrice || 0),
            mrp: Number(l.mrp || 0),
            sellingPrice: l.sellingPrice ? Number(l.sellingPrice) : undefined,
          })),
        }),
      }),
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ['inventory-batches'] });
      await queryClient.invalidateQueries({ queryKey: ['inventory-medicines'] });
      await queryClient.invalidateQueries({ queryKey: ['inventory-movements'] });
      await queryClient.invalidateQueries({ queryKey: ['inventory-alerts'] });
      await queryClient.invalidateQueries({ queryKey: ['medicines'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onSaved(
        `Saved opening stock ${res.referenceNo}: ${res.createdBatches} created, ${res.updatedBatches} updated (${res.totalUnitsAdded} base units, ${formatINR(res.totalValueAdded)}).`,
      );
      onClose();
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setValidationError(null);

    const missingMed = lines.findIndex((l) => !l.medicineId);
    if (missingMed !== -1) {
      setValidationError(`Please select a medicine for row #${missingMed + 1}.`);
      return;
    }
    const missingExp = lines.findIndex((l) => !l.expiryDate);
    if (missingExp !== -1) {
      setValidationError(`Please enter an expiry date for row #${missingExp + 1}.`);
      return;
    }
    mutation.mutate();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-slate-900/45 lg:backdrop-blur-[4px] p-0 sm:items-center sm:p-4">
      <div className="flex h-full w-full flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[92dvh] sm:max-w-5xl sm:rounded-2xl sm:border sm:border-slate-200 sm:shadow-xl">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              Add Opening Stock
            </h2>
            <p className="hidden sm:block mt-0.5 text-xs text-slate-500">
              Record existing shelf inventory directly — no supplier invoice or payable is created.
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
            <div className="flex items-start gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2.5 text-xs text-indigo-900">
              <Info className="h-4 w-4 shrink-0 mt-0.5 text-indigo-700" />
              <span>
                Opening stock updates batch inventory, stock movements (<code>OPENING_STOCK</code>), and dashboard stock value <strong>without</strong> creating any purchase bill or supplier payable.
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Reference Notes (Optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Initial shelf count at store onboarding (Rack A–D)"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 px-3 text-xs focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  If Batch Already Exists
                </label>
                <select
                  value={onExistingBatch}
                  onChange={(e) => setOnExistingBatch(e.target.value as 'ADD' | 'SKIP')}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs focus:border-teal-600 focus:outline-none"
                >
                  <option value="ADD">Add qty to existing batch</option>
                  <option value="SKIP">Skip existing batch</option>
                </select>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Opening Stock Items ({lines.length})
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMedicineModalTarget({ rowIdx: null })}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Plus className="h-3.5 w-3.5 text-teal-700" />
                    New Medicine
                  </button>
                  <button
                    type="button"
                    onClick={() => setLines((prev) => [...prev, emptyLine()])}
                    className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Row
                  </button>
                </div>
              </div>

              {inlineNotice && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-800">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    {inlineNotice}
                  </span>
                  <button
                    type="button"
                    onClick={() => setInlineNotice(null)}
                    aria-label="Dismiss notice"
                    className="rounded p-0.5 text-teal-700 hover:bg-teal-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <div className="space-y-3">
                {lines.map((line, idx) => {
                  const med = medicineMap.get(line.medicineId);
                  const factor = Math.max(1, med?.conversionFactor ?? 1);
                  const rawQty = Math.max(0, Math.trunc(Number(line.qty || 0)));
                  const baseUnits = line.isBaseUnit ? rawQty : rawQty * factor;
                  const rowValue = baseUnits * (Number(line.purchasePrice || 0) / factor);

                  return (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3"
                    >
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                        <div className="sm:col-span-4">
                          <label className="block text-[11px] font-semibold text-slate-600">
                            Medicine *
                          </label>
                          <SearchableCombobox
                            options={medicineOptions}
                            selectedOption={med ? toSearchOption(med) : null}
                            value={line.medicineId}
                            onChange={(nextId) => handleMedicineSelect(idx, nextId)}
                            onSearchChange={setMedSearch}
                            isLoading={loadingMedicines}
                            limitHint={
                              medicines.length >= MEDICINE_SEARCH_LIMIT
                                ? `Top ${MEDICINE_SEARCH_LIMIT} · type to narrow`
                                : 'Search by name, salt, code, or barcode'
                            }
                            placeholder="Search & select medicine..."
                            searchPlaceholder="Search by medicine name, salt, code, or barcode..."
                            emptyText="No medicines match your search."
                            minMenuWidth={360}
                            maxVisibleRows={5}
                            size="sm"
                            hasError={Boolean(validationError && !line.medicineId)}
                            createNewLabel="Add new medicine"
                            onCreateNew={(typed) =>
                              setMedicineModalTarget({
                                rowIdx: idx,
                                initialName: typed || undefined,
                              })
                            }
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-600">
                            Batch # (Optional)
                          </label>
                          <input
                            type="text"
                            value={line.batchNumber}
                            onChange={(e) => updateLine(idx, { batchNumber: e.target.value })}
                            placeholder="Auto (OPN-...)"
                            className="mt-1 h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-600">
                            Expiry Date *
                          </label>
                          <input
                            type="date"
                            required
                            value={line.expiryDate}
                            onChange={(e) => updateLine(idx, { expiryDate: e.target.value })}
                            className="mt-1 h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-600">
                            Unit
                          </label>
                          <select
                            value={line.isBaseUnit ? 'base' : 'sell'}
                            onChange={(e) =>
                              updateLine(idx, { isBaseUnit: e.target.value === 'base' })
                            }
                            className="mt-1 h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs"
                          >
                            <option value="sell">{med?.sellingUnit ?? 'Strip'}</option>
                            <option value="base">{med?.baseUnit ?? 'Tablet'}</option>
                          </select>
                        </div>

                        <div className="sm:col-span-2 flex items-end justify-between gap-1.5">
                          <div className="flex-1">
                            <label className="block text-[11px] font-semibold text-slate-600">
                              Qty *
                            </label>
                            <input
                              type="number"
                              min={1}
                              required
                              value={line.qty}
                              onChange={(e) => updateLine(idx, { qty: e.target.value })}
                              className="mt-1 h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs tabular-nums"
                            />
                          </div>
                          {lines.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setLines((prev) => prev.filter((_, i) => i !== idx))
                              }
                              aria-label={`Remove row ${idx + 1}`}
                              className="mb-1 rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 items-end">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600">
                            Cost / {med?.sellingUnit ?? 'Unit'} (₹) *
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min={0}
                            required
                            value={line.purchasePrice}
                            onChange={(e) =>
                              updateLine(idx, { purchasePrice: e.target.value })
                            }
                            className="mt-1 h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs tabular-nums"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600">
                            MRP / {med?.sellingUnit ?? 'Unit'} (₹) *
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min={0}
                            required
                            value={line.mrp}
                            onChange={(e) => updateLine(idx, { mrp: e.target.value })}
                            className="mt-1 h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs tabular-nums"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600">
                            Selling Price (₹)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min={0}
                            value={line.sellingPrice}
                            onChange={(e) =>
                              updateLine(idx, { sellingPrice: e.target.value })
                            }
                            className="mt-1 h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs tabular-nums"
                          />
                        </div>

                        <div className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-right">
                          <div className="text-[10px] font-medium text-slate-500">
                            Row Value ({baseUnits} {med?.baseUnit ?? 'unit'}s)
                          </div>
                          <div className="text-xs font-bold tabular-nums text-slate-900">
                            {formatINR(rowValue)}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {(validationError || mutation.isError) && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {validationError ??
                  (mutation.error instanceof ApiError
                    ? mutation.error.message
                    : 'Failed to save opening stock')}
              </div>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgba(15,23,42,0.04)] sm:px-6 sm:py-4 sm:shadow-none">
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500 tabular-nums">
                {lines.length} {lines.length === 1 ? 'row' : 'rows'} · {summary.totalBaseUnits} base units
              </div>
              <div className="text-base font-bold tabular-nums text-slate-900">
                {formatINR(summary.totalValue)}
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl sm:rounded-lg border border-slate-300 bg-white px-4 py-2.5 sm:py-2 text-sm font-semibold sm:font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={mutation.isPending}
                className="rounded-xl sm:rounded-lg bg-teal-700 px-5 py-2.5 sm:py-2 text-sm font-semibold text-white shadow-xs hover:bg-teal-800 disabled:opacity-50"
              >
                {mutation.isPending ? 'Saving...' : 'Save Opening Stock'}
              </button>
            </div>
          </div>
        </form>
      </div>

      {medicineModalTarget && (
        <MedicineFormModal
          initialName={medicineModalTarget.initialName}
          zIndexClassName="z-[70]"
          onClose={() => setMedicineModalTarget(null)}
          onSaved={handleMedicineCreated}
        />
      )}
    </div>
  );
}
