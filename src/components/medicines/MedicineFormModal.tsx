import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { ApiError, apiFetch } from '../../lib/api';
import type { Medicine } from '../../types/pharmacy';

interface MedicineFormModalProps {
  medicine?: Medicine | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

const DOSAGE_FORMS = [
  'Tablet',
  'Capsule',
  'Syrup',
  'Suspension',
  'Injection',
  'Drops',
  'Cream / Ointment',
  'Gel',
  'Inhaler',
  'Powder',
  'Other',
];

const CATEGORIES = [
  'Analgesic / Antipyretic',
  'Antibiotic',
  'Antacid / Gastro',
  'Antidiabetic',
  'Cardiac',
  'Respiratory',
  'Vitamin / Supplement',
  'Dermatology',
  'Pediatric',
  'OTC / General',
];

const SCHEDULE_CLASSES = ['OTC', 'Schedule H', 'Schedule H1', 'Schedule X', 'Schedule G'];
const GST_RATES = [0, 5, 12, 18, 28];

interface FormState {
  code: string;
  name: string;
  brandName: string;
  genericSalt: string;
  strength: string;
  manufacturer: string;
  category: string;
  dosageForm: string;
  packing: string;
  baseUnit: string;
  sellingUnit: string;
  conversionFactor: number;
  hsn: string;
  gstRate: number;
  mrp: string;
  defaultPurchasePrice: string;
  defaultSellingPrice: string;
  barcode: string;
  scheduleClass: string;
  minStockLevel: number;
}

function toInitialState(m?: Medicine | null): FormState {
  if (!m) {
    return {
      code: '',
      name: '',
      brandName: '',
      genericSalt: '',
      strength: '',
      manufacturer: '',
      category: '',
      dosageForm: 'Tablet',
      packing: '',
      baseUnit: 'Tablet',
      sellingUnit: 'Strip',
      conversionFactor: 10,
      hsn: '3004',
      gstRate: 12,
      mrp: '',
      defaultPurchasePrice: '',
      defaultSellingPrice: '',
      barcode: '',
      scheduleClass: 'Schedule H',
      minStockLevel: 20,
    };
  }
  return {
    code: m.code,
    name: m.name,
    brandName: m.brandName ?? '',
    genericSalt: m.genericSalt ?? '',
    strength: m.strength ?? '',
    manufacturer: m.manufacturer ?? '',
    category: m.category ?? '',
    dosageForm: m.dosageForm ?? 'Tablet',
    packing: m.packing ?? '',
    baseUnit: m.baseUnit,
    sellingUnit: m.sellingUnit,
    conversionFactor: m.conversionFactor,
    hsn: m.hsn ?? '',
    gstRate: Number(m.gstRate),
    mrp: String(m.mrp),
    defaultPurchasePrice: String(m.defaultPurchasePrice),
    defaultSellingPrice: String(m.defaultSellingPrice),
    barcode: m.barcode ?? '',
    scheduleClass: m.scheduleClass ?? '',
    minStockLevel: m.minStockLevel,
  };
}

export function MedicineFormModal({ medicine, onClose, onSaved }: MedicineFormModalProps) {
  const isEdit = Boolean(medicine);
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(() => toInitialState(medicine));

  const mutation = useMutation({
    mutationFn: () => {
      const payload = {
        code: form.code.trim(),
        name: form.name.trim(),
        brandName: form.brandName,
        genericSalt: form.genericSalt,
        strength: form.strength,
        manufacturer: form.manufacturer,
        category: form.category,
        dosageForm: form.dosageForm,
        packing: form.packing,
        baseUnit: form.baseUnit.trim(),
        sellingUnit: form.sellingUnit.trim(),
        conversionFactor: Number(form.conversionFactor),
        hsn: form.hsn,
        gstRate: Number(form.gstRate),
        mrp: Number(form.mrp),
        defaultPurchasePrice: Number(form.defaultPurchasePrice),
        defaultSellingPrice: Number(form.defaultSellingPrice),
        barcode: form.barcode,
        scheduleClass: form.scheduleClass,
        minStockLevel: Number(form.minStockLevel),
      };

      if (isEdit && medicine) {
        return apiFetch<Medicine>(`/medicines/${medicine.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return apiFetch<Medicine>('/medicines', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: ['medicines'] });
      await queryClient.invalidateQueries({ queryKey: ['medicine-detail', saved.id] });
      onSaved(isEdit ? `Updated "${saved.name}".` : `Created "${saved.name}".`);
      onClose();
    },
  });

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    mutation.mutate();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-3 sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {isEdit ? `Edit Medicine — ${medicine?.name}` : 'Add New Medicine'}
            </h2>
            <p className="text-xs text-slate-500">
              Configure composition, packing, unit conversions, GST/HSN, pricing, and schedule.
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

        <form onSubmit={handleSubmit} className="mt-5 space-y-6">
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Medicine Code *</label>
              <input
                type="text"
                required
                value={form.code}
                onChange={(e) => update('code', e.target.value)}
                placeholder="MED-001"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Medicine Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => update('name', e.target.value)}
                placeholder="Dolo 650mg Tablet"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Brand Name</label>
              <input
                type="text"
                value={form.brandName}
                onChange={(e) => update('brandName', e.target.value)}
                placeholder="Dolo"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Generic Salt</label>
              <input
                type="text"
                value={form.genericSalt}
                onChange={(e) => update('genericSalt', e.target.value)}
                placeholder="Paracetamol"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Strength</label>
              <input
                type="text"
                value={form.strength}
                onChange={(e) => update('strength', e.target.value)}
                placeholder="650mg"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Dosage Form</label>
              <select
                value={form.dosageForm}
                onChange={(e) => update('dosageForm', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              >
                <option value="">Select form</option>
                {DOSAGE_FORMS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Manufacturer</label>
              <input
                type="text"
                value={form.manufacturer}
                onChange={(e) => update('manufacturer', e.target.value)}
                placeholder="Micro Labs"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Category</label>
              <select
                value={form.category}
                onChange={(e) => update('category', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              >
                <option value="">Select category</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Packing Info</label>
              <input
                type="text"
                value={form.packing}
                onChange={(e) => update('packing', e.target.value)}
                placeholder="15 Tabs / Strip"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Schedule / Regulatory
              </label>
              <select
                value={form.scheduleClass}
                onChange={(e) => update('scheduleClass', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              >
                <option value="">None / Unclassified</option>
                {SCHEDULE_CLASSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </section>

          <section className="border-t border-slate-100 pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-3">
              Units &amp; Conversion
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Selling Unit *</label>
                <input
                  type="text"
                  required
                  value={form.sellingUnit}
                  onChange={(e) => update('sellingUnit', e.target.value)}
                  placeholder="Strip"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Base Unit *</label>
                <input
                  type="text"
                  required
                  value={form.baseUnit}
                  onChange={(e) => update('baseUnit', e.target.value)}
                  placeholder="Tablet"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Conversion Factor *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.conversionFactor}
                  onChange={(e) => update('conversionFactor', Math.max(1, Number(e.target.value)))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Min Stock ({form.baseUnit}s)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={form.minStockLevel}
                  onChange={(e) => update('minStockLevel', Math.max(0, Number(e.target.value)))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>
            <p className="mt-2 text-xs text-teal-700">
              Conversion rule: <strong>1 {form.sellingUnit || 'Unit'}</strong> ={' '}
              <strong>{form.conversionFactor}</strong> {form.baseUnit || 'Base Unit'}(s)
            </p>
          </section>

          <section className="border-t border-slate-100 pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-3">
              Pricing, GST &amp; Barcode
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  MRP per {form.sellingUnit || 'Unit'} (₹) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  value={form.mrp}
                  onChange={(e) => update('mrp', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Default Purchase Price (₹) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  value={form.defaultPurchasePrice}
                  onChange={(e) => update('defaultPurchasePrice', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Default Selling Price (₹) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  value={form.defaultSellingPrice}
                  onChange={(e) => update('defaultSellingPrice', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">HSN Code</label>
                <input
                  type="text"
                  value={form.hsn}
                  onChange={(e) => update('hsn', e.target.value)}
                  placeholder="3004"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">GST Rate (%)</label>
                <select
                  value={form.gstRate}
                  onChange={(e) => update('gstRate', Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                >
                  {GST_RATES.map((rate) => (
                    <option key={rate} value={rate}>
                      {rate}% GST
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Barcode</label>
                <input
                  type="text"
                  value={form.barcode}
                  onChange={(e) => update('barcode', e.target.value)}
                  placeholder="8901234500011"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>
          </section>

          {mutation.isError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {mutation.error instanceof ApiError
                ? mutation.error.message
                : 'Failed to save medicine'}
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
              disabled={mutation.isPending}
              className="rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {mutation.isPending
                ? 'Saving...'
                : isEdit
                  ? 'Save Changes'
                  : 'Create Medicine'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
