import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';
import { AppLoader } from '../components/common/AppLoader';
import { PaginationControls } from '../components/common/PaginationControls';
import {
  toPaginationControlsProps,
  useServerPagination,
} from '../hooks/usePagination';
import type {
  PaginatedResponse,
  SuperAdminAuditLogItem,
} from '../types/pharmacy';

export function SuperAdminAuditPage() {
  const pageCtrl = useServerPagination('super-admin-audit');

  const { data, isLoading } = useQuery({
    queryKey: ['super-admin-audit-logs', pageCtrl.page],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(pageCtrl.page),
        pageSize: String(pageCtrl.pageSize),
      });
      return apiFetch<PaginatedResponse<SuperAdminAuditLogItem>>(
        `/super-admin/audit-logs?${params.toString()}`,
      );
    },
    placeholderData: (prev) => prev,
  });

  const logs = data?.items ?? [];
  const controlsProps = toPaginationControlsProps(data, pageCtrl.setPage);

  return (
    <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0">
      <div className="shrink-0">
        <h1 className="text-lg font-bold text-slate-900">Platform Audit Log</h1>
        <p className="text-xs text-slate-500">
          Super Admin actions across pharmacies, subscriptions, and owner accounts.
        </p>
      </div>

      <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:flex-1 lg:min-h-0">
        <div className="overflow-auto lg:flex-1 lg:min-h-0">
          <div className="md:hidden divide-y divide-slate-100">
            {isLoading ? (
              <div className="flex justify-center px-3 py-6">
                <AppLoader label="Loading audit logs..." />
              </div>
            ) : logs.length === 0 ? (
              <p className="px-3 py-8 text-center text-xs text-slate-400">
                No platform audit records yet.
              </p>
            ) : (
              logs.map((log) => (
                <div key={log.id} className="p-3 space-y-1.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-slate-900">
                      {log.pharmacy?.name ?? 'Platform'}
                    </div>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                      {log.action}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {log.superAdmin.fullName} (@{log.superAdmin.username}) ·{' '}
                    {new Date(log.createdAt).toLocaleString('en-IN')}
                  </div>
                  {log.reason && (
                    <div className="text-[11px] text-slate-600">{log.reason}</div>
                  )}
                </div>
              ))
            )}
          </div>

          <table className="hidden md:table w-full min-w-[700px] text-left text-xs">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-3 py-2">When</th>
                <th className="px-3 py-2">Super Admin</th>
                <th className="px-3 py-2">Action</th>
                <th className="px-3 py-2">Pharmacy</th>
                <th className="px-3 py-2">Details / Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center">
                    <AppLoader label="Loading audit logs..." />
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-8 text-center text-slate-400">
                    No platform audit records yet.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-1.5 text-slate-500 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString('en-IN')}
                    </td>
                    <td className="px-3 py-1.5">
                      <div className="font-medium text-slate-900">
                        {log.superAdmin.fullName}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        @{log.superAdmin.username}
                      </div>
                    </td>
                    <td className="px-3 py-1.5">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-800">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-3 py-1.5 text-slate-800">
                      {log.pharmacy?.name ?? 'Platform'}
                    </td>
                    <td className="px-3 py-1.5 text-slate-600">
                      {log.reason
                        ? log.reason
                        : log.newValues
                          ? JSON.stringify(log.newValues)
                          : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <PaginationControls {...controlsProps} />
      </div>
    </div>
  );
}
