import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  CheckCircle2,
  Edit3,
  Power,
  Search,
  UserCheck,
  UserX,
} from 'lucide-react';
import { ApiError, apiFetch } from '../lib/api';
import { formatShortDate } from '../lib/format';
import { AppLoader } from '../components/common/AppLoader';
import { PaginationControls } from '../components/common/PaginationControls';
import {
  toPaginationControlsProps,
  useServerPagination,
} from '../hooks/usePagination';
import {
  SuperAdminPharmacyModal,
  getSubscriptionBadgeProps,
} from '../components/super-admin/SuperAdminPharmacyModal';
import type {
  SuperAdminOwnerUser,
  SuperAdminPharmaciesResponse,
  SuperAdminPharmacyItem,
} from '../types/pharmacy';

export function SuperAdminPharmaciesPage() {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'true' | 'false'>('ALL');
  const [subFilter, setSubFilter] = useState<string>('ALL');
  const [selectedPharmacy, setSelectedPharmacy] =
    useState<SuperAdminPharmacyItem | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const pageCtrl = useServerPagination(`${query}|${activeFilter}|${subFilter}`);

  const { data, isLoading } = useQuery({
    queryKey: [
      'super-admin-pharmacies',
      query,
      activeFilter,
      subFilter,
      pageCtrl.page,
    ],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(pageCtrl.page),
        pageSize: String(pageCtrl.pageSize),
      });
      if (query.trim()) params.set('q', query.trim());
      if (activeFilter !== 'ALL') params.set('isActive', activeFilter);
      if (subFilter !== 'ALL') params.set('subscriptionStatus', subFilter);
      return apiFetch<SuperAdminPharmaciesResponse>(
        `/super-admin/pharmacies?${params.toString()}`,
      );
    },
    placeholderData: (prev) => prev,
  });

  const toggleOwnerMutation = useMutation({
    mutationFn: ({
      pharmacyId,
      owner,
      nextActive,
    }: {
      pharmacyId: string;
      owner: SuperAdminOwnerUser;
      nextActive: boolean;
    }) =>
      apiFetch<SuperAdminOwnerUser>(
        `/super-admin/pharmacies/${pharmacyId}/owners/${owner.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            isActive: nextActive,
            reason: nextActive
              ? 'Activated owner account via Super Admin'
              : 'Deactivated owner account via Super Admin',
          }),
        },
      ),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['super-admin-pharmacies'] });
      queryClient.invalidateQueries({ queryKey: ['super-admin-audit-logs'] });
      setNotice(
        `Owner @${updated.username} ${updated.isActive ? 'activated' : 'deactivated'}.`,
      );
    },
    onError: (err) => {
      setNotice(err instanceof ApiError ? err.message : 'Failed to update owner.');
    },
  });

  const pharmacies = data?.items ?? [];
  const summary = data?.summary ?? {
    totalPharmacies: 0,
    activePharmacies: 0,
    inactivePharmacies: 0,
    trialSubscriptions: 0,
    activeSubscriptions: 0,
    expiringSoonSubscriptions: 0,
    expiredSubscriptions: 0,
    suspendedSubscriptions: 0,
    totalOwners: 0,
  };
  const controlsProps = toPaginationControlsProps(data, pageCtrl.setPage);

  return (
    <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0">
      <div className="shrink-0">
        <h1 className="text-lg font-bold text-slate-900">
          Pharmacies &amp; Subscriptions
        </h1>
        <p className="text-xs text-slate-500">
          View all registered pharmacy tenants, edit store details, activate/deactivate owner accounts, and manage subscription expiry.
        </p>
      </div>

      {/* Platform Summary Tiles */}
      <div className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-5">
        <SummaryTile
          label="Total Pharmacies"
          value={summary.totalPharmacies}
          active={subFilter === 'ALL' && activeFilter === 'ALL'}
          tone="slate"
          onClick={() => {
            setSubFilter('ALL');
            setActiveFilter('ALL');
          }}
        />
        <SummaryTile
          label="Active Stores"
          value={summary.activePharmacies}
          active={activeFilter === 'true'}
          tone="emerald"
          onClick={() =>
            setActiveFilter((prev) => (prev === 'true' ? 'ALL' : 'true'))
          }
        />
        <SummaryTile
          label="Trial / Active Sub"
          value={summary.trialSubscriptions + summary.activeSubscriptions}
          active={subFilter === 'ACTIVE' || subFilter === 'TRIAL'}
          tone="sky"
          onClick={() =>
            setSubFilter((prev) => (prev === 'ACTIVE' ? 'ALL' : 'ACTIVE'))
          }
        />
        <SummaryTile
          label="Expiring Soon"
          value={summary.expiringSoonSubscriptions}
          active={subFilter === 'EXPIRING_SOON'}
          tone="amber"
          onClick={() =>
            setSubFilter((prev) =>
              prev === 'EXPIRING_SOON' ? 'ALL' : 'EXPIRING_SOON',
            )
          }
        />
        <SummaryTile
          label="Expired / Suspended"
          value={summary.expiredSubscriptions + summary.suspendedSubscriptions}
          active={subFilter === 'EXPIRED' || subFilter === 'SUSPENDED'}
          tone="rose"
          onClick={() =>
            setSubFilter((prev) => (prev === 'EXPIRED' ? 'ALL' : 'EXPIRED'))
          }
        />
      </div>

      {/* Fixed Search & Filter Bar */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pharmacy name, city, phone, GSTIN, owner name or username..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-teal-600 focus:outline-none"
          />
        </div>

        <select
          value={activeFilter}
          onChange={(e) => setActiveFilter(e.target.value as 'ALL' | 'true' | 'false')}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-teal-600 focus:outline-none"
        >
          <option value="ALL">All Stores</option>
          <option value="true">Active Stores</option>
          <option value="false">Inactive Stores</option>
        </select>

        <select
          value={subFilter}
          onChange={(e) => setSubFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-teal-600 focus:outline-none"
        >
          <option value="ALL">All Subscriptions</option>
          <option value="TRIAL">Trial</option>
          <option value="ACTIVE">Active</option>
          <option value="EXPIRING_SOON">Expiring Soon</option>
          <option value="EXPIRED">Expired</option>
          <option value="SUSPENDED">Suspended</option>
        </select>
      </div>

      {notice && (
        <div className="flex shrink-0 items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[11px] font-semibold text-emerald-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* List Container */}
      <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:flex-1 lg:min-h-0">
        <div className="overflow-auto lg:flex-1 lg:min-h-0">
          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-slate-100">
            {isLoading ? (
              <div className="flex justify-center px-3 py-6">
                <AppLoader label="Loading pharmacies..." />
              </div>
            ) : pharmacies.length === 0 ? (
              <p className="px-3 py-8 text-center text-xs text-slate-400">
                No pharmacies match the current filter.
              </p>
            ) : (
              pharmacies.map((p) => {
                const subBadge = getSubscriptionBadgeProps(p.subscription.effectiveStatus);
                return (
                  <div key={p.id} className="p-3 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">{p.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {p.city ?? '—'} · {p.phone}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${subBadge.classes}`}
                      >
                        {p.subscription.plan} · {subBadge.label}
                      </span>
                    </div>

                    <div className="space-y-1">
                      {p.owners.map((owner) => (
                        <div
                          key={owner.id}
                          className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5"
                        >
                          <div className="min-w-0 truncate text-[11px]">
                            <span className="font-semibold text-slate-800">
                              {owner.fullName}
                            </span>{' '}
                            <span className="text-slate-500">@{owner.username}</span>
                          </div>
                          <button
                            type="button"
                            disabled={toggleOwnerMutation.isPending}
                            onClick={() =>
                              toggleOwnerMutation.mutate({
                                pharmacyId: p.id,
                                owner,
                                nextActive: !owner.isActive,
                              })
                            }
                            className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-semibold ${
                              owner.isActive
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {owner.isActive ? 'Owner Active' : 'Owner Inactive'}
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px] text-slate-500">
                      <span>
                        Ends:{' '}
                        {p.subscription.endsAt
                          ? formatShortDate(p.subscription.endsAt)
                          : 'No expiry'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedPharmacy(p)}
                        className="inline-flex items-center gap-1 rounded-md bg-teal-700 px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        <Edit3 className="h-3 w-3" /> Manage
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table */}
          <table className="hidden md:table w-full min-w-[820px] text-left text-xs">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-3 py-2">Pharmacy</th>
                <th className="px-3 py-2">Owner Users</th>
                <th className="px-3 py-2">Subscription</th>
                <th className="px-3 py-2">Expiry Date</th>
                <th className="px-3 py-2 text-right">Usage</th>
                <th className="px-3 py-2">Store Status</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center">
                    <AppLoader label="Loading pharmacies..." />
                  </td>
                </tr>
              ) : pharmacies.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-10 text-center text-slate-400">
                    <Building2 className="mx-auto mb-2 h-7 w-7 text-slate-300" />
                    No pharmacies match the current filter.
                  </td>
                </tr>
              ) : (
                pharmacies.map((p) => {
                  const subBadge = getSubscriptionBadgeProps(
                    p.subscription.effectiveStatus,
                  );
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70 align-top">
                      <td className="px-3 py-2">
                        <div className="font-semibold text-slate-900">{p.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {p.city ?? '—'}
                          {p.state ? `, ${p.state}` : ''} · {p.phone}
                        </div>
                        {p.gstin && (
                          <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                            GSTIN: {p.gstin}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 space-y-1">
                        {p.owners.length === 0 ? (
                          <span className="text-slate-400">No owners</span>
                        ) : (
                          p.owners.map((owner) => (
                            <div
                              key={owner.id}
                              className="flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <span className="font-medium text-slate-800">
                                  {owner.fullName}
                                </span>{' '}
                                <span className="text-[11px] text-slate-500">
                                  @{owner.username}
                                </span>
                              </div>
                              <button
                                type="button"
                                disabled={toggleOwnerMutation.isPending}
                                onClick={() =>
                                  toggleOwnerMutation.mutate({
                                    pharmacyId: p.id,
                                    owner,
                                    nextActive: !owner.isActive,
                                  })
                                }
                                title={
                                  owner.isActive
                                    ? 'Click to deactivate owner'
                                    : 'Click to activate owner'
                                }
                                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                                  owner.isActive
                                    ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                    : 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                                } disabled:opacity-50`}
                              >
                                {owner.isActive ? (
                                  <>
                                    <UserCheck className="h-2.5 w-2.5" /> Active
                                  </>
                                ) : (
                                  <>
                                    <UserX className="h-2.5 w-2.5" /> Inactive
                                  </>
                                )}
                              </button>
                            </div>
                          ))
                        )}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${subBadge.classes}`}
                        >
                          {p.subscription.plan} · {subBadge.label}
                        </span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <div className="font-medium text-slate-900">
                          {p.subscription.endsAt
                            ? formatShortDate(p.subscription.endsAt)
                            : 'Unlimited'}
                        </div>
                        {p.subscription.daysRemaining !== null && (
                          <div
                            className={`text-[10px] ${
                              p.subscription.daysRemaining < 0
                                ? 'text-rose-700 font-semibold'
                                : p.subscription.daysRemaining <= 7
                                  ? 'text-amber-700 font-semibold'
                                  : 'text-slate-500'
                            }`}
                          >
                            {p.subscription.daysRemaining < 0
                              ? `${Math.abs(p.subscription.daysRemaining)}d overdue`
                              : `${p.subscription.daysRemaining}d left`}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right text-[11px] text-slate-600 whitespace-nowrap">
                        <div>{p.counts.users} users</div>
                        <div className="text-slate-400">
                          {p.counts.sales} bills · {p.counts.businessDocuments} docs
                        </div>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            p.isActive
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          <Power className="h-2.5 w-2.5" />
                          {p.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedPharmacy(p)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-teal-700 hover:bg-teal-50"
                        >
                          <Edit3 className="h-3 w-3" />
                          <span>Manage</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <PaginationControls {...controlsProps} />
      </div>

      {selectedPharmacy && (
        <SuperAdminPharmacyModal
          pharmacy={selectedPharmacy}
          onClose={() => setSelectedPharmacy(null)}
          onUpdated={(msg) => setNotice(msg)}
        />
      )}
    </div>
  );
}

function SummaryTile({
  label,
  value,
  active,
  tone,
  onClick,
}: {
  label: string;
  value: number;
  active: boolean;
  tone: 'slate' | 'emerald' | 'sky' | 'amber' | 'rose';
  onClick: () => void;
}) {
  const toneClasses = {
    slate: active
      ? 'border-teal-600 bg-teal-50/70'
      : 'border-slate-200 bg-white hover:bg-slate-50',
    emerald: active
      ? 'border-emerald-500 bg-emerald-50'
      : 'border-slate-200 bg-white hover:bg-emerald-50/40',
    sky: active
      ? 'border-sky-500 bg-sky-50'
      : 'border-slate-200 bg-white hover:bg-sky-50/40',
    amber: active
      ? 'border-amber-500 bg-amber-50'
      : 'border-slate-200 bg-white hover:bg-amber-50/40',
    rose: active
      ? 'border-rose-500 bg-rose-50'
      : 'border-slate-200 bg-white hover:bg-rose-50/40',
  }[tone];

  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl border px-3 py-2 text-left transition-colors shadow-xs ${toneClasses}`}
    >
      <div className="text-[11px] font-medium text-slate-500">{label}</div>
      <div className="mt-0.5 text-lg font-bold text-slate-900">{value}</div>
    </button>
  );
}
