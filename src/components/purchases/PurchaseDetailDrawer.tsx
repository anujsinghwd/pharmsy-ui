import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { Download, Edit3, Printer, X } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatINR, formatShortDate, formatUnitStock } from '../../lib/format';
import type { PurchaseInvoice } from '../../types/pharmacy';
import { AppLoader } from '../common/AppLoader';

interface PurchaseDetailDrawerProps {
  purchaseId: string;
  canEdit: boolean;
  onClose: () => void;
  onEdit: (purchase: PurchaseInvoice) => void;
}

function downloadPurchaseCsv(purchase: PurchaseInvoice) {
  const headers = [
    'Invoice #',
    'Invoice Date',
    'Supplier',
    'Medicine Code',
    'Medicine Name',
    'Batch',
    'Expiry',
    'Purchased (Base Units)',
    'Free (Base Units)',
    'Buy Price',
    'MRP',
    'Disc %',
    'GST %',
    'GST Amount',
    'Line Total',
  ];

  const rows = purchase.items.map((item) => [
    purchase.supplierInvoiceNumber,
    new Date(purchase.invoiceDate).toISOString().slice(0, 10),
    purchase.supplier.name,
    item.medicine.code,
    item.medicine.name,
    item.batch.batchNumber,
    new Date(item.batch.expiryDate).toISOString().slice(0, 10),
    String(item.qtyBaseUnits),
    String(item.freeQtyBaseUnits),
    String(Number(item.purchasePrice).toFixed(2)),
    String(Number(item.mrp).toFixed(2)),
    String(Number(item.discountPct)),
    String(Number(item.gstRate)),
    String(Number(item.gstAmount).toFixed(2)),
    String(Number(item.lineTotal).toFixed(2)),
  ]);

  const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
  const csv = [headers, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `purchase-${purchase.supplierInvoiceNumber}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function PurchaseDetailDrawer({
  purchaseId,
  canEdit,
  onClose,
  onEdit,
}: PurchaseDetailDrawerProps) {
  const { data: purchase, isLoading } = useQuery({
    queryKey: ['purchase-detail', purchaseId],
    queryFn: () => apiFetch<PurchaseInvoice>(`/purchases/${purchaseId}`),
  });

  useEffect(() => {
    document.body.classList.add('print-modal-active');
    return () => {
      document.body.classList.remove('print-modal-active');
    };
  }, []);

  return createPortal(
    <div className="print-modal-overlay fixed inset-0 z-40 flex justify-end bg-slate-900/40 lg:backdrop-blur-[4px]">
      <div className="print-modal-panel flex h-full w-full max-w-3xl flex-col bg-white shadow-xl pt-safe pb-safe">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 sm:px-6 py-3 sm:py-4 print:hidden">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Purchase Record {purchase ? `— ${purchase.supplierInvoiceNumber}` : ''}
            </h2>
            {purchase && (
              <p className="text-xs text-slate-500">
                {purchase.supplier.name} · {formatShortDate(purchase.invoiceDate)}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {purchase && (
              <>
                <button
                  type="button"
                  onClick={() => downloadPurchaseCsv(purchase)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {isLoading || !purchase ? (
          <div className="flex flex-1 items-center justify-center p-8">
            <AppLoader label="Loading purchase record..." />
          </div>
        ) : (
          <div className="print-modal-body flex-1 overflow-y-auto p-6 space-y-6">
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-2">
              <div>
                <div className="text-slate-500">Supplier</div>
                <div className="mt-0.5 text-sm font-bold text-slate-900">
                  {purchase.supplier.name}
                </div>
                <div className="text-slate-600">
                  {purchase.supplier.phone ?? ''}
                  {purchase.supplier.gstin ? ` · GSTIN ${purchase.supplier.gstin}` : ''}
                </div>
                {purchase.supplier.address && (
                  <div className="text-slate-500">{purchase.supplier.address}</div>
                )}
              </div>

              <div className="sm:text-right space-y-0.5">
                <div className="text-slate-500">Supplier Invoice #</div>
                <div className="font-mono text-sm font-bold text-slate-900">
                  {purchase.supplierInvoiceNumber}
                </div>
                <div className="text-slate-600">
                  Date: {formatShortDate(purchase.invoiceDate)}
                </div>
                <div className="text-slate-600">Status: {purchase.paymentStatus}</div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <div className="md:hidden divide-y divide-slate-100 print:hidden">
                {purchase.items.map((item) => (
                  <div key={item.id} className="p-3 space-y-1 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900">{item.medicine.name}</div>
                        <div className="text-[11px] text-slate-500">
                          Batch <span className="font-mono">{item.batch.batchNumber}</span> · Exp{' '}
                          {formatShortDate(item.batch.expiryDate)}
                        </div>
                      </div>
                      <div className="font-bold tabular-nums text-slate-900 shrink-0">
                        {formatINR(Number(item.lineTotal))}
                      </div>
                    </div>
                    <div className="flex flex-wrap justify-between gap-2 text-[11px] text-slate-600 tabular-nums">
                      <span>
                        {formatUnitStock(
                          item.qtyBaseUnits,
                          item.medicine.conversionFactor,
                          item.medicine.sellingUnit,
                          item.medicine.baseUnit,
                        )}
                        {item.freeQtyBaseUnits > 0
                          ? ` (+${item.freeQtyBaseUnits} ${item.medicine.baseUnit}s free)`
                          : ''}
                      </span>
                      <span>
                        Buy {formatINR(Number(item.purchasePrice))} · GST {Number(item.gstRate)}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <table className="hidden md:table print:table w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">Medicine</th>
                    <th className="px-3 py-2.5">Batch / Exp</th>
                    <th className="px-3 py-2.5 text-right">Qty + Free</th>
                    <th className="px-3 py-2.5 text-right">Buy / MRP</th>
                    <th className="px-3 py-2.5 text-right">GST</th>
                    <th className="px-3 py-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {purchase.items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-slate-900">{item.medicine.name}</div>
                        <div className="font-mono text-[11px] text-slate-400">
                          {item.medicine.code}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-mono">{item.batch.batchNumber}</div>
                        <div className="text-slate-500">
                          Exp {formatShortDate(item.batch.expiryDate)}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div>
                          {formatUnitStock(
                            item.qtyBaseUnits,
                            item.medicine.conversionFactor,
                            item.medicine.sellingUnit,
                            item.medicine.baseUnit,
                          )}
                        </div>
                        {item.freeQtyBaseUnits > 0 && (
                          <div className="text-teal-700">
                            + {item.freeQtyBaseUnits} {item.medicine.baseUnit}s free
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div>{formatINR(Number(item.purchasePrice))}</div>
                        <div className="text-slate-400">
                          MRP {formatINR(Number(item.mrp))}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div>{Number(item.gstRate)}%</div>
                        <div className="text-slate-400">
                          {formatINR(Number(item.gstAmount))}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                        {formatINR(Number(item.lineTotal))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="ml-auto max-w-xs space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{formatINR(Number(purchase.subtotal))}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Discount</span>
                <span>-{formatINR(Number(purchase.discountAmount))}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Total GST</span>
                <span>{formatINR(Number(purchase.gstAmount))}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                <span>Total Payable</span>
                <span>{formatINR(Number(purchase.totalAmount))}</span>
              </div>
            </div>

            {purchase.notes && (
              <div className="text-xs text-slate-500">
                <strong>Notes:</strong> {purchase.notes}
              </div>
            )}
          </div>
        )}

        {purchase && canEdit && (
          <div className="flex justify-end border-t border-slate-200 px-6 py-4 print:hidden">
            <button
              type="button"
              onClick={() => onEdit(purchase)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Modify Purchase Invoice
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
