import { Fragment, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronDown,
  ChevronRight,
  Download,
  Lock,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import { downloadExcelCsv } from '../../lib/export';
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

const ENTITY_OPTIONS = [
  { value: '', label: 'All Entities' },
  { value: 'Medicine', label: 'Medicines' },
  { value: 'PurchaseInvoice', label: 'Purchase Invoices' },
  { value: 'PurchaseReturn', label: 'Purchase Returns' },
  { value: 'SaleInvoice', label: 'Sales Invoices' },
  { value: 'SalesReturn', label: 'Sales Returns' },
  { value: 'MedicineBatch', label: 'Stock Adjustments / Batches' },
  { value: 'Payment', label: 'Customer & Supplier Payments' },
  { value: 'DailyCashRegister', label: 'Daily Cash Closing' },
  { value: 'Customer', label: 'Customers' },
  { value: 'Supplier', label: 'Suppliers' },
  { value: 'User', label: 'Users & Permissions' },
  { value: 'Pharmacy', label: 'Pharmacy Setup & Profile' },
];

const ACTION_OPTIONS = [
  { value: '', label: 'All Actions' },
  { value: 'CREATE_MEDICINE', label: 'Create Medicine' },
  { value: 'UPDATE_MEDICINE', label: 'Update Medicine' },
  { value: 'DEACTIVATE_MEDICINE', label: 'Deactivate Medicine' },
  { value: 'REACTIVATE_MEDICINE', label: 'Reactivate Medicine' },
  { value: 'IMPORT_MEDICINES', label: 'Import Medicines' },
  { value: 'CREATE_PURCHASE', label: 'Create Purchase' },
  { value: 'UPDATE_PURCHASE', label: 'Modify Purchase' },
  { value: 'CREATE_PURCHASE_RETURN', label: 'Purchase Return' },
  { value: 'CREATE_SALE', label: 'Create Sale' },
  { value: 'UPDATE_SALE', label: 'Modify Sale' },
  { value: 'CANCEL_SALE', label: 'Cancel Invoice' },
  { value: 'CREATE_SALES_RETURN', label: 'Sales Return' },
  { value: 'STOCK_ADJUSTMENT', label: 'Stock Adjustment' },
  { value: 'CUSTOMER_RECEIPT', label: 'Customer Receipt' },
  { value: 'SUPPLIER_PAYMENT', label: 'Supplier Payment' },
  { value: 'ALLOCATE_PAYMENT', label: 'Allocate Payment' },
  { value: 'UPDATE_PAYMENT', label: 'Modify Payment' },
  { value: 'CLOSE_CASH_REGISTER', label: 'Close Cash Register' },
  { value: 'CREATE_USER', label: 'Create User' },
  { value: 'UPDATE_USER', label: 'Update User / Permissions' },
  { value: 'UPDATE_PROFILE', label: 'Update Pharmacy Profile' },
];

function asRecord(val: unknown): Record<string, unknown> {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return val as Record<string, unknown>;
  }
  return {};
}

function formatCellValue(val: unknown): string {
  if (val === undefined) return '—';
  if (val === null) return 'null';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'string' || typeof val === 'number') return String(val);
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

function summarizeChange(log: UserActivityLog): string {
  const before = asRecord(log.oldValues);
  const after = asRecord(log.newValues);
  const ignoredKeys = new Set(['updatedAt', 'createdAt', 'id', 'pharmacyId']);
  const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)])).filter(
    (k) => !ignoredKeys.has(k),
  );
  const changed = keys.filter(
    (k) => formatCellValue(before[k]) !== formatCellValue(after[k]),
  );

  if (changed.length === 0) {
    return log.reason ?? 'Recorded snapshot';
  }

  const preview = changed
    .slice(0, 3)
    .map((k) =>
      before[k] !== undefined
        ? `${k}: ${formatCellValue(before[k])} → ${formatCellValue(after[k])}`
        : `${k}: ${formatCellValue(after[k])}`,
    )
    .join(' · ');

  return changed.length > 3 ? `${preview} (+${changed.length - 3} more)` : preview;
}

function getActionBadgeClass(action: string): string {
  if (action.includes('CANCEL') || action.includes('DEACTIVATE')) {
    return 'bg-rose-100 text-rose-800';
  }
  if (action.includes('UPDATE') || action.includes('ADJUSTMENT')) {
    return 'bg-amber-100 text-amber-800';
  }
  if (action.includes('RETURN')) {
    return 'bg-purple-100 text-purple-800';
  }
  if (action.includes('CREATE') || action.includes('RECEIPT') || action.includes('PAYMENT')) {
    return 'bg-emerald-100 text-emerald-800';
  }
  return 'bg-slate-100 text-slate-800';
}

export function AuditHistoryPanel() {
  const { user } = useAuth();
  const canViewAudit = user?.role === 'OWNER' || user?.role === 'PHARMACIST';
  const isOwner = user?.role === 'OWNER';

  const [entityType, setEntityType] = useState('');
  const [action, setAction] = useState('');
  const [userId, setUserId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const auditPage = useServerPagination(
    `${entityType}|${action}|${userId}|${from}|${to}|${search}`,
  );

  const { data: employees = [] } = useQuery({
    queryKey: ['pharmacy-users'],
    queryFn: () => apiFetch<EmployeeUser[]>('/pharmacy/users'),
    enabled: isOwner,
  });

  const { data: logsRes, isLoading } = useQuery({
    queryKey: ['audit-logs', entityType, action, userId, from, to, search, auditPage.page],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(auditPage.page),
        pageSize: String(auditPage.pageSize),
      });
      if (entityType) params.set('entityType', entityType);
      if (action) params.set('action', action);
      if (userId) params.set('userId', userId);
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      if (search.trim()) params.set('q', search.trim());
      return apiFetch<PaginatedResponse<UserActivityLog>>(`/audit?${params.toString()}`);
    },
    placeholderData: (prev) => prev,
    enabled: canViewAudit,
  });

  const logs = logsRes?.items ?? [];
  const totalCount = logsRes?.total ?? logs.length;

  const performerOptions = useMemo(() => {
    if (employees.length > 0) {
      return employees.map((e) => ({
        id: e.id,
        label: `${e.fullName} (@${e.username})`,
      }));
    }
    const map = new Map<string, string>();
    for (const log of logs) {
      map.set(
        log.performedBy.id,
        `${log.performedBy.fullName} (@${log.performedBy.username})`,
      );
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [employees, logs]);

  if (!canViewAudit) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 text-xs text-amber-900">
        <Lock className="h-4 w-4 shrink-0" />
        <span>
          Only <strong>Owner</strong> and <strong>Pharmacist</strong> accounts can inspect
          the system audit history.
        </span>
      </div>
    );
  }

  async function handleExportCsv() {
    const params = new URLSearchParams({ limit: '500' });
    if (entityType) params.set('entityType', entityType);
    if (action) params.set('action', action);
    if (userId) params.set('userId', userId);
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (search.trim()) params.set('q', search.trim());
    const allLogs = await apiFetch<UserActivityLog[]>(`/audit?${params.toString()}`);
    downloadExcelCsv(
      'pharmacy-audit-history',
      ['Timestamp', 'Performed By', 'Role', 'Action', 'Entity Type', 'Entity ID', 'Reason', 'Changes'],
      allLogs.map((log) => [
        new Date(log.createdAt).toLocaleString('en-IN'),
        `${log.performedBy.fullName} (@${log.performedBy.username})`,
        log.performedBy.role,
        log.action,
        log.entityType,
        log.entityId,
        log.reason ?? '',
        summarizeChange(log),
      ]),
    );
  }

  return (
    <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-xs">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-teal-700" />
          <div>
            <h2 className="text-xs font-semibold text-slate-900">
              System Audit History ({totalCount})
            </h2>
            <p className="text-[11px] text-slate-500">
              Immutable trail of medicines, purchases, sales, returns, adjustments, payments,
              cancellations, and user permission changes.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleExportCsv()}
          disabled={totalCount === 0}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" />
          Export Audit CSV
        </button>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs">
        <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[200px]">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reason, entity ID, action, staff..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-teal-600 focus:outline-none"
          />
        </div>

        <select
          value={entityType}
          onChange={(e) => setEntityType(e.target.value)}
          className="w-full sm:w-auto sm:min-w-[140px] rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
        >
          {ENTITY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <select
          value={action}
          onChange={(e) => setAction(e.target.value)}
          className="w-full sm:w-auto sm:min-w-[140px] rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
        >
          {ACTION_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <select
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          className="w-full sm:w-auto sm:min-w-[140px] rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
        >
          <option value="">All Staff</option>
          {performerOptions.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1.5 shrink-0">
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            title="From date"
            className="w-[126px] rounded-lg border border-slate-300 px-2 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
          />
          <span className="text-[11px] text-slate-400">to</span>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            title="To date"
            className="w-[126px] rounded-lg border border-slate-300 px-2 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
          />
        </div>
      </div>

      <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:flex-1 lg:min-h-0">
        <div className="overflow-auto lg:flex-1 lg:min-h-0">
          <div className="md:hidden divide-y divide-slate-100">
            {isLoading ? (
              <div className="flex justify-center px-3 py-6">
                <AppLoader label="Loading audit logs..." />
              </div>
            ) : logs.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-slate-400">
                No matching audit records found.
              </p>
            ) : (
              logs.map((log) => {
                const isExpanded = expandedId === log.id;
                const before = asRecord(log.oldValues);
                const after = asRecord(log.newValues);
                const allKeys = Array.from(
                  new Set([...Object.keys(before), ...Object.keys(after)]),
                );

                return (
                  <div key={log.id} className="p-3 space-y-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : log.id)}
                      className="w-full text-left space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {isExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">
                              {log.performedBy.fullName}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {new Date(log.createdAt).toLocaleString('en-IN')}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${getActionBadgeClass(
                            log.action,
                          )}`}
                        >
                          {log.action}
                        </span>
                      </div>

                      <div className="text-[11px] text-slate-600">
                        <span className="font-medium text-slate-800">{log.entityType}</span>
                        {log.reason && (
                          <span className="ml-1.5 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">
                            {log.reason}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-600 line-clamp-2 break-words">
                        {summarizeChange(log)}
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-2 text-[11px]">
                        <div className="text-slate-600 break-all">
                          <strong>Entity ID:</strong>{' '}
                          <span className="font-mono">{log.entityId}</span>
                        </div>
                        {allKeys.length === 0 ? (
                          <div className="text-slate-500">
                            No field-level snapshot attached to this event.
                          </div>
                        ) : (
                          <div className="divide-y divide-slate-200 rounded border border-slate-200 bg-white">
                            {allKeys.map((key) => {
                              const prevStr = formatCellValue(before[key]);
                              const nextStr = formatCellValue(after[key]);
                              const changed =
                                before[key] !== undefined && prevStr !== nextStr;
                              return (
                                <div
                                  key={key}
                                  className={`p-2 space-y-0.5 ${changed ? 'bg-amber-50/50' : ''}`}
                                >
                                  <div className="font-mono font-semibold text-slate-800">
                                    {key}
                                  </div>
                                  <div className="text-slate-500 break-all">
                                    Old: {prevStr}
                                  </div>
                                  <div className="font-medium text-slate-900 break-all">
                                    New: {nextStr}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <table className="hidden md:table w-full min-w-[680px] text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
            <tr>
              <th className="w-7 px-2.5 py-2" />
              <th className="px-3 py-2">When</th>
              <th className="px-3 py-2">Performed By</th>
              <th className="px-3 py-2">Action</th>
              <th className="px-3 py-2">Entity</th>
              <th className="px-3 py-2">Reason &amp; Summary</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center">
                  <AppLoader label="Loading audit logs..." />
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-slate-400">
                  No matching audit records found.
                </td>
              </tr>
            ) : (
              logs.map((log) => {
                const isExpanded = expandedId === log.id;
                const before = asRecord(log.oldValues);
                const after = asRecord(log.newValues);
                const allKeys = Array.from(
                  new Set([...Object.keys(before), ...Object.keys(after)]),
                );

                return (
                  <Fragment key={log.id}>
                    <tr
                      onClick={() => setExpandedId(isExpanded ? null : log.id)}
                      className="cursor-pointer hover:bg-slate-50/70"
                    >
                      <td className="px-2.5 py-1.5 text-slate-400">
                        {isExpanded ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                      </td>
                      <td className="px-3 py-1.5 text-slate-500 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString('en-IN')}
                      </td>
                      <td className="px-3 py-1.5">
                        <div className="font-medium text-slate-900">
                          {log.performedBy.fullName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          @{log.performedBy.username} · {log.performedBy.role}
                        </div>
                      </td>
                      <td className="px-3 py-1.5 whitespace-nowrap">
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold ${getActionBadgeClass(
                            log.action,
                          )}`}
                        >
                          {log.action}
                        </span>
                      </td>
                      <td className="px-3 py-1.5">
                        <div className="font-medium text-slate-800">{log.entityType}</div>
                        <div className="font-mono text-[11px] text-slate-400 truncate max-w-[140px]">
                          {log.entityId}
                        </div>
                      </td>
                      <td className="px-3 py-1.5 text-slate-700">
                        {log.reason && (
                          <div className="mb-0.5 inline-block rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-900 border border-amber-200">
                            Reason: {log.reason}
                          </div>
                        )}
                        <div className="text-slate-600 line-clamp-2">
                          {summarizeChange(log)}
                        </div>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-slate-50/80">
                        <td colSpan={6} className="px-6 py-4">
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                              <span>
                                <strong>Entity ID:</strong>{' '}
                                <span className="font-mono">{log.entityId}</span>
                              </span>
                              {log.reason && (
                                <span>
                                  <strong>Recorded Reason:</strong> {log.reason}
                                </span>
                              )}
                            </div>

                            {allKeys.length === 0 ? (
                              <div className="text-xs text-slate-500">
                                No field-level snapshot attached to this event.
                              </div>
                            ) : (
                              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                                <table className="w-full text-left text-xs">
                                  <thead className="border-b border-slate-200 bg-slate-100 text-slate-600">
                                    <tr>
                                      <th className="px-3 py-2">Field</th>
                                      <th className="px-3 py-2">Original Value</th>
                                      <th className="px-3 py-2">Updated Value</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100">
                                    {allKeys.map((key) => {
                                      const prevStr = formatCellValue(before[key]);
                                      const nextStr = formatCellValue(after[key]);
                                      const changed =
                                        before[key] !== undefined && prevStr !== nextStr;
                                      return (
                                        <tr
                                          key={key}
                                          className={changed ? 'bg-amber-50/50' : ''}
                                        >
                                          <td className="px-3 py-2 font-mono font-medium text-slate-700">
                                            {key}
                                          </td>
                                          <td className="px-3 py-2 text-slate-600 break-all">
                                            {prevStr}
                                          </td>
                                          <td className="px-3 py-2 font-medium text-slate-900 break-all">
                                            {nextStr}
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
        </div>
        <PaginationControls
          {...toPaginationControlsProps(logsRes, auditPage.setPage)}
        />
      </div>
    </div>
  );
}
