import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  CreditCard,
  Power,
  Save,
  UserCheck,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { ApiError, apiFetch } from '../../lib/api';
import { formatShortDate } from '../../lib/format';
import { AppLoader } from '../common/AppLoader';
import type {
  EffectiveSubscriptionStatus,
  SubscriptionPlan,
  SubscriptionStatus,
  SuperAdminOwnerUser,
  SuperAdminPharmacyItem,
} from '../../types/pharmacy';

interface SuperAdminPharmacyModalProps {
  pharmacy: SuperAdminPharmacyItem;
  onClose: () => void;
  onUpdated: (message: string, updated?: SuperAdminPharmacyItem) => void;
}

type DrawerTab = 'details' | 'subscription' | 'owners';

export function getSubscriptionBadgeProps(status: EffectiveSubscriptionStatus) {
  switch (status) {
    case 'ACTIVE':
      return {
        label: 'Active',
        classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'TRIAL':
      return {
        label: 'Trial',
        classes: 'bg-sky-50 text-sky-700 border-sky-200',
      };
    case 'EXPIRING_SOON':
      return {
        label: 'Expiring Soon',
        classes: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    case 'EXPIRED':
      return {
        label: 'Expired',
        classes: 'bg-rose-100 text-rose-800 border-rose-200',
      };
    case 'SUSPENDED':
      return {
        label: 'Suspended',
        classes: 'bg-slate-200 text-slate-800 border-slate-300',
      };
  }
}

function toDateInput(iso: string | null | undefined): string {
  if (!iso) return '';
  return iso.slice(0, 10);
}

function addDaysFromToday(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function SuperAdminPharmacyModal({
  pharmacy: initialPharmacy,
  onClose,
  onUpdated,
}: SuperAdminPharmacyModalProps) {
  const queryClient = useQueryClient();
  const [pharmacy, setPharmacy] = useState<SuperAdminPharmacyItem>(initialPharmacy);
  const [tab, setTab] = useState<DrawerTab>('details');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Pharmacy details state
  const [name, setName] = useState(pharmacy.name);
  const [address, setAddress] = useState(pharmacy.address);
  const [city, setCity] = useState(pharmacy.city ?? '');
  const [stateVal, setStateVal] = useState(pharmacy.state ?? '');
  const [pincode, setPincode] = useState(pharmacy.pincode ?? '');
  const [phone, setPhone] = useState(pharmacy.phone);
  const [email, setEmail] = useState(pharmacy.email ?? '');
  const [gstin, setGstin] = useState(pharmacy.gstin ?? '');
  const [dlNumber, setDlNumber] = useState(pharmacy.dlNumber ?? '');
  const [invoicePrefix, setInvoicePrefix] = useState(pharmacy.invoicePrefix);
  const [nearExpiryDays, setNearExpiryDays] = useState(String(pharmacy.nearExpiryDays));
  const [defaultLowStockQty, setDefaultLowStockQty] = useState(
    String(pharmacy.defaultLowStockQty),
  );
  const [isActive, setIsActive] = useState(pharmacy.isActive);

  // Subscription state
  const [subPlan, setSubPlan] = useState<SubscriptionPlan>(pharmacy.subscription.plan);
  const [subStatus, setSubStatus] = useState<SubscriptionStatus>(
    pharmacy.subscription.storedStatus,
  );
  const [subStartsAt, setSubStartsAt] = useState(
    toDateInput(pharmacy.subscription.startsAt),
  );
  const [subEndsAt, setSubEndsAt] = useState(toDateInput(pharmacy.subscription.endsAt));
  const [subNotes, setSubNotes] = useState(pharmacy.subscription.notes ?? '');
  const [subReason, setSubReason] = useState('');

  // Owner edit inline state
  const [editingOwner, setEditingOwner] = useState<SuperAdminOwnerUser | null>(null);
  const [ownerFullName, setOwnerFullName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');

  const savePharmacyMutation = useMutation({
    mutationFn: () =>
      apiFetch<SuperAdminPharmacyItem>(`/super-admin/pharmacies/${pharmacy.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          address: address.trim(),
          city: city.trim() || null,
          state: stateVal.trim() || null,
          pincode: pincode.trim() || null,
          phone: phone.trim(),
          email: email.trim() || null,
          gstin: gstin.trim() || null,
          dlNumber: dlNumber.trim() || null,
          invoicePrefix: invoicePrefix.trim(),
          nearExpiryDays: Number(nearExpiryDays) || 90,
          defaultLowStockQty: Number(defaultLowStockQty) || 20,
          isActive,
        }),
      }),
    onSuccess: (updated) => {
      setPharmacy(updated);
      queryClient.invalidateQueries({ queryKey: ['super-admin-pharmacies'] });
      queryClient.invalidateQueries({ queryKey: ['super-admin-audit-logs'] });
      setNotice({ type: 'success', text: 'Pharmacy details updated.' });
      onUpdated(`Updated pharmacy "${updated.name}".`, updated);
    },
    onError: (err) => {
      setNotice({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to update pharmacy.',
      });
    },
  });

  const saveSubMutation = useMutation({
    mutationFn: () =>
      apiFetch<SuperAdminPharmacyItem>(
        `/super-admin/pharmacies/${pharmacy.id}/subscription`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            subscriptionPlan: subPlan,
            subscriptionStatus: subStatus,
            subscriptionStartsAt: subStartsAt || undefined,
            subscriptionEndsAt: subEndsAt || null,
            subscriptionNotes: subNotes.trim() || null,
            reason: subReason.trim() || undefined,
          }),
        },
      ),
    onSuccess: (updated) => {
      setPharmacy(updated);
      setSubReason('');
      queryClient.invalidateQueries({ queryKey: ['super-admin-pharmacies'] });
      queryClient.invalidateQueries({ queryKey: ['super-admin-audit-logs'] });
      setNotice({ type: 'success', text: 'Subscription updated.' });
      onUpdated(`Updated subscription for "${updated.name}".`, updated);
    },
    onError: (err) => {
      setNotice({
        type: 'error',
        text:
          err instanceof ApiError ? err.message : 'Unable to update subscription.',
      });
    },
  });

  const toggleOwnerMutation = useMutation({
    mutationFn: (input: { owner: SuperAdminOwnerUser; nextActive: boolean }) =>
      apiFetch<SuperAdminOwnerUser>(
        `/super-admin/pharmacies/${pharmacy.id}/owners/${input.owner.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            isActive: input.nextActive,
            reason: input.nextActive
              ? 'Activated owner account via Super Admin'
              : 'Deactivated owner account via Super Admin',
          }),
        },
      ),
    onSuccess: (updatedOwner) => {
      setPharmacy((prev) => ({
        ...prev,
        owners: prev.owners.map((o) =>
          o.id === updatedOwner.id ? updatedOwner : o,
        ),
      }));
      queryClient.invalidateQueries({ queryKey: ['super-admin-pharmacies'] });
      queryClient.invalidateQueries({ queryKey: ['super-admin-audit-logs'] });
      setNotice({
        type: 'success',
        text: `Owner @${updatedOwner.username} ${
          updatedOwner.isActive ? 'activated' : 'deactivated'
        }.`,
      });
    },
    onError: (err) => {
      setNotice({
        type: 'error',
        text:
          err instanceof ApiError ? err.message : 'Unable to update owner status.',
      });
    },
  });

  const editOwnerMutation = useMutation({
    mutationFn: () => {
      if (!editingOwner) throw new Error('No owner selected');
      return apiFetch<SuperAdminOwnerUser>(
        `/super-admin/pharmacies/${pharmacy.id}/owners/${editingOwner.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            fullName: ownerFullName.trim(),
            phone: ownerPhone.trim() || null,
          }),
        },
      );
    },
    onSuccess: (updatedOwner) => {
      setPharmacy((prev) => ({
        ...prev,
        owners: prev.owners.map((o) =>
          o.id === updatedOwner.id ? updatedOwner : o,
        ),
      }));
      setEditingOwner(null);
      queryClient.invalidateQueries({ queryKey: ['super-admin-pharmacies'] });
      queryClient.invalidateQueries({ queryKey: ['super-admin-audit-logs'] });
      setNotice({
        type: 'success',
        text: `Updated owner details for @${updatedOwner.username}.`,
      });
    },
    onError: (err) => {
      setNotice({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to update owner.',
      });
    },
  });

  const badge = getSubscriptionBadgeProps(pharmacy.subscription.effectiveStatus);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 lg:backdrop-blur-[4px]">
      <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-xl pt-safe pb-safe">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-base font-bold text-slate-900">
                {pharmacy.name}
              </h2>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                  pharmacy.isActive
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-slate-300 bg-slate-100 text-slate-600'
                }`}
              >
                {pharmacy.isActive ? 'Store Active' : 'Store Inactive'}
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.classes}`}
              >
                {pharmacy.subscription.plan} · {badge.label}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {pharmacy.phone}
              {pharmacy.city ? ` · ${pharmacy.city}` : ''}
              {pharmacy.gstin ? ` · GSTIN ${pharmacy.gstin}` : ''}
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

        {/* Drawer Tabs */}
        <div className="flex shrink-0 gap-1.5 border-b border-slate-200 bg-slate-50 px-4 py-2 sm:px-6 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => {
              setTab('details');
              setNotice(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === 'details'
                ? 'bg-teal-700 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>Pharmacy Details</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('subscription');
              setNotice(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === 'subscription'
                ? 'bg-teal-700 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <CreditCard className="h-3.5 w-3.5" />
            <span>Subscription</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('owners');
              setNotice(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === 'owners'
                ? 'bg-teal-700 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Owner Users ({pharmacy.owners.length})</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {notice && (
            <div
              className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                notice.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-700'
              }`}
            >
              {notice.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              )}
              <span>{notice.text}</span>
            </div>
          )}

          {tab === 'details' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setNotice(null);
                savePharmacyMutation.mutate();
              }}
              className="space-y-4"
            >
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    Pharmacy Tenant Active
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Deactivating blocks all logins and API calls for this store.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isActive}
                  onClick={() => setIsActive((v) => !v)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    isActive ? 'bg-teal-700' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      isActive ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Pharmacy Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Address *
                  </label>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">City</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">State</label>
                  <input
                    type="text"
                    value={stateVal}
                    onChange={(e) => setStateVal(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Pincode</label>
                  <input
                    type="text"
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Phone *</label>
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">GSTIN</label>
                  <input
                    type="text"
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs uppercase focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Drug License #
                  </label>
                  <input
                    type="text"
                    value={dlNumber}
                    onChange={(e) => setDlNumber(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Invoice Prefix
                  </label>
                  <input
                    type="text"
                    value={invoicePrefix}
                    onChange={(e) => setInvoicePrefix(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Near-Expiry Days
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={nearExpiryDays}
                    onChange={(e) => setNearExpiryDays(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Default Low Stock Qty
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={defaultLowStockQty}
                    onChange={(e) => setDefaultLowStockQty(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={savePharmacyMutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  {savePharmacyMutation.isPending ? (
                    <>
                      <AppLoader inline size="xs" className="text-white [&_svg]:text-white" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Save className="h-3.5 w-3.5" />
                      <span>Save Pharmacy</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {tab === 'subscription' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setNotice(null);
                saveSubMutation.mutate();
              }}
              className="space-y-4"
            >
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">Effective Status</span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.classes}`}
                  >
                    {badge.label}
                  </span>
                </div>
                {pharmacy.subscription.message && (
                  <p className="text-slate-600">{pharmacy.subscription.message}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-semibold text-slate-600 mr-1">Quick Extend:</span>
                <button
                  type="button"
                  onClick={() => {
                    setSubStatus('ACTIVE');
                    setSubEndsAt(addDaysFromToday(30));
                  }}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 font-medium text-slate-700 hover:bg-slate-50"
                >
                  +30 Days
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSubStatus('ACTIVE');
                    setSubEndsAt(addDaysFromToday(90));
                  }}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 font-medium text-slate-700 hover:bg-slate-50"
                >
                  +90 Days
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSubPlan('YEARLY');
                    setSubStatus('ACTIVE');
                    setSubEndsAt(addDaysFromToday(365));
                  }}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 font-medium text-slate-700 hover:bg-slate-50"
                >
                  +1 Year
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSubStatus('EXPIRED');
                    setSubEndsAt(addDaysFromToday(-1));
                  }}
                  className="rounded-md border border-rose-200 bg-rose-50 px-2 py-1 font-medium text-rose-700 hover:bg-rose-100"
                >
                  Mark Expired
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Subscription Plan
                  </label>
                  <select
                    value={subPlan}
                    onChange={(e) => setSubPlan(e.target.value as SubscriptionPlan)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium focus:border-teal-600 focus:outline-none"
                  >
                    <option value="TRIAL">TRIAL</option>
                    <option value="MONTHLY">MONTHLY</option>
                    <option value="QUARTERLY">QUARTERLY</option>
                    <option value="YEARLY">YEARLY</option>
                    <option value="ENTERPRISE">ENTERPRISE</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Subscription Status
                  </label>
                  <select
                    value={subStatus}
                    onChange={(e) => setSubStatus(e.target.value as SubscriptionStatus)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium focus:border-teal-600 focus:outline-none"
                  >
                    <option value="TRIAL">TRIAL</option>
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="EXPIRED">EXPIRED</option>
                    <option value="SUSPENDED">SUSPENDED</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Starts At
                  </label>
                  <input
                    type="date"
                    value={subStartsAt}
                    onChange={(e) => setSubStartsAt(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Ends At
                  </label>
                  <input
                    type="date"
                    value={subEndsAt}
                    onChange={(e) => setSubEndsAt(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Subscription Notes (shown to tenant if expired)
                  </label>
                  <textarea
                    rows={2}
                    value={subNotes}
                    onChange={(e) => setSubNotes(e.target.value)}
                    placeholder="e.g. Paid via UPI #TXN123, Annual renewal due next Dec..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Audit Reason (optional)
                  </label>
                  <input
                    type="text"
                    value={subReason}
                    onChange={(e) => setSubReason(e.target.value)}
                    placeholder="e.g. Payment verified for 12-month renewal"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={saveSubMutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  {saveSubMutation.isPending ? (
                    <>
                      <AppLoader inline size="xs" className="text-white [&_svg]:text-white" />
                      <span>Updating...</span>
                    </>
                  ) : (
                    <>
                      <Save className="h-3.5 w-3.5" />
                      <span>Save Subscription</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {tab === 'owners' && (
            <div className="space-y-3">
              {pharmacy.owners.length === 0 ? (
                <p className="rounded-xl border border-slate-200 p-6 text-center text-xs text-slate-400">
                  No owner accounts found for this pharmacy.
                </p>
              ) : (
                pharmacy.owners.map((owner) => {
                  const isEditingThis = editingOwner?.id === owner.id;
                  return (
                    <div
                      key={owner.id}
                      className={`rounded-xl border p-3.5 text-xs ${
                        owner.isActive
                          ? 'border-slate-200 bg-white'
                          : 'border-slate-200 bg-slate-50 opacity-85'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900">
                              {owner.fullName}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                owner.isActive
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-rose-100 text-rose-700'
                              }`}
                            >
                              {owner.isActive ? (
                                <>
                                  <UserCheck className="h-3 w-3" /> Active
                                </>
                              ) : (
                                <>
                                  <UserX className="h-3 w-3" /> Inactive
                                </>
                              )}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            @{owner.username}
                            {owner.phone ? ` · ${owner.phone}` : ''} · Last login:{' '}
                            {owner.lastLoginAt
                              ? formatShortDate(owner.lastLoginAt)
                              : 'Never'}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditingThis) {
                                setEditingOwner(null);
                              } else {
                                setEditingOwner(owner);
                                setOwnerFullName(owner.fullName);
                                setOwnerPhone(owner.phone ?? '');
                              }
                            }}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            {isEditingThis ? 'Cancel' : 'Edit'}
                          </button>

                          <button
                            type="button"
                            disabled={toggleOwnerMutation.isPending}
                            onClick={() =>
                              toggleOwnerMutation.mutate({
                                owner,
                                nextActive: !owner.isActive,
                              })
                            }
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                              owner.isActive
                                ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                : 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            } disabled:opacity-50`}
                          >
                            <Power className="h-3 w-3" />
                            <span>{owner.isActive ? 'Deactivate' : 'Activate'}</span>
                          </button>
                        </div>
                      </div>

                      {isEditingThis && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            editOwnerMutation.mutate();
                          }}
                          className="mt-3 grid grid-cols-1 gap-2.5 border-t border-slate-100 pt-3 sm:grid-cols-2"
                        >
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">
                              Full Name *
                            </label>
                            <input
                              type="text"
                              required
                              value={ownerFullName}
                              onChange={(e) => setOwnerFullName(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">
                              Phone
                            </label>
                            <input
                              type="text"
                              value={ownerPhone}
                              onChange={(e) => setOwnerPhone(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
                            />
                          </div>
                          <div className="sm:col-span-2 flex justify-end">
                            <button
                              type="submit"
                              disabled={editOwnerMutation.isPending}
                              className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                              <Save className="h-3 w-3" />
                              <span>
                                {editOwnerMutation.isPending ? 'Saving...' : 'Save Owner'}
                              </span>
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
