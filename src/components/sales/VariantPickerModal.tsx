import { useEffect, useMemo, useState } from 'react';
import { Layers, Minus, Package, Pill, Plus, X } from 'lucide-react';
import { formatINR, formatShortDate } from '../../lib/format';
import type { Medicine, MedicineBatch } from '../../types/pharmacy';

export interface BatchUnitQuantities {
  batchId: string;
  packQty: number;
  looseQty: number;
}

interface VariantPickerModalProps {
  medicine: Medicine;
  eligibleBatches: MedicineBatch[];
  /** Existing quantities in cart keyed by batchId so the user can see & adjust both units together */
  initialByBatch?: Record<string, { packQty: number; looseQty: number }>;
  onClose: () => void;
  onSave: (payload: BatchUnitQuantities) => void;
}

const NEAR_EXPIRY_MS = 90 * 24 * 60 * 60 * 1000;

function UnitQtyControl({
  value,
  max,
  label,
  onChange,
}: {
  value: number;
  max: number;
  label: string;
  onChange: (next: number) => void;
}) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(String(value));

  function commit() {
    setFocused(false);
    const trimmed = draft.trim();
    if (trimmed === '') {
      setDraft(String(value));
      return;
    }
    const parsed = Math.trunc(Number(trimmed));
    if (!Number.isFinite(parsed) || parsed < 0) {
      setDraft(String(value));
      return;
    }
    onChange(parsed);
  }

  return (
    <div className="inline-flex shrink-0 items-center rounded-xl border border-slate-300 bg-white overflow-hidden">
      <button
        type="button"
        disabled={value <= 0}
        onClick={() => onChange(Math.max(0, value - 1))}
        aria-label={`Decrease ${label} quantity`}
        className="flex h-9 w-9 items-center justify-center text-slate-700 hover:bg-slate-100 active:bg-slate-200 disabled:opacity-35"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        aria-label={`${label} quantity`}
        value={focused ? draft : String(value)}
        onFocus={(e) => {
          setFocused(true);
          setDraft(String(value));
          e.currentTarget.select();
        }}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft(raw);
          if (raw.trim() === '') return;
          const parsed = Math.trunc(Number(raw));
          if (Number.isFinite(parsed) && parsed >= 0) {
            onChange(parsed);
          }
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.currentTarget.blur();
          } else if (e.key === 'Escape') {
            setDraft(String(value));
            setFocused(false);
            e.currentTarget.blur();
          }
        }}
        className="h-9 w-12 border-x border-slate-200 text-center text-sm font-bold tabular-nums text-slate-900 focus:bg-teal-50/40 focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <button
        type="button"
        disabled={max <= 0 || value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
        aria-label={`Increase ${label} quantity`}
        className="flex h-9 w-9 items-center justify-center text-slate-700 hover:bg-slate-100 active:bg-slate-200 disabled:opacity-35"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function VariantPickerModal({
  medicine,
  eligibleBatches,
  initialByBatch = {},
  onClose,
  onSave,
}: VariantPickerModalProps) {
  const hasMultipleUnits = medicine.conversionFactor > 1;
  const convFactor = Math.max(1, medicine.conversionFactor);
  const firstBatch = eligibleBatches[0]!;

  // Prefer the first batch that already has items in cart, otherwise FEFO first batch
  const defaultBatchId = useMemo(() => {
    const withItems = eligibleBatches.find((b) => {
      const existing = initialByBatch[b.id];
      return existing && (existing.packQty > 0 || existing.looseQty > 0);
    });
    return (withItems ?? firstBatch).id;
  }, [eligibleBatches, initialByBatch, firstBatch]);

  const [selectedBatchId, setSelectedBatchId] = useState(defaultBatchId);
  const selectedBatch = useMemo(
    () => eligibleBatches.find((b) => b.id === selectedBatchId) ?? firstBatch,
    [eligibleBatches, selectedBatchId, firstBatch],
  );

  const hasExistingInBatch = (batchId: string) => {
    const entry = initialByBatch[batchId];
    return Boolean(entry && (entry.packQty > 0 || entry.looseQty > 0));
  };

  function getInitialQuantities(batch: MedicineBatch) {
    const existing = initialByBatch[batch.id];
    if (existing && (existing.packQty > 0 || existing.looseQty > 0)) {
      return { packQty: existing.packQty, looseQty: existing.looseQty };
    }
    const canPack = batch.availableQtyBaseUnits >= convFactor;
    return {
      packQty: canPack ? 1 : 0,
      looseQty: canPack ? 0 : hasMultipleUnits && batch.availableQtyBaseUnits >= 1 ? 1 : 0,
    };
  }

  const [packQty, setPackQty] = useState<number>(
    () => getInitialQuantities(selectedBatch).packQty,
  );
  const [looseQty, setLooseQty] = useState<number>(
    () => getInitialQuantities(selectedBatch).looseQty,
  );

  const isEditingExistingBatch = hasExistingInBatch(selectedBatch.id);

  function handleSelectBatch(nextBatch: MedicineBatch) {
    setSelectedBatchId(nextBatch.id);
    const next = getInitialQuantities(nextBatch);
    setPackQty(next.packQty);
    setLooseQty(next.looseQty);
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const packRate = Number(selectedBatch.sellingPrice);
  const looseRate = packRate / convFactor;
  const availableBase = selectedBatch.availableQtyBaseUnits;

  const packBaseUnits = packQty * convFactor;
  const looseBaseUnits = hasMultipleUnits ? looseQty : 0;
  const totalBaseUnits = packBaseUnits + looseBaseUnits;
  const exceedsStock = totalBaseUnits > availableBase;

  // Individual maxes accounting for what the *other* unit row is using
  const maxPackRemaining = Math.floor(Math.max(0, availableBase - looseBaseUnits) / convFactor);
  const maxLooseRemaining = Math.max(0, availableBase - packBaseUnits);
  const maxPackHard = Math.floor(availableBase / convFactor);

  const totalBeforeGst = totalBaseUnits * looseRate;
  const totalWithGst = totalBeforeGst * (1 + Number(medicine.gstRate) / 100);

  const selectionSummaryParts: string[] = [];
  if (packQty > 0) {
    selectionSummaryParts.push(
      `${packQty} ${medicine.sellingUnit}${packQty === 1 ? '' : 's'}`,
    );
  }
  if (hasMultipleUnits && looseQty > 0) {
    selectionSummaryParts.push(
      `${looseQty} ${medicine.baseUnit}${looseQty === 1 ? '' : 's'}`,
    );
  }
  const selectionSummary = selectionSummaryParts.join(' + ');

  const canSubmit = !exceedsStock && (isEditingExistingBatch || totalBaseUnits > 0);

  function handleConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    onSave({
      batchId: selectedBatch.id,
      packQty,
      looseQty: hasMultipleUnits ? looseQty : 0,
    });
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 lg:backdrop-blur-[4px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleConfirm}
        className="flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-w-md sm:rounded-2xl sm:border sm:border-slate-200"
      >
        {/* Mobile drag handle */}
        <div className="flex justify-center pt-2 pb-1 sm:hidden">
          <span className="h-1 w-10 rounded-full bg-slate-300" />
        </div>

        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-4">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 truncate">{medicine.name}</h2>
            <p className="mt-0.5 text-[11px] text-slate-500 truncate">
              {medicine.genericSalt ? `${medicine.genericSalt} · ` : ''}
              {medicine.code} · GST {Number(medicine.gstRate)}%
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close variant selector"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition-colors hover:bg-slate-200 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 space-y-4 sm:px-5">
          {/* Batch Selection */}
          {eligibleBatches.length > 1 ? (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                <Layers className="h-3.5 w-3.5 text-teal-700" />
                <span>Select Batch ({eligibleBatches.length} available)</span>
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1.5 pr-0.5">
                {eligibleBatches.map((b, idx) => {
                  const selected = b.id === selectedBatch.id;
                  const isNearExpiry =
                    new Date(b.expiryDate).getTime() - Date.now() <= NEAR_EXPIRY_MS;
                  const existing = initialByBatch[b.id];
                  const hasInCart = existing && (existing.packQty > 0 || existing.looseQty > 0);

                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => handleSelectBatch(b)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition ${
                        selected
                          ? 'border-teal-700 bg-teal-50/70 ring-1 ring-teal-700'
                          : 'border-slate-200 bg-white hover:border-teal-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-bold text-slate-900">
                            {b.batchNumber}
                          </span>
                          {idx === 0 && (
                            <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[9px] font-bold text-teal-800">
                              FEFO
                            </span>
                          )}
                          {isNearExpiry && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-900">
                              Near Exp
                            </span>
                          )}
                          {hasInCart && (
                            <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                              In cart
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          Exp {formatShortDate(b.expiryDate)} · Stock:{' '}
                          <strong className="text-slate-700">
                            {b.availableQtyBaseUnits} {medicine.baseUnit}s
                          </strong>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-bold tabular-nums text-slate-900">
                          {formatINR(Number(b.sellingPrice))}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          /{medicine.sellingUnit}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs">
              <div className="min-w-0">
                <div className="font-mono font-semibold text-slate-800 truncate">
                  Batch: {selectedBatch.batchNumber}
                </div>
                <div className="text-[11px] text-slate-500">
                  Exp {formatShortDate(selectedBatch.expiryDate)} · {availableBase}{' '}
                  {medicine.baseUnit}s available
                </div>
              </div>
              <span className="shrink-0 rounded bg-teal-100 px-1.5 py-0.5 text-[9px] font-bold text-teal-800">
                FEFO
              </span>
            </div>
          )}

          {/* Individual Variant Quantity Rows */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                {hasMultipleUnits ? 'Select Quantities (Mix Allowed)' : 'Select Quantity'}
              </span>
              <span className="text-[11px] font-medium tabular-nums text-slate-500">
                {availableBase} {medicine.baseUnit}
                {availableBase === 1 ? '' : 's'} total
              </span>
            </div>

            {/* Full Pack Row */}
            <div
              className={`rounded-xl border p-3 transition ${
                packQty > 0
                  ? 'border-teal-700 bg-teal-50/50'
                  : maxPackHard < 1
                    ? 'border-slate-200 bg-slate-50 opacity-60'
                    : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-white text-teal-700 shadow-2xs">
                    <Package className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900">
                      {medicine.sellingUnit}
                      {hasMultipleUnits && (
                        <span className="ml-1.5 text-[11px] font-normal text-slate-500">
                          (= {convFactor} {medicine.baseUnit}s)
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-semibold tabular-nums text-teal-800">
                      {formatINR(packRate)}
                      <span className="text-[10px] font-normal text-slate-500">
                        {' '}
                        / {medicine.sellingUnit}
                      </span>
                    </div>
                  </div>
                </div>

                <UnitQtyControl
                  value={packQty}
                  max={Math.max(packQty, maxPackRemaining)}
                  label={medicine.sellingUnit}
                  onChange={setPackQty}
                />
              </div>

              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  {maxPackHard < 1
                    ? `Less than 1 ${medicine.sellingUnit} left in batch`
                    : `Max ${maxPackRemaining} ${medicine.sellingUnit}${maxPackRemaining === 1 ? '' : 's'} available`}
                </span>
                {packQty > 0 && (
                  <span className="font-semibold tabular-nums text-slate-800">
                    {formatINR(packQty * packRate)}
                    {hasMultipleUnits ? ` (${packBaseUnits} ${medicine.baseUnit}s)` : ''}
                  </span>
                )}
              </div>
            </div>

            {/* Loose Base Unit Row */}
            {hasMultipleUnits && (
              <div
                className={`rounded-xl border p-3 transition ${
                  looseQty > 0
                    ? 'border-teal-700 bg-teal-50/50'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-white text-teal-700 shadow-2xs">
                      <Pill className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900">
                        {medicine.baseUnit}
                        <span className="ml-1.5 text-[11px] font-normal text-slate-500">
                          (Loose)
                        </span>
                      </div>
                      <div className="text-xs font-semibold tabular-nums text-teal-800">
                        {formatINR(looseRate)}
                        <span className="text-[10px] font-normal text-slate-500">
                          {' '}
                          / {medicine.baseUnit}
                        </span>
                      </div>
                    </div>
                  </div>

                  <UnitQtyControl
                    value={looseQty}
                    max={Math.max(looseQty, maxLooseRemaining)}
                    label={medicine.baseUnit}
                    onChange={setLooseQty}
                  />
                </div>

                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                  <span>
                    Max {maxLooseRemaining} {medicine.baseUnit}
                    {maxLooseRemaining === 1 ? '' : 's'} available
                  </span>
                  {looseQty > 0 && (
                    <span className="font-semibold tabular-nums text-slate-800">
                      {formatINR(looseQty * looseRate)}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Combined Stock Usage Indicator */}
            <div
              className={`rounded-lg border px-3 py-2 text-[11px] flex items-center justify-between gap-2 ${
                exceedsStock
                  ? 'border-rose-200 bg-rose-50 text-rose-700 font-semibold'
                  : 'border-slate-200 bg-slate-50/80 text-slate-600'
              }`}
            >
              <span>
                {exceedsStock
                  ? `Exceeds batch stock by ${totalBaseUnits - availableBase} ${medicine.baseUnit}s`
                  : `Deducts ${totalBaseUnits} of ${availableBase} ${medicine.baseUnit}s`}
              </span>
              {!exceedsStock && (
                <span className="tabular-nums text-slate-500">
                  {availableBase - totalBaseUnits} left
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgba(15,23,42,0.04)] sm:px-5 sm:py-3.5 sm:shadow-none">
          <div className="min-w-0">
            <div className="text-[11px] text-slate-500 truncate">
              {selectionSummary || 'No quantity selected'} · Incl. {Number(medicine.gstRate)}% GST
            </div>
            <div className="text-base font-bold tabular-nums text-slate-900">
              {formatINR(totalWithGst)}
            </div>
          </div>
          <button
            type="submit"
            disabled={!canSubmit}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-800 disabled:opacity-40"
          >
            {isEditingExistingBatch && totalBaseUnits === 0
              ? 'Remove from Cart'
              : isEditingExistingBatch
                ? 'Update Cart'
                : 'Add to Cart'}
          </button>
        </div>
      </form>
    </div>
  );
}
