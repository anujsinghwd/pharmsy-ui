import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Edit3, Eye, FileSpreadsheet, Plus, Power, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiFetch } from '../lib/api';
import { formatINR } from '../lib/format';
import { MedicineFormModal } from '../components/medicines/MedicineFormModal';
import { MedicineImportModal } from '../components/medicines/MedicineImportModal';
import { MedicineDetailDrawer } from '../components/medicines/MedicineDetailDrawer';
import { PaginationControls } from '../components/common/PaginationControls';
import { AppLoader } from '../components/common/AppLoader';
import {
  toPaginationControlsProps,
  useServerPagination,
} from '../hooks/usePagination';
import type { Medicine, PaginatedResponse } from '../types/pharmacy';

export function MedicinesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canEdit =
    user?.role === 'OWNER' ||
    user?.role === 'PHARMACIST' ||
    user?.role === 'STOCK_MANAGER';

  const [query, setQuery] = useState('');
  const [includeInactive, setIncludeInactive] = useState(false);
  const [editingMedicine, setEditingMedicine] = useState<Medicine | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [viewingMedicine, setViewingMedicine] = useState<Medicine | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const medicinesPage = useServerPagination(`${query}|${includeInactive}`);

  const { data: medicinesRes, isLoading } = useQuery({
    queryKey: ['medicines', query, includeInactive, medicinesPage.page],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(medicinesPage.page),
        pageSize: String(medicinesPage.pageSize),
      });
      if (query.trim()) params.set('q', query.trim());
      if (includeInactive) params.set('includeInactive', 'true');
      return apiFetch<PaginatedResponse<Medicine>>(`/medicines?${params.toString()}`);
    },
    placeholderData: (prev) => prev,
  });

  const medicines = medicinesRes?.items ?? [];

  const toggleStatusMutation = useMutation({
    mutationFn: (med: Medicine) =>
      apiFetch<Medicine>(`/medicines/${med.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !med.isActive }),
      }),
    onSuccess: async (updated) => {
      setNotice(
        updated.isActive
          ? `Reactivated "${updated.name}".`
          : `Deactivated "${updated.name}".`,
      );
      setViewingMedicine((prev) =>
        prev && prev.id === updated.id ? { ...prev, isActive: updated.isActive } : prev,
      );
      await queryClient.invalidateQueries({ queryKey: ['medicines'] });
    },
  });

  return (
    <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Medicine Master</h1>
          <p className="text-xs text-slate-500">
            Create, search, edit, and manage medicines, unit conversions, GST/HSN, and schedule classes.
          </p>
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setNotice(null);
                setIsImportOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Import Excel / CSV
            </button>
            <button
              type="button"
              onClick={() => {
                setNotice(null);
                setIsCreateOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Medicine
            </button>
          </div>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs">
        <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[260px]">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by medicine name, brand, generic salt, code, or barcode..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-teal-600 focus:outline-none"
          />
        </div>

        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={includeInactive}
            onChange={(e) => setIncludeInactive(e.target.checked)}
            className="rounded text-teal-700 focus:ring-teal-600"
          />
          <span>Show inactive medicines</span>
        </label>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {toggleStatusMutation.isError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {toggleStatusMutation.error instanceof ApiError
            ? toggleStatusMutation.error.message
            : 'Unable to update medicine status'}
        </div>
      )}

      <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:flex-1 lg:min-h-0">
        <div className="overflow-auto lg:flex-1 lg:min-h-0">
          <div className="md:hidden divide-y divide-slate-100">
            {isLoading ? (
              <div className="flex justify-center px-3 py-6">
                <AppLoader label="Loading medicines..." />
              </div>
            ) : medicines.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-slate-400">
                No medicines match your search.
              </p>
            ) : (
              medicines.map((m) => (
                <div
                  key={m.id}
                  className={`p-3 space-y-2 text-xs ${!m.isActive ? 'bg-slate-50/70 opacity-75' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-900">{m.name}</span>
                        <span className="font-mono text-[10px] text-slate-500">{m.code}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {[m.genericSalt, m.strength, m.manufacturer].filter(Boolean).join(' · ') || '—'}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold tabular-nums text-slate-900">
                        {formatINR(Number(m.mrp))}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        Sell {formatINR(Number(m.defaultSellingPrice))}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {m.isActive ? (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                          Active
                        </span>
                      ) : (
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                          Inactive
                        </span>
                      )}
                      <span>
                        1 {m.sellingUnit} = {m.conversionFactor} {m.baseUnit}s
                      </span>
                      <span>· GST {Number(m.gstRate)}%</span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setViewingMedicine(m)}
                        title="View medicine details"
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Eye className="h-3 w-3" />
                        View
                      </button>
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setNotice(null);
                              setEditingMedicine(m);
                            }}
                            title="Edit medicine"
                            className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100"
                          >
                            <Edit3 className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={toggleStatusMutation.isPending}
                            onClick={() => toggleStatusMutation.mutate(m)}
                            title={m.isActive ? 'Deactivate medicine' : 'Reactivate medicine'}
                            className={`rounded border bg-white p-1 ${
                              m.isActive
                                ? 'border-rose-200 text-rose-600 hover:bg-rose-50'
                                : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'
                            }`}
                          >
                            <Power className="h-3 w-3" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <table className="hidden md:table w-full min-w-[780px] text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
            <tr>
              <th className="px-3 py-2">Code</th>
              <th className="px-3 py-2">Medicine / Brand</th>
              <th className="px-3 py-2">Salt / Manufacturer</th>
              <th className="px-3 py-2">Packing &amp; Conversion</th>
              <th className="px-3 py-2">HSN / GST</th>
              <th className="px-3 py-2 text-right">MRP / Sell</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center">
                  <AppLoader label="Loading medicines..." />
                </td>
              </tr>
            ) : medicines.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-slate-400">
                  No medicines match your search.
                </td>
              </tr>
            ) : (
              medicines.map((m) => (
                <tr key={m.id} className={!m.isActive ? 'bg-slate-50/70 opacity-75' : 'hover:bg-slate-50/70'}>
                  <td className="px-3 py-1.5 font-mono">
                    <div>{m.code}</div>
                    {m.barcode && (
                      <div className="text-[11px] text-slate-400">{m.barcode}</div>
                    )}
                  </td>
                  <td className="px-3 py-1.5">
                    <div className="font-medium text-slate-900">{m.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {[m.brandName, m.strength, m.dosageForm, m.scheduleClass]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </div>
                  </td>
                  <td className="px-3 py-1.5 text-slate-600">
                    <div>{m.genericSalt ?? '—'}</div>
                    <div className="text-[11px] text-slate-400">
                      {[m.manufacturer, m.category].filter(Boolean).join(' · ') || '—'}
                    </div>
                  </td>
                  <td className="px-3 py-1.5 text-slate-600">
                    <div>{m.packing ?? '—'}</div>
                    <div className="text-[11px] text-slate-500">
                      1 {m.sellingUnit} = {m.conversionFactor} {m.baseUnit}s
                    </div>
                  </td>
                  <td className="px-3 py-1.5 text-slate-600">
                    <span className="font-mono">{m.hsn ?? '—'}</span> · {Number(m.gstRate)}%
                  </td>
                  <td className="px-3 py-1.5 text-right">
                    <div className="font-semibold text-slate-900">
                      {formatINR(Number(m.mrp))}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Sell: {formatINR(Number(m.defaultSellingPrice))}
                    </div>
                  </td>
                  <td className="px-3 py-1.5">
                    {m.isActive ? (
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-medium text-emerald-800">
                        Active
                      </span>
                    ) : (
                      <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                        Inactive
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setViewingMedicine(m)}
                        title="View medicine details"
                        className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                      >
                        <Eye className="h-3 w-3" />
                      </button>
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setNotice(null);
                              setEditingMedicine(m);
                            }}
                            title="Edit medicine"
                            className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                          >
                            <Edit3 className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={toggleStatusMutation.isPending}
                            onClick={() => toggleStatusMutation.mutate(m)}
                            title={m.isActive ? 'Deactivate medicine' : 'Reactivate medicine'}
                            className={`rounded border p-1 ${
                              m.isActive
                                ? 'border-rose-200 text-rose-600 hover:bg-rose-50'
                                : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'
                            }`}
                          >
                            <Power className="h-3 w-3" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
            </tbody>
          </table>
        </div>
        <PaginationControls
          {...toPaginationControlsProps(medicinesRes, medicinesPage.setPage)}
        />
      </div>

      {(isCreateOpen || editingMedicine) && (
        <MedicineFormModal
          medicine={editingMedicine}
          onClose={() => {
            setIsCreateOpen(false);
            setEditingMedicine(null);
          }}
          onSaved={(msg) => setNotice(msg)}
        />
      )}

      {isImportOpen && (
        <MedicineImportModal
          onClose={() => setIsImportOpen(false)}
          onImported={(msg) => setNotice(msg)}
        />
      )}

      {viewingMedicine && (
        <MedicineDetailDrawer
          medicine={viewingMedicine}
          canEdit={canEdit}
          onClose={() => setViewingMedicine(null)}
          onEdit={(med) => {
            setViewingMedicine(null);
            setEditingMedicine(med);
          }}
          onToggleActive={(med) => toggleStatusMutation.mutate(med)}
        />
      )}
    </div>
  );
}
