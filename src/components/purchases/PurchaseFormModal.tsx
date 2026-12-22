import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Plus, Trash2, X } from 'lucide-react';
import { ApiError, apiFetch } from '../../lib/api';
import { formatINR } from '../../lib/format';
import {
  SearchableCombobox,
  type SearchableOption,
} from '../common/SearchableCombobox';
import { MedicineFormModal } from '../medicines/MedicineFormModal';
import type {
  Medicine,
  PurchaseFormInitialDraft,
  PurchaseInvoice,
  SupplierOption,
} from '../../types/pharmacy';

interface PurchaseFormModalProps {
  purchase?: PurchaseInvoice | null;
  initialDraft?: PurchaseFormInitialDraft | null;
  zIndexClassName?: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}

interface LineDraft {
  medicineId: string;
  batchNumber: string;
  expiryDate: string;
  qty: string;
  freeQty: string;
  isBaseUnit: boolean;
  purchasePrice: string;
  mrp: string;
  sellingPrice: string;
  discountPct: string;
  gstRate: string;
}

function emptyLine(defaultMed?: Medicine): LineDraft {
  return {
    medicineId: defaultMed?.id ?? '',
    batchNumber: '',
    expiryDate: '',
    qty: '1',
    freeQty: '0',
    isBaseUnit: false,
    purchasePrice: defaultMed ? String(Number(defaultMed.defaultPurchasePrice)) : '',
    mrp: defaultMed ? String(Number(defaultMed.mrp)) : '',
    sellingPrice: defaultMed ? String(Number(defaultMed.defaultSellingPrice)) : '',
    discountPct: '0',
    gstRate: defaultMed ? String(Number(defaultMed.gstRate)) : '12',
  };
}

function toDateInput(iso?: string): string {
  if (!iso) return new Date().toISOString().slice(0, 10);
  return new Date(iso).toISOString().slice(0, 10);
}

export function PurchaseFormModal({
  purchase,
  initialDraft,
  zIndexClassName = 'z-50',
  onClose,
  onSaved,
}: PurchaseFormModalProps) {
  const isEdit = Boolean(purchase);
  const queryClient = useQueryClient();

  const { data: suppliers = [] } = useQuery({
    queryKey: ['supplier-options', 'full'],
    queryFn: () => apiFetch<SupplierOption[]>('/suppliers/options'),
  });

  const { data: medicines = [] } = useQuery({
    queryKey: ['medicines', '', false],
    queryFn: () => apiFetch<Medicine[]>('/medicines'),
  });

  const [supplierId, setSupplierId] = useState(
    purchase?.supplierId ?? initialDraft?.supplierId ?? '',
  );
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState(
    purchase?.supplierInvoiceNumber ?? initialDraft?.supplierInvoiceNumber ?? '',
  );
  const [invoiceDate, setInvoiceDate] = useState(
    toDateInput(purchase?.invoiceDate ?? initialDraft?.invoiceDate),
  );
  const [notes, setNotes] = useState(purchase?.notes ?? initialDraft?.notes ?? '');
  const [reason, setReason] = useState('');
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [inlineNotice, setInlineNotice] = useState<string | null>(null);
  const [createdMedicines, setCreatedMedicines] = useState<Medicine[]>([]);
  const [medicineModalTarget, setMedicineModalTarget] = useState<{
    rowIdx: number | null;
    initialName?: string;
  } | null>(null);

  const [lines, setLines] = useState<LineDraft[]>(() => {
    if (purchase) {
      return purchase.items.map((item) => ({
        medicineId: item.medicineId,
        batchNumber: item.batch.batchNumber,
        expiryDate: toDateInput(item.batch.expiryDate),
        qty: String(item.qtyBaseUnits),
        freeQty: String(item.freeQtyBaseUnits),
        isBaseUnit: true,
        purchasePrice: String(Number(item.purchasePrice)),
        mrp: String(Number(item.mrp)),
        sellingPrice: String(Number(item.batch.sellingPrice)),
        discountPct: String(Number(item.discountPct)),
        gstRate: String(Number(item.gstRate)),
      }));
    }
    if (initialDraft && initialDraft.items.length > 0) {
      return initialDraft.items;
    }
    return [emptyLine()];
  });

  const allMedicines = useMemo(() => {
    const map = new Map<string, Medicine>();
    for (const m of medicines) map.set(m.id, m);
    for (const m of createdMedicines) map.set(m.id, m);
    return Array.from(map.values());
  }, [medicines, createdMedicines]);

  const medicineMap = useMemo(
    () => new Map(allMedicines.map((m) => [m.id, m])),
    [allMedicines],
  );

  const supplierOptions = useMemo<SearchableOption[]>(
    () =>
      suppliers.map((s) => ({
        id: s.id,
        title: s.name,
        subtitle: [s.contactPerson, s.phone, s.gstin].filter(Boolean).join(' · '),
        badge:
          Number(s.currentBalance) > 0
            ? `Due ${formatINR(Number(s.currentBalance))}`
            : undefined,
        badgeTone: 'amber',
      })),
    [suppliers],
  );

  const medicineOptions = useMemo<SearchableOption[]>(
    () =>
      allMedicines.map((m) => ({
        id: m.id,
        title: m.name,
        code: m.code,
        subtitle: [
          m.genericSalt,
          m.dosageForm,
          `1 ${m.sellingUnit} = ${m.conversionFactor} ${m.baseUnit}s`,
          `Buy ${formatINR(Number(m.defaultPurchasePrice))}`,
        ]
          .filter(Boolean)
          .join(' · '),
        badge: `GST ${Number(m.gstRate)}%`,
        badgeTone: 'teal',
        keywords: `${m.brandName ?? ''} ${m.manufacturer ?? ''} ${m.barcode ?? ''} ${m.category ?? ''}`,
      })),
    [allMedicines],
  );

  const summary = useMemo(() => {
    let subtotal = 0;
    let discountAmount = 0;
    let gstAmount = 0;

    for (const line of lines) {
      const med = medicineMap.get(line.medicineId);
      const factor = Math.max(1, med?.conversionFactor ?? 1);
      const rawQty = Math.max(0, Number(line.qty || 0));
      const baseUnits = line.isBaseUnit ? rawQty : rawQty * factor;
      const baseBuyPrice = Number(line.purchasePrice || 0) / factor;
      const gross = baseUnits * baseBuyPrice;
      const disc = (gross * Number(line.discountPct || 0)) / 100;
      const taxable = gross - disc;
      const gst = (taxable * Number(line.gstRate || 0)) / 100;

      subtotal += gross;
      discountAmount += disc;
      gstAmount += gst;
    }

    return {
      subtotal,
      discountAmount,
      gstAmount,
      totalAmount: subtotal - discountAmount + gstAmount,
    };
  }, [lines, medicineMap]);

  const mutation = useMutation({
    mutationFn: (allowDuplicateInvoice: boolean) => {
      const payloadItems = lines.map((line) => ({
        medicineId: line.medicineId,
        batchNumber: line.batchNumber.trim(),
        expiryDate: new Date(`${line.expiryDate}T00:00:00.000Z`).toISOString(),
        qty: Math.max(1, Math.trunc(Number(line.qty))),
        freeQty: Math.max(0, Math.trunc(Number(line.freeQty || 0))),
        isBaseUnit: line.isBaseUnit,
        purchasePrice: Number(line.purchasePrice),
        mrp: Number(line.mrp),
        sellingPrice: line.sellingPrice ? Number(line.sellingPrice) : undefined,
        discountPct: Number(line.discountPct || 0),
        gstRate: Number(line.gstRate || 0),
      }));

      if (isEdit && purchase) {
        return apiFetch<PurchaseInvoice>(`/purchases/${purchase.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            supplierId,
            supplierInvoiceNumber: supplierInvoiceNumber.trim(),
            invoiceDate: new Date(`${invoiceDate}T00:00:00.000Z`).toISOString(),
            notes: notes.trim() || undefined,
            reason: reason.trim(),
            items: payloadItems,
          }),
        });
      }

      return apiFetch<PurchaseInvoice>('/purchases', {
        method: 'POST',
        body: JSON.stringify({
          supplierId,
          supplierInvoiceNumber: supplierInvoiceNumber.trim(),
          invoiceDate: new Date(`${invoiceDate}T00:00:00.000Z`).toISOString(),
          notes: notes.trim() || undefined,
          allowDuplicateInvoice,
          items: payloadItems,
        }),
      });
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: ['purchases'] });
      await queryClient.invalidateQueries({ queryKey: ['purchase-detail', saved.id] });
      await queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      await queryClient.invalidateQueries({ queryKey: ['supplier-options'] });
      await queryClient.invalidateQueries({ queryKey: ['inventory-batches'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onSaved(
        isEdit
          ? `Modified purchase invoice ${saved.supplierInvoiceNumber}.`
          : `Saved purchase invoice ${saved.supplierInvoiceNumber}.`,
      );
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === 'DUPLICATE_SUPPLIER_INVOICE') {
        setDuplicateWarning(err.message);
      }
    },
  });

  function updateLine(idx: number, patch: Partial<LineDraft>) {
    setDuplicateWarning(null);
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  }

  function handleMedicineSelect(idx: number, medId: string) {
    const med = medicineMap.get(medId);
    updateLine(idx, {
      medicineId: medId,
      purchasePrice: med ? String(Number(med.defaultPurchasePrice)) : '',
      mrp: med ? String(Number(med.mrp)) : '',
      sellingPrice: med ? String(Number(med.defaultSellingPrice)) : '',
      gstRate: med ? String(Number(med.gstRate)) : '12',
    });
  }

  function handleMedicineCreated(msg: string, saved?: Medicine) {
    if (!saved) {
      setInlineNotice(msg);
      return;
    }

    setCreatedMedicines((prev) =>
      prev.some((m) => m.id === saved.id) ? prev : [...prev, saved],
    );
    setValidationError(null);
    setDuplicateWarning(null);

    const targetRowIdx = medicineModalTarget?.rowIdx ?? null;
    if (targetRowIdx !== null) {
      updateLine(targetRowIdx, {
        medicineId: saved.id,
        purchasePrice: String(Number(saved.defaultPurchasePrice)),
        mrp: String(Number(saved.mrp)),
        sellingPrice: String(Number(saved.defaultSellingPrice)),
        gstRate: String(Number(saved.gstRate)),
      });
      setInlineNotice(`${msg} Selected in item row #${targetRowIdx + 1}.`);
      return;
    }

    // Launched from "+ New Medicine" header button: fill first empty row or append a new row
    const emptyIdx = lines.findIndex((l) => !l.medicineId);
    if (emptyIdx !== -1) {
      updateLine(emptyIdx, {
        medicineId: saved.id,
        purchasePrice: String(Number(saved.defaultPurchasePrice)),
        mrp: String(Number(saved.mrp)),
        sellingPrice: String(Number(saved.defaultSellingPrice)),
        gstRate: String(Number(saved.gstRate)),
      });
      setInlineNotice(`${msg} Selected in item row #${emptyIdx + 1}.`);
    } else {
      setLines((prev) => [...prev, emptyLine(saved)]);
      setInlineNotice(`${msg} Added as a new item row.`);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setDuplicateWarning(null);
    setValidationError(null);

    if (!supplierId) {
      setValidationError('Please select a supplier before saving.');
      return;
    }
    const missingMedIdx = lines.findIndex((l) => !l.medicineId);
    if (missingMedIdx !== -1) {
      setValidationError(
        `Please select a medicine for item row #${missingMedIdx + 1}.`,
      );
      return;
    }

    mutation.mutate(false);
  }

  return (
    <div className={`fixed inset-0 ${zIndexClassName} flex items-stretch justify-center bg-slate-900/45 lg:backdrop-blur-[4px] p-0 sm:items-center sm:p-4`}>
      <div className="flex h-full w-full flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[92dvh] sm:max-w-5xl sm:rounded-2xl sm:border sm:border-slate-200 sm:shadow-xl">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              {isEdit
                ? `Edit Purchase Invoice — ${purchase?.supplierInvoiceNumber}`
                : initialDraft?.sourceLabel
                  ? `Review Scanned Bill — ${initialDraft.sourceLabel}`
                  : 'New Purchase Invoice'}
            </h2>
            <p className="hidden sm:block mt-0.5 text-xs text-slate-500">
              Select supplier, enter invoice details, add medicine batches, review totals, and update stock &amp; payable.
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
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-white px-4 py-4 sm:px-6 sm:py-5 space-y-6">
          {initialDraft?.scanHints && initialDraft.scanHints.length > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2.5 text-xs text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
              <div className="space-y-0.5 min-w-0">
                <div className="font-semibold">Pre-filled from OCR scan — please verify before saving</div>
                <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-amber-800">
                  {initialDraft.scanHints.map((hint, idx) => (
                    <li key={idx}>{hint}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Supplier *</label>
              <SearchableCombobox
                options={supplierOptions}
                value={supplierId}
                onChange={(nextSupplierId) => {
                  setDuplicateWarning(null);
                  setValidationError(null);
                  setSupplierId(nextSupplierId);
                }}
                placeholder="Select supplier..."
                searchPlaceholder="Search supplier by name, phone, contact, or GSTIN..."
                emptyText="No suppliers match your search."
                minMenuWidth={340}
                maxVisibleRows={4}
                size="md"
                hasError={Boolean(validationError && !supplierId)}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Supplier Invoice # *
              </label>
              <input
                type="text"
                required
                value={supplierInvoiceNumber}
                onChange={(e) => {
                  setDuplicateWarning(null);
                  setSupplierInvoiceNumber(e.target.value);
                }}
                placeholder="APD-2026-1005"
                className="mt-1 h-[38px] w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Invoice Date *</label>
              <input
                type="date"
                required
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="mt-1 h-[38px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Purchase Items ({lines.length})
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
                  Add Medicine Row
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
                          value={line.medicineId}
                          onChange={(nextMedId) => {
                            setValidationError(null);
                            handleMedicineSelect(idx, nextMedId);
                          }}
                          placeholder="Search & select medicine..."
                          searchPlaceholder="Search by medicine name, salt, brand, code, or barcode..."
                          emptyText="No medicines match your search."
                          minMenuWidth={360}
                          maxVisibleRows={5}
                          size="sm"
                          hasError={Boolean(validationError && !line.medicineId)}
                          createNewLabel="Add new medicine"
                          onCreateNew={(typedQuery) =>
                            setMedicineModalTarget({
                              rowIdx: idx,
                              initialName: typedQuery || undefined,
                            })
                          }
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-600">
                          Batch # *
                        </label>
                        <input
                          type="text"
                          required
                          value={line.batchNumber}
                          onChange={(e) => updateLine(idx, { batchNumber: e.target.value })}
                          placeholder="DL2601A"
                          className="mt-1 h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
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
                          className="mt-1 h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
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
                          className="mt-1 h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="sell">{med?.sellingUnit ?? 'Strip'}</option>
                          <option value="base">{med?.baseUnit ?? 'Tablet'}</option>
                        </select>
                      </div>

                      <div className="sm:col-span-1">
                        <label className="block text-[11px] font-semibold text-slate-600">
                          Qty *
                        </label>
                        <input
                          type="number"
                          min={1}
                          required
                          value={line.qty}
                          onChange={(e) => updateLine(idx, { qty: e.target.value })}
                          className="mt-1 h-8 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                        />
                      </div>

                      <div className="sm:col-span-1 flex items-end justify-between gap-1">
                        <div className="flex-1">
                          <label className="block text-[11px] font-semibold text-slate-600">
                            Free
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={line.freeQty}
                            onChange={(e) => updateLine(idx, { freeQty: e.target.value })}
                            className="mt-1 h-8 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                          />
                        </div>
                        {lines.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setLines((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="mb-1 rounded p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600">
                          Buy Price / {med?.sellingUnit ?? 'Unit'} (₹) *
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          required
                          value={line.purchasePrice}
                          onChange={(e) => updateLine(idx, { purchasePrice: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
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
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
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
                          onChange={(e) => updateLine(idx, { sellingPrice: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600">
                          Discount %
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          min={0}
                          max={100}
                          value={line.discountPct}
                          onChange={(e) => updateLine(idx, { discountPct: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600">
                          GST %
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={28}
                          required
                          value={line.gstRate}
                          onChange={(e) => updateLine(idx, { gstRate: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-slate-200 pt-4">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional delivery / challan reference"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {isEdit && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Modification Reason *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Reason for adjusting finalized purchase invoice"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{formatINR(summary.subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Discount</span>
                <span>-{formatINR(summary.discountAmount)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Total GST</span>
                <span>{formatINR(summary.gstAmount)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                <span>Invoice Total</span>
                <span>{formatINR(summary.totalAmount)}</span>
              </div>
            </div>
          </div>

          {duplicateWarning && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                <span>{duplicateWarning}</span>
              </div>
              <button
                type="button"
                disabled={mutation.isPending}
                onClick={() => mutation.mutate(true)}
                className="rounded-lg bg-amber-700 px-3 py-1.5 font-semibold text-white hover:bg-amber-800"
              >
                Save Anyway (Allow Duplicate)
              </button>
            </div>
          )}

          {validationError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {validationError}
            </div>
          )}

          {mutation.isError && !duplicateWarning && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {mutation.error instanceof ApiError
                ? mutation.error.message
                : 'Failed to save purchase invoice'}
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
              disabled={mutation.isPending}
              className="flex-[2] sm:flex-none rounded-xl sm:rounded-lg bg-teal-700 px-5 py-2.5 sm:py-2 text-sm font-semibold text-white shadow-xs hover:bg-teal-800 disabled:opacity-50"
            >
              {mutation.isPending
                ? 'Saving...'
                : isEdit
                  ? 'Save Purchase Changes'
                  : 'Save Purchase Invoice'}
            </button>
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
