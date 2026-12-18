import { useQuery } from '@tanstack/react-query';
import { Edit3, Power, X } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatINR, formatShortDate } from '../../lib/format';
import type { Medicine } from '../../types/pharmacy';
import { AppLoader } from '../common/AppLoader';

interface MedicineDetailDrawerProps {
  medicineId: string;
  canEdit: boolean;
  onClose: () => void;
  onEdit: (medicine: Medicine) => void;
  onToggleActive: (medicine: Medicine) => void;
}

export function MedicineDetailDrawer({
  medicineId,
  canEdit,
  onClose,
  onEdit,
  onToggleActive,
}: MedicineDetailDrawerProps) {
  const { data: med, isLoading } = useQuery({
    queryKey: ['medicine-detail', medicineId],
    queryFn: () => apiFetch<Medicine>(`/medicines/${medicineId}`),
  });

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40">
      <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-xl pt-safe pb-safe">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 sm:px-6 py-3 sm:py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {med?.name ?? 'Medicine Details'}
            </h2>
            {med && (
              <p className="text-xs text-slate-500">
                Code: <span className="font-mono">{med.code}</span> ·{' '}
                {med.isActive ? 'Active' : 'Inactive'}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {isLoading || !med ? (
            <div className="flex justify-center py-12">
              <AppLoader label="Loading medicine details..." />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <DetailItem label="Brand Name" value={med.brandName} />
                <DetailItem label="Generic Salt" value={med.genericSalt} />
                <DetailItem label="Strength" value={med.strength} />
                <DetailItem label="Dosage Form" value={med.dosageForm} />
                <DetailItem label="Manufacturer" value={med.manufacturer} />
                <DetailItem label="Category" value={med.category} />
                <DetailItem label="Packing" value={med.packing} />
                <DetailItem label="Schedule" value={med.scheduleClass} />
                <DetailItem
                  label="Unit Conversion"
                  value={`1 ${med.sellingUnit} = ${med.conversionFactor} ${med.baseUnit}s`}
                />
                <DetailItem
                  label="Min Stock Alert"
                  value={`${med.minStockLevel} ${med.baseUnit}s`}
                />
                <DetailItem label="HSN / GST" value={`${med.hsn ?? '—'} · ${Number(med.gstRate)}%`} />
                <DetailItem label="Barcode" value={med.barcode} mono />
                <DetailItem label="MRP" value={formatINR(Number(med.mrp))} />
                <DetailItem
                  label="Purchase / Selling"
                  value={`${formatINR(Number(med.defaultPurchasePrice))} / ${formatINR(Number(med.defaultSellingPrice))}`}
                />
              </div>

              <div className="border-t border-slate-200 pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-3">
                  Batches ({med.batches?.length ?? 0})
                </h3>
                {!med.batches || med.batches.length === 0 ? (
                  <p className="text-xs text-slate-400">No batches recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {med.batches.map((b) => (
                      <div
                        key={b.id}
                        className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs"
                      >
                        <div>
                          <div className="font-mono font-semibold text-slate-900">
                            {b.batchNumber}
                          </div>
                          <div className="text-slate-500">
                            Exp: {formatShortDate(b.expiryDate)} · MRP {formatINR(Number(b.mrp))}
                          </div>
                        </div>
                        <div className="text-right font-semibold text-slate-900">
                          {b.availableQtyBaseUnits} {med.baseUnit}s
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {med && canEdit && (
          <div className="flex items-center justify-between border-t border-slate-200 px-6 py-4">
            <button
              type="button"
              onClick={() => onToggleActive(med)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                med.isActive
                  ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                  : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
              }`}
            >
              <Power className="h-3.5 w-3.5" />
              {med.isActive ? 'Deactivate' : 'Reactivate'}
            </button>
            <button
              type="button"
              onClick={() => onEdit(med)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit Medicine
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function DetailItem({
  label,
  value,
  mono = false,
}: {
  label: string;
  value?: string | null;
  mono?: boolean;
}) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className={`mt-0.5 font-medium text-slate-900 ${mono ? 'font-mono' : ''}`}>
        {value && value.trim() !== '' ? value : '—'}
      </div>
    </div>
  );
}
