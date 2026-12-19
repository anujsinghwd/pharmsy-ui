import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, CheckCircle2, Lock, Save } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ApiError, apiFetch } from '../../lib/api';
import type { PharmacyProfile } from '../../types/pharmacy';
import { AppLoader } from '../common/AppLoader';

interface ProfileFormState {
  name: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  email: string;
  gstin: string;
  dlNumber: string;
  invoicePrefix: string;
  nearExpiryDays: number;
  defaultLowStockQty: number;
  invoiceFooterNote: string;
}

const emptyForm: ProfileFormState = {
  name: '',
  address: '',
  city: '',
  state: '',
  pincode: '',
  phone: '',
  email: '',
  gstin: '',
  dlNumber: '',
  invoicePrefix: 'INV',
  nearExpiryDays: 90,
  defaultLowStockQty: 20,
  invoiceFooterNote: '',
};

export function PharmacyProfilePanel() {
  const { user, refreshSession } = useAuth();
  const queryClient = useQueryClient();
  const isOwner = user?.role === 'OWNER';

  const [form, setForm] = useState<ProfileFormState>(emptyForm);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const { data: profile, isLoading } = useQuery({
    queryKey: ['pharmacy-profile'],
    queryFn: () => apiFetch<PharmacyProfile>('/pharmacy/profile'),
  });

  useEffect(() => {
    if (!profile) return;
    setForm({
      name: profile.name,
      address: profile.address,
      city: profile.city ?? '',
      state: profile.state ?? '',
      pincode: profile.pincode ?? '',
      phone: profile.phone,
      email: profile.email ?? '',
      gstin: profile.gstin ?? '',
      dlNumber: profile.dlNumber ?? '',
      invoicePrefix: profile.invoicePrefix,
      nearExpiryDays: profile.nearExpiryDays,
      defaultLowStockQty: profile.defaultLowStockQty,
      invoiceFooterNote: profile.invoiceFooterNote ?? '',
    });
  }, [profile]);

  const saveMutation = useMutation({
    mutationFn: (payload: ProfileFormState) =>
      apiFetch<PharmacyProfile>('/pharmacy/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name: payload.name,
          address: payload.address,
          city: payload.city,
          state: payload.state,
          pincode: payload.pincode,
          phone: payload.phone,
          email: payload.email,
          gstin: payload.gstin,
          dlNumber: payload.dlNumber,
          invoicePrefix: payload.invoicePrefix,
          nearExpiryDays: Number(payload.nearExpiryDays),
          defaultLowStockQty: Number(payload.defaultLowStockQty),
          invoiceFooterNote: payload.invoiceFooterNote,
        }),
      }),
    onSuccess: async () => {
      setSavedNotice('Pharmacy profile updated successfully.');
      await queryClient.invalidateQueries({ queryKey: ['pharmacy-profile'] });
      await refreshSession();
    },
  });

  function updateField<K extends keyof ProfileFormState>(key: K, value: ProfileFormState[K]) {
    setSavedNotice(null);
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isOwner) return;
    setSavedNotice(null);
    saveMutation.mutate(form);
  }

  return (
    <div className="space-y-3 lg:flex-1 lg:min-h-0 lg:overflow-y-auto lg:pr-0.5">
      {!isOwner && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <Lock className="h-4 w-4 shrink-0" />
          <span>
            Read-only view: only an <strong>Owner</strong> account can modify pharmacy profile and store settings.
          </span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-4"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-teal-700" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Pharmacy Profile &amp; Tax Details
              </h2>
              <p className="text-[11px] text-slate-500">
                Printed on customer sales invoices and purchase records.
              </p>
            </div>
          </div>
          {isLoading && <AppLoader inline size="xs" label="Loading..." />}
        </div>

        <fieldset disabled={!isOwner || isLoading} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">Pharmacy Name *</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => updateField('name', e.target.value)}
              placeholder="MedCare Wellness Pharmacy"
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none disabled:bg-slate-50"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">GSTIN</label>
            <input
              type="text"
              maxLength={15}
              value={form.gstin}
              onChange={(e) => updateField('gstin', e.target.value.toUpperCase())}
              placeholder="29ABCDE1234F1Z5"
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs uppercase focus:border-teal-600 focus:outline-none disabled:bg-slate-50"
            />
            <span className="mt-1 block text-[11px] text-slate-400">
              15-character Indian GSTIN (leave blank if unregistered)
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Drug License (DL) Number
            </label>
            <input
              type="text"
              value={form.dlNumber}
              onChange={(e) => updateField('dlNumber', e.target.value)}
              placeholder="KA-BNG-2026-8812"
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none disabled:bg-slate-50"
            />
          </div>

          <div className="sm:col-span-2 border-t border-slate-100 pt-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Address &amp; Contact Details
            </h3>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">Street Address *</label>
            <input
              type="text"
              required
              value={form.address}
              onChange={(e) => updateField('address', e.target.value)}
              placeholder="14 MG Road, Indiranagar"
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none disabled:bg-slate-50"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">City</label>
            <input
              type="text"
              value={form.city}
              onChange={(e) => updateField('city', e.target.value)}
              placeholder="Bengaluru"
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none disabled:bg-slate-50"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">State</label>
              <input
                type="text"
                value={form.state}
                onChange={(e) => updateField('state', e.target.value)}
                placeholder="Karnataka"
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">PIN Code</label>
              <input
                type="text"
                maxLength={6}
                value={form.pincode}
                onChange={(e) => updateField('pincode', e.target.value)}
                placeholder="560038"
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none disabled:bg-slate-50"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Contact Phone *</label>
            <input
              type="tel"
              required
              value={form.phone}
              onChange={(e) => updateField('phone', e.target.value)}
              placeholder="9876543210"
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none disabled:bg-slate-50"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Contact Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => updateField('email', e.target.value)}
              placeholder="care@pharmacy.in"
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none disabled:bg-slate-50"
            />
          </div>

          <div className="sm:col-span-2 border-t border-slate-100 pt-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Store &amp; Invoice Settings
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:col-span-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Invoice Prefix</label>
              <input
                type="text"
                maxLength={8}
                required
                value={form.invoicePrefix}
                onChange={(e) =>
                  updateField(
                    'invoicePrefix',
                    e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''),
                  )
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs focus:border-teal-600 focus:outline-none disabled:bg-slate-50"
              />
              {profile?.pharmacyCode && (
                <p className="mt-1 text-[10px] text-slate-500 font-mono truncate">
                  Next:{' '}
                  {(form.invoicePrefix || 'INV').toUpperCase()}-
                  {profile.pharmacyCode}-
                  {new Date().toISOString().slice(0, 10).replace(/-/g, '')}-
                  {String(profile.nextInvoiceNumber ?? 1).padStart(5, '0')}
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Near-Expiry Alert (Days)
              </label>
              <input
                type="number"
                min={7}
                max={365}
                required
                value={form.nearExpiryDays}
                onChange={(e) => updateField('nearExpiryDays', Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Default Low-Stock Qty
              </label>
              <input
                type="number"
                min={1}
                required
                value={form.defaultLowStockQty}
                onChange={(e) => updateField('defaultLowStockQty', Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none disabled:bg-slate-50"
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">
              Invoice Footer Note
            </label>
            <input
              type="text"
              value={form.invoiceFooterNote}
              onChange={(e) => updateField('invoiceFooterNote', e.target.value)}
              placeholder="Get well soon! Goods once sold will be returned within 7 days with bill."
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none disabled:bg-slate-50"
            />
          </div>
        </fieldset>

        {saveMutation.isError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {saveMutation.error instanceof ApiError
              ? saveMutation.error.message
              : 'Failed to update pharmacy profile'}
          </div>
        )}

        {savedNotice && (
          <div className="flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{savedNotice}</span>
          </div>
        )}

        {isOwner && (
          <div className="flex justify-end border-t border-slate-100 pt-3">
            <button
              type="submit"
              disabled={saveMutation.isPending || isLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saveMutation.isPending ? 'Saving...' : 'Save Pharmacy Profile'}
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
