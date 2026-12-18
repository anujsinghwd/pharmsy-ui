import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { History, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import { PaginationControls } from '../common/PaginationControls';
import { AppLoader } from '../common/AppLoader';
import {
  toPaginationControlsProps,
  useServerPagination,
} from '../../hooks/usePagination';
import type {
  EmployeeUser,
  PaginatedResponse,
  UserActivityLog,
} from '../../types/pharmacy';

export function UserActivityPanel() {
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const activityPage = useServerPagination(selectedUserId);

  const { data: employees = [] } = useQuery({
    queryKey: ['pharmacy-users'],
    queryFn: () => apiFetch<EmployeeUser[]>('/pharmacy/users'),
    enabled: isOwner,
  });

  const { data: logsRes, isLoading } = useQuery({
    queryKey: ['user-activity', selectedUserId, activityPage.page],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(activityPage.page),
        pageSize: String(activityPage.pageSize),
      });
      if (selectedUserId) params.set('userId', selectedUserId);
      return apiFetch<PaginatedResponse<UserActivityLog>>(
        `/pharmacy/users/activity?${params.toString()}`,
      );
    },
    placeholderData: (prev) => prev,
    enabled: isOwner,
  });

  const logs = logsRes?.items ?? [];
  const totalCount = logsRes?.total ?? logs.length;

  if (!isOwner) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 text-xs text-amber-900">
        <Lock className="h-4 w-4 shrink-0" />
        <span>
          Only an <strong>Owner</strong> account can inspect full staff activity history.
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-xs">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-teal-700" />
          <h2 className="text-xs font-semibold text-slate-900">
            User Activity History ({totalCount})
          </h2>
        </div>

        <select
          value={selectedUserId}
          onChange={(e) => setSelectedUserId(e.target.value)}
          className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs focus:border-teal-600 focus:outline-none"
        >
          <option value="">All Employees</option>
          {employees.map((emp) => (
            <option key={emp.id} value={emp.id}>
              {emp.fullName} (@{emp.username})
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:flex-1 lg:min-h-0">
        <div className="overflow-auto lg:flex-1 lg:min-h-0">
          <div className="md:hidden divide-y divide-slate-100">
            {isLoading ? (
              <div className="flex justify-center px-3 py-6">
                <AppLoader label="Loading activity history..." />
              </div>
            ) : logs.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-slate-400">
                No activity recorded yet.
              </p>
            ) : (
              logs.map((log) => (
                <div key={log.id} className="p-3 space-y-1.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900">
                        {log.performedBy.fullName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        @{log.performedBy.username} · {new Date(log.createdAt).toLocaleString('en-IN')}
                      </div>
                    </div>
                    <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-800">
                      {log.action}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 break-words">
                    <span className="font-medium text-slate-800">{log.entityType}:</span>{' '}
                    {log.reason ?? (log.newValues ? JSON.stringify(log.newValues) : '—')}
                  </div>
                </div>
              ))
            )}
          </div>

          <table className="hidden md:table w-full min-w-[640px] text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
            <tr>
              <th className="px-3 py-2">Timestamp</th>
              <th className="px-3 py-2">Employee</th>
              <th className="px-3 py-2">Action</th>
              <th className="px-3 py-2">Entity</th>
              <th className="px-3 py-2">Reason / Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center">
                  <AppLoader label="Loading activity history..." />
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                  No activity recorded yet.
                </td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/70">
                  <td className="px-3 py-1.5 text-slate-500 whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString('en-IN')}
                  </td>
                  <td className="px-3 py-1.5">
                    <div className="font-medium text-slate-900">{log.performedBy.fullName}</div>
                    <div className="text-[11px] text-slate-500">
                      @{log.performedBy.username} · {log.performedBy.role}
                    </div>
                  </td>
                  <td className="px-3 py-1.5">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-800">
                      {log.action}
                    </span>
                  </td>
                  <td className="px-3 py-1.5 text-slate-600">
                    {log.entityType}
                  </td>
                  <td className="px-3 py-1.5 text-slate-600">
                    {log.reason ?? (log.newValues ? JSON.stringify(log.newValues) : '—')}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        </div>
        <PaginationControls
          {...toPaginationControlsProps(logsRes, activityPage.setPage)}
        />
      </div>
    </div>
  );
}
