import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronUp, ShieldCheck, X } from 'lucide-react';
import { ApiError, apiFetch } from '../../lib/api';
import type { Customer } from '../../types/pharmacy';

export interface CustomerInitialValues {
  name?: string;
  phone?: string;
  isCreditAllowed?: boolean;
}

interface CustomerFormModalProps {
  customer?: Customer | null;
  initialValues?: CustomerInitialValues;
  quickMode?: boolean;
  onClose: () => void;
  onSaved: (message: string, savedCustomer?: Customer) => void;
}

interface FormState {
  name: string;
  phone: string;
  email: string;
  address: string;
  aadhaarNumber: string;
  defaultDiscountPct: string;
  isCreditAllowed: boolean;
  creditLimit: string;
  openingBalance: string;
}

function formatAadhaarInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 12);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function toInitialState(
  c?: Customer | null,
  initialValues?: CustomerInitialValues,
): FormState {
  if (!c) {
    return {
      name: initialValues?.name ?? '',
      phone: initialValues?.phone ?? '',
      email: '',
      address: '',
      aadhaarNumber: '',
      defaultDiscountPct: '0',
      isCreditAllowed: Boolean(initialValues?.isCreditAllowed),
      creditLimit: '0',
      openingBalance: '0',
    };
  }
  return {
    name: c.name,
    phone: c.phone ?? '',
    email: c.email ?? '',
    address: c.address ?? '',
    aadhaarNumber: '',
    defaultDiscountPct: String(Number(c.defaultDiscountPct ?? 0)),
    isCreditAllowed: c.isCreditAllowed,
    creditLimit: String(Number(c.creditLimit ?? 0)),
    openingBalance: String(Number(c.openingBalance ?? 0)),
  };
}

export function CustomerFormModal({
  customer,
  initialValues,
  quickMode = false,
  onClose,
  onSaved,
}: CustomerFormModalProps) {
  const isEdit = Boolean(customer);
  const isDefaultCash = Boolean(customer?.isDefaultCash);
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(() =>
    toInitialState(customer, initialValues),
  );
  const [showMoreFields, setShowMoreFields] = useState(!quickMode);
  const [removeAadhaar, setRemoveAadhaar] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const focusPhoneInitially = Boolean(
    !isEdit && initialValues?.name && !initialValues?.phone,
  );

  const mutation = useMutation({
    mutationFn: () => {
      const cleanedAadhaar = form.aadhaarNumber.replace(/\D/g, '');
      const aadhaarPayload = removeAadhaar
        ? { aadhaarNumber: null }
        : cleanedAadhaar
          ? { aadhaarNumber: cleanedAadhaar }
          : {};

      const payload = {
        name: form.name.trim(),
        phone: form.phone,
        email: form.email,
        address: form.address,
        ...aadhaarPayload,
        defaultDiscountPct: Number(form.defaultDiscountPct || 0),
        isCreditAllowed: isDefaultCash ? false : form.isCreditAllowed,
        creditLimit: form.isCreditAllowed && !isDefaultCash ? Number(form.creditLimit || 0) : 0,
        openingBalance: Number(form.openingBalance || 0),
      };
      if (isEdit && customer) {
        return apiFetch<Customer>(`/customers/${customer.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return apiFetch<Customer>('/customers', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async (saved) => {
      onSaved(
        isEdit
          ? `Updated customer "${saved.name}".`
          : `Registered customer "${saved.name}".`,
        saved,
      );
      onClose();
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
      await queryClient.invalidateQueries({ queryKey: ['customer-ledger', saved.id] });
    },
  });

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanedAadhaar = form.aadhaarNumber.replace(/\D/g, '');
    if (!removeAadhaar && cleanedAadhaar && !/^[2-9]\d{11}$/.test(cleanedAadhaar)) {
      setLocalError(
        'Aadhaar number must be a valid 12-digit number (cannot start with 0 or 1).',
      );
      return;
    }
    setLocalError(null);
    mutation.mutate();
  }

  function renderAadhaarField(bgClass = 'bg-white') {
    return (
      <div className="sm:col-span-2">
        <div className="flex items-center justify-between gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <span>Aadhaar Number (Optional)</span>
            <span className="inline-flex items-center gap-0.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 border border-emerald-200/80">
              <ShieldCheck className="h-3 w-3" />
              Encrypted
            </span>
          </label>
          {isEdit && customer?.hasAadhaar && !removeAadhaar && (
            <button
              type="button"
              onClick={() => {
                setRemoveAadhaar(true);
                update('aadhaarNumber', '');
                setLocalError(null);
              }}
              className="text-[11px] font-semibold text-rose-600 hover:text-rose-700"
            >
              Remove saved
            </button>
          )}
          {removeAadhaar && (
            <button
              type="button"
              onClick={() => setRemoveAadhaar(false)}
              className="text-[11px] font-semibold text-teal-700 hover:text-teal-800"
            >
              Undo remove
            </button>
          )}
        </div>
        {removeAadhaar ? (
          <div className="mt-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Saved Aadhaar ({customer?.aadhaarMasked}) will be removed when you save.
          </div>
        ) : (
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={14}
            value={form.aadhaarNumber}
            onChange={(e) => {
              update('aadhaarNumber', formatAadhaarInput(e.target.value));
              if (localError) setLocalError(null);
            }}
            placeholder={
              customer?.aadhaarMasked
                ? `Saved: ${customer.aadhaarMasked} (leave blank to keep)`
                : '2345 6789 0123'
            }
            className={`mt-1 w-full rounded-lg border border-slate-300 ${bgClass} px-3 py-2 font-mono text-sm tracking-wide focus:border-teal-600 focus:outline-none`}
          />
        )}
        <span className="mt-1 block text-[11px] text-slate-400">
          Stored encrypted (AES-256-GCM). Only the last 4 digits are displayed.
        </span>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-slate-900/45 p-0 sm:items-center sm:p-4">
      <div className="flex h-full w-full flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[92dvh] sm:max-w-xl sm:rounded-2xl sm:border sm:border-slate-200 sm:shadow-xl">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              {isEdit
                ? `Edit Customer — ${customer?.name}`
                : quickMode
                  ? 'Quick Add Customer'
                  : 'Register Customer'}
            </h2>
            <p className="hidden sm:block mt-0.5 text-xs text-slate-500">
              {quickMode
                ? 'Create a customer and select them for this bill right away.'
                : 'Configure contact details, default discount, and credit eligibility/limit.'}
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
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-white px-4 py-4 sm:px-6 sm:py-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">Customer Name *</label>
            <input
              type="text"
              required
              autoFocus={!focusPhoneInitially}
              value={form.name}
              onChange={(e) => update('name', e.target.value)}
              placeholder="Meera Krishnan"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Mobile Number {form.isCreditAllowed ? '*' : ''}
            </label>
            <input
              type="tel"
              required={form.isCreditAllowed}
              autoFocus={focusPhoneInitially}
              value={form.phone}
              onChange={(e) => update('phone', e.target.value)}
              placeholder="9900112233"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
            {form.isCreditAllowed && (
              <span className="mt-1 block text-[11px] text-slate-400">
                Required for credit-eligible customer accounts
              </span>
            )}
          </div>

          {quickMode ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Default Discount (%)
              </label>
              <input
                type="number"
                step="0.5"
                min={0}
                max={50}
                value={form.defaultDiscountPct}
                onChange={(e) => update('defaultDiscountPct', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-700">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => update('email', e.target.value)}
                placeholder="meera@example.com"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          )}

          {!quickMode && (
            <>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">Address</label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => update('address', e.target.value)}
                  placeholder="12th Main, HAL 2nd Stage, Bengaluru"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Default Discount (%)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={50}
                  value={form.defaultDiscountPct}
                  onChange={(e) => update('defaultDiscountPct', e.target.value)}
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

              {renderAadhaarField('bg-white')}
            </>
          )}

          {!isDefaultCash && (
            <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isCreditAllowed}
                  onChange={(e) => update('isCreditAllowed', e.target.checked)}
                  className="rounded text-teal-700 focus:ring-teal-600"
                />
                <span>Allow Credit / Partial Payments</span>
              </label>

              {form.isCreditAllowed && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Credit Limit (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={form.creditLimit}
                    onChange={(e) => update('creditLimit', e.target.value)}
                    placeholder="5000"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                  <span className="mt-1 block text-[11px] text-slate-400">
                    Set 0 for unlimited credit when credit is enabled.
                  </span>
                </div>
              )}
            </div>
          )}

          {quickMode && (
            <div className="sm:col-span-2">
              <button
                type="button"
                onClick={() => setShowMoreFields((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800"
              >
                {showMoreFields ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
                <span>
                  {showMoreFields
                    ? 'Hide additional details'
                    : 'Add email, address, Aadhaar & opening balance (optional)'}
                </span>
              </button>

              {showMoreFields && (
                <div className="mt-3 grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Email</label>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) => update('email', e.target.value)}
                      placeholder="meera@example.com"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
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
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700">Address</label>
                    <input
                      type="text"
                      value={form.address}
                      onChange={(e) => update('address', e.target.value)}
                      placeholder="12th Main, HAL 2nd Stage, Bengaluru"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  {renderAadhaarField('bg-white')}
                </div>
              )}
            </div>
          )}

          {(localError || mutation.isError) && (
            <div className="sm:col-span-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {localError ??
                (mutation.error instanceof ApiError
                  ? mutation.error.message
                  : 'Failed to save customer')}
            </div>
          )}
            </div>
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
                  ? 'Save Changes'
                  : quickMode
                    ? 'Save & Select Customer'
                    : 'Register Customer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
