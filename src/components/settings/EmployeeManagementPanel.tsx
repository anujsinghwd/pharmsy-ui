import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Lock, ShieldCheck, UserPlus, UserX, UserCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ApiError, apiFetch } from '../../lib/api';
import { formatShortDate } from '../../lib/format';
import { PaginationControls } from '../common/PaginationControls';
import { AppLoader } from '../common/AppLoader';
import {
  toPaginationControlsProps,
  useServerPagination,
} from '../../hooks/usePagination';
import type {
  EmployeeUser,
  PaginatedResponse,
  UserRole,
} from '../../types/pharmacy';

const PERMISSION_OPTIONS = [
  { key: 'canManageMedicines', label: 'Manage Medicines' },
  { key: 'canAdjustStock', label: 'Adjust Stock' },
  { key: 'canCancelInvoice', label: 'Cancel Invoices' },
  { key: 'canOverrideDiscount', label: 'Override Discounts' },
  { key: 'canExportReports', label: 'Export Reports' },
] as const;

const ROLE_DEFAULT_PERMISSIONS: Record<UserRole, Record<string, boolean>> = {
  OWNER: {
    canManageMedicines: true,
    canAdjustStock: true,
    canCancelInvoice: true,
    canOverrideDiscount: true,
    canExportReports: true,
  },
  PHARMACIST: {
    canManageMedicines: true,
    canAdjustStock: true,
    canCancelInvoice: true,
    canOverrideDiscount: true,
    canExportReports: true,
  },
  BILLING_OPERATOR: {
    canManageMedicines: false,
    canAdjustStock: false,
    canCancelInvoice: false,
    canOverrideDiscount: false,
    canExportReports: false,
  },
  STOCK_MANAGER: {
    canManageMedicines: true,
    canAdjustStock: true,
    canCancelInvoice: false,
    canOverrideDiscount: false,
    canExportReports: true,
  },
};

const ROLE_LABELS: Record<UserRole, string> = {
  OWNER: 'Owner / Administrator',
  PHARMACIST: 'Pharmacist',
  BILLING_OPERATOR: 'Billing Operator',
  STOCK_MANAGER: 'Stock Manager',
};

export function EmployeeManagementPanel() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();
  const isOwner = currentUser?.role === 'OWNER';

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('BILLING_OPERATOR');
  const [permissions, setPermissions] = useState<Record<string, boolean>>(
    ROLE_DEFAULT_PERMISSIONS.BILLING_OPERATOR,
  );
  const [editingPermissionsId, setEditingPermissionsId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const usersPage = useServerPagination();

  const { data: usersRes, isLoading } = useQuery({
    queryKey: ['pharmacy-users', usersPage.page],
    queryFn: () =>
      apiFetch<PaginatedResponse<EmployeeUser>>(
        `/pharmacy/users?page=${usersPage.page}&pageSize=${usersPage.pageSize}`,
      ),
    placeholderData: (prev) => prev,
    enabled: isOwner,
  });

  const users = usersRes?.items ?? [];
  const totalCount = usersRes?.total ?? users.length;

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch<EmployeeUser>('/pharmacy/users', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          username,
          phone: phone || undefined,
          password,
          role,
          permissions,
        }),
      }),
    onSuccess: async (created) => {
      setFullName('');
      setUsername('');
      setPhone('');
      setPassword('');
      setRole('BILLING_OPERATOR');
      setPermissions(ROLE_DEFAULT_PERMISSIONS.BILLING_OPERATOR);
      setNotice(`Employee account @${created.username} created.`);
      await queryClient.invalidateQueries({ queryKey: ['pharmacy-users'] });
      await queryClient.invalidateQueries({ queryKey: ['user-activity'] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      patch,
    }: {
      id: string;
      patch: Partial<Pick<EmployeeUser, 'role' | 'permissions' | 'isActive'>>;
    }) =>
      apiFetch<EmployeeUser>(`/pharmacy/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }),
    onSuccess: async (updated) => {
      setNotice(`Updated account @${updated.username}.`);
      await queryClient.invalidateQueries({ queryKey: ['pharmacy-users'] });
      await queryClient.invalidateQueries({ queryKey: ['user-activity'] });
    },
  });

  if (!isOwner) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 text-xs text-amber-900">
        <Lock className="h-4 w-4 shrink-0" />
        <span>
          Only an <strong>Owner</strong> account can create employees, assign roles/permissions, or activate/deactivate staff accounts.
        </span>
      </div>
    );
  }

  function handleRoleChange(nextRole: UserRole) {
    setRole(nextRole);
    setPermissions({ ...ROLE_DEFAULT_PERMISSIONS[nextRole] });
  }

  function toggleNewPermission(key: string) {
    setPermissions((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    createMutation.mutate();
  }

  return (
    <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0 lg:overflow-y-auto lg:pr-0.5">
      <form
        onSubmit={handleCreateSubmit}
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
      >
        <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
          <UserPlus className="h-4 w-4 text-teal-700" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Create Employee Account</h2>
            <p className="text-[11px] text-slate-500">
              Assign a staff role and customize granular operational permissions.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Full Name *</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Dr. Sneha Nair"
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Username *</label>
            <input
              type="text"
              required
              minLength={3}
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase())}
              placeholder="pharm_sneha"
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Phone</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="9876500001"
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Role *</label>
            <select
              value={role}
              onChange={(e) => handleRoleChange(e.target.value as UserRole)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
            >
              {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Temporary Password *
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min 6 characters"
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <span className="block text-xs font-semibold text-slate-700 mb-2">Permissions</span>
          <div className="flex flex-wrap gap-3">
            {PERMISSION_OPTIONS.map((perm) => (
              <label
                key={perm.key}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={Boolean(permissions[perm.key])}
                  onChange={() => toggleNewPermission(perm.key)}
                  className="rounded text-teal-700 focus:ring-teal-600"
                />
                <span>{perm.label}</span>
              </label>
            ))}
          </div>
        </div>

        {createMutation.isError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {createMutation.error instanceof ApiError
              ? createMutation.error.message
              : 'Failed to create employee account'}
          </div>
        )}

        {notice && (
          <div className="flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            <UserPlus className="h-3.5 w-3.5" />
            {createMutation.isPending ? 'Creating...' : 'Create Employee'}
          </button>
        </div>
      </form>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-teal-700" />
            <h2 className="text-xs font-semibold text-slate-900">
              Staff Accounts ({totalCount})
            </h2>
          </div>
          {updateMutation.isError && (
            <span className="text-xs text-rose-600">
              {updateMutation.error instanceof ApiError
                ? updateMutation.error.message
                : 'Update failed'}
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <div className="md:hidden divide-y divide-slate-100">
            {isLoading ? (
              <div className="flex justify-center px-3 py-6">
                <AppLoader label="Loading staff accounts..." />
              </div>
            ) : users.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-slate-400">
                No staff accounts found.
              </p>
            ) : (
              users.map((emp) => {
                const isSelf = emp.id === currentUser?.id;
                const enabledCount = PERMISSION_OPTIONS.filter(
                  (p) => emp.permissions?.[p.key],
                ).length;

                return (
                  <div
                    key={emp.id}
                    className={`p-3 space-y-2 text-xs ${!emp.isActive ? 'bg-slate-50/70 opacity-75' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900">
                          {emp.fullName}{' '}
                          {isSelf && (
                            <span className="ml-1 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                              You
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          @{emp.username} {emp.phone ? `· ${emp.phone}` : ''}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Last login: {emp.lastLoginAt ? formatShortDate(emp.lastLoginAt) : 'Never'}
                        </div>
                      </div>
                      {emp.isActive ? (
                        <span className="shrink-0 rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                          Active
                        </span>
                      ) : (
                        <span className="shrink-0 rounded bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-800">
                          Inactive
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <select
                        disabled={isSelf || updateMutation.isPending}
                        value={emp.role}
                        onChange={(e) =>
                          updateMutation.mutate({
                            id: emp.id,
                            patch: { role: e.target.value as UserRole },
                          })
                        }
                        className="rounded-lg border border-slate-300 px-2 py-1 text-xs disabled:bg-slate-100 disabled:text-slate-500"
                      >
                        {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </option>
                        ))}
                      </select>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() =>
                            setEditingPermissionsId((prev) => (prev === emp.id ? null : emp.id))
                          }
                          className="text-[11px] font-medium text-teal-700 hover:underline disabled:text-slate-400 disabled:no-underline"
                        >
                          {isSelf
                            ? `${enabledCount} perms`
                            : editingPermissionsId === emp.id
                              ? 'Hide perms'
                              : `${enabledCount}/${PERMISSION_OPTIONS.length} perms`}
                        </button>

                        <button
                          type="button"
                          disabled={isSelf || updateMutation.isPending}
                          onClick={() =>
                            updateMutation.mutate({
                              id: emp.id,
                              patch: { isActive: !emp.isActive },
                            })
                          }
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold disabled:opacity-40 ${
                            emp.isActive
                              ? 'border border-rose-200 text-rose-700 hover:bg-rose-50'
                              : 'border border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          {emp.isActive ? (
                            <>
                              <UserX className="h-3 w-3" />
                              Deactivate
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-3 w-3" />
                              Activate
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {editingPermissionsId === emp.id && !isSelf && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {PERMISSION_OPTIONS.map((perm) => {
                          const checked = Boolean(emp.permissions?.[perm.key]);
                          return (
                            <label
                              key={perm.key}
                              className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px]"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={updateMutation.isPending}
                                onChange={() =>
                                  updateMutation.mutate({
                                    id: emp.id,
                                    patch: {
                                      permissions: {
                                        ...(emp.permissions ?? {}),
                                        [perm.key]: !checked,
                                      },
                                    },
                                  })
                                }
                              />
                              <span>{perm.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <table className="hidden md:table w-full min-w-[680px] text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
            <tr>
              <th className="px-3 py-2">Employee</th>
              <th className="px-3 py-2">Role</th>
              <th className="px-3 py-2">Permissions</th>
              <th className="px-3 py-2">Last Login</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center">
                  <AppLoader label="Loading staff accounts..." />
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-slate-400">
                  No staff accounts found.
                </td>
              </tr>
            ) : (
              users.map((emp) => {
                const isSelf = emp.id === currentUser?.id;
                const enabledCount = PERMISSION_OPTIONS.filter(
                  (p) => emp.permissions?.[p.key],
                ).length;

                return (
                  <tr key={emp.id} className={!emp.isActive ? 'bg-slate-50/70 opacity-75' : 'hover:bg-slate-50/70'}>
                    <td className="px-3 py-1.5">
                      <div className="font-medium text-slate-900">
                        {emp.fullName}{' '}
                        {isSelf && (
                          <span className="ml-1 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                            You
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">
                        @{emp.username} {emp.phone ? `· ${emp.phone}` : ''}
                      </div>
                    </td>

                    <td className="px-3 py-1.5">
                      <select
                        disabled={isSelf || updateMutation.isPending}
                        value={emp.role}
                        onChange={(e) =>
                          updateMutation.mutate({
                            id: emp.id,
                            patch: { role: e.target.value as UserRole },
                          })
                        }
                        className="rounded-lg border border-slate-300 px-2 py-1 text-xs disabled:bg-slate-100 disabled:text-slate-500"
                      >
                        {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="px-3 py-1.5">
                      <button
                        type="button"
                        disabled={isSelf}
                        onClick={() =>
                          setEditingPermissionsId((prev) => (prev === emp.id ? null : emp.id))
                        }
                        className="text-xs font-medium text-teal-700 hover:underline disabled:text-slate-400 disabled:no-underline"
                      >
                        {isSelf
                          ? `${enabledCount} active (self-edit locked)`
                          : editingPermissionsId === emp.id
                            ? 'Hide permissions'
                            : `${enabledCount} / ${PERMISSION_OPTIONS.length} enabled`}
                      </button>

                      {editingPermissionsId === emp.id && !isSelf && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {PERMISSION_OPTIONS.map((perm) => {
                            const checked = Boolean(emp.permissions?.[perm.key]);
                            return (
                              <label
                                key={perm.key}
                                className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px]"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={updateMutation.isPending}
                                  onChange={() =>
                                    updateMutation.mutate({
                                      id: emp.id,
                                      patch: {
                                        permissions: {
                                          ...(emp.permissions ?? {}),
                                          [perm.key]: !checked,
                                        },
                                      },
                                    })
                                  }
                                />
                                <span>{perm.label}</span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </td>

                    <td className="px-3 py-1.5 text-xs text-slate-600">
                      {emp.lastLoginAt ? formatShortDate(emp.lastLoginAt) : 'Never'}
                    </td>

                    <td className="px-3 py-1.5">
                      {emp.isActive ? (
                        <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
                          Active
                        </span>
                      ) : (
                        <span className="rounded bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-800">
                          Inactive
                        </span>
                      )}
                    </td>

                    <td className="px-3 py-1.5 text-right">
                      <button
                        type="button"
                        disabled={isSelf || updateMutation.isPending}
                        onClick={() =>
                          updateMutation.mutate({
                            id: emp.id,
                            patch: { isActive: !emp.isActive },
                          })
                        }
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold disabled:opacity-40 ${
                          emp.isActive
                            ? 'border border-rose-200 text-rose-700 hover:bg-rose-50'
                            : 'border border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                        }`}
                      >
                        {emp.isActive ? (
                          <>
                            <UserX className="h-3.5 w-3.5" />
                            Deactivate
                          </>
                        ) : (
                          <>
                            <UserCheck className="h-3.5 w-3.5" />
                            Activate
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
        </div>
        <PaginationControls
          {...toPaginationControlsProps(usersRes, usersPage.setPage)}
        />
      </div>
    </div>
  );
}
