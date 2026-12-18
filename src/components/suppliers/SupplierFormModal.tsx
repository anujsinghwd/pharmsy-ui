import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { ApiError, apiFetch } from '../../lib/api';
import type { Supplier } from '../../types/pharmacy';

interface SupplierFormModalProps {
  supplier?: Supplier | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

interface FormState {
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  gstin: string;
  address: string;
  openingBalance: string;
}

function toInitialState(s?: Supplier | null): FormState {
  if (!s) {
    return {
      name: '',
      contactPerson: '',
      phone: '',
      email: '',
      gstin: '',
      address: '',
      openingBalance: '0',
    };
  }
  return {
    name: s.name,
    contactPerson: s.contactPerson ?? '',
    phone: s.phone,
    email: s.email ?? '',
    gstin: s.gstin ?? '',
    address: s.address ?? '',
    openingBalance: String(s.openingBalance ?? 0),
  };
}

export function SupplierFormModal({
  supplier,
  onClose,
  onSaved,
}: SupplierFormModalProps) {
  const isEdit = Boolean(supplier);
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(() => toInitialState(supplier));

  const mutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: form.name.trim(),
        contactPerson: form.contactPerson,
        phone: form.phone.trim(),
        email: form.email,
        gstin: form.gstin,
        address: form.address,
        openingBalance: Number(form.openingBalance || 0),
      };
      if (isEdit && supplier) {
        return apiFetch<Supplier>(`/suppliers/${supplier.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return apiFetch<Supplier>('/suppliers', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      await queryClient.invalidateQueries({ queryKey: ['supplier-ledger', saved.id] });
      onSaved(isEdit ? `Updated supplier "${saved.name}".` : `Added supplier "${saved.name}".`);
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
      <div className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {isEdit ? `Edit Supplier — ${supplier?.name}` : 'Add Supplier'}
            </h2>
            <p className="text-xs text-slate-500">
              Configure supplier contact details, GSTIN, address, and opening payable balance.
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

        <form onSubmit={handleSubmit} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">Supplier Name *</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => update('name', e.target.value)}
              placeholder="Apollo Pharma Distributors"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Contact Person</label>
            <input
              type="text"
              value={form.contactPerson}
              onChange={(e) => update('contactPerson', e.target.value)}
              placeholder="Suresh Menon"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Phone *</label>
            <input
              type="tel"
              required
              value={form.phone}
              onChange={(e) => update('phone', e.target.value)}
              placeholder="9845011223"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => update('email', e.target.value)}
              placeholder="billing@apollodist.in"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">GSTIN</label>
            <input
              type="text"
              maxLength={15}
              value={form.gstin}
              onChange={(e) => update('gstin', e.target.value.toUpperCase())}
              placeholder="29AABCA9999K1Z2"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">Address</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => update('address', e.target.value)}
              placeholder="Yeshwanthpur Industrial Area, Bengaluru"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Opening Balance (₹)
            </label>
            <input
              type="number"
              step="0.01"
              value={form.openingBalance}
              onChange={(e) => update('openingBalance', e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          {mutation.isError && (
            <div className="sm:col-span-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {mutation.error instanceof ApiError
                ? mutation.error.message
                : 'Failed to save supplier'}
            </div>
          )}

          <div className="sm:col-span-2 flex justify-end gap-3 border-t border-slate-100 pt-4">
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
                  : 'Create Supplier'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
