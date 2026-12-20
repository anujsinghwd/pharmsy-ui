import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { Download, History, Printer, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import { formatINR, formatShortDate } from '../../lib/format';
import type { PharmacyProfile, SaleInvoice, UserActivityLog } from '../../types/pharmacy';
import { AppLoader } from '../common/AppLoader';

interface SaleInvoiceDrawerProps {
  saleId: string;
  onClose: () => void;
}

function downloadInvoiceCsv(sale: SaleInvoice) {
  const headers = [
    'Invoice #',
    'Date',
    'Customer',
    'Medicine',
    'HSN',
    'Batch',
    'Expiry',
    'Qty',
    'Unit',
    'Base Units',
    'Rate/Base',
    'Disc %',
    'GST %',
    'GST Amt',
    'Line Total',
  ];

  const rows = sale.items.map((item) => [
    sale.invoiceNumber,
    new Date(sale.invoiceDate).toISOString().slice(0, 10),
    sale.customer.name,
    item.medicine.name,
    item.medicine.hsn ?? '',
    item.batch.batchNumber,
    new Date(item.batch.expiryDate).toISOString().slice(0, 10),
    String(item.soldQty),
    item.soldUnitName,
    String(item.baseUnitsSold),
    String(Number(item.unitPrice).toFixed(2)),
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
  link.download = `invoice-${sale.invoiceNumber}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function SaleInvoiceDrawer({ saleId, onClose }: SaleInvoiceDrawerProps) {
  const { user } = useAuth();
  const canViewAudit = user?.role === 'OWNER' || user?.role === 'PHARMACIST';

  const { data: sale, isLoading } = useQuery({
    queryKey: ['sale-detail', saleId],
    queryFn: () => apiFetch<SaleInvoice>(`/sales/${saleId}`),
  });

  const { data: pharmacy } = useQuery({
    queryKey: ['pharmacy-profile'],
    queryFn: () => apiFetch<PharmacyProfile>('/pharmacy/profile'),
  });

  const { data: auditLogs = [] } = useQuery({
    queryKey: ['sale-audit', saleId],
    queryFn: () =>
      apiFetch<UserActivityLog[]>(
        `/audit?entityType=SaleInvoice&entityId=${encodeURIComponent(saleId)}`,
      ),
    enabled: canViewAudit,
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
              Sales Invoice {sale ? `— ${sale.invoiceNumber}` : ''}
            </h2>
            {sale && (
              <p className="text-xs text-slate-500">
                {sale.customer.name} · {new Date(sale.invoiceDate).toLocaleString('en-IN')}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {sale && (
              <>
                <button
                  type="button"
                  onClick={() => downloadInvoiceCsv(sale)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print Invoice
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

        {isLoading || !sale ? (
          <div className="flex flex-1 items-center justify-center p-8">
            <AppLoader label="Loading invoice..." />
          </div>
        ) : (
          <div className="print-modal-body flex-1 overflow-y-auto p-6 space-y-6">
            <div className="flex flex-wrap justify-between gap-4 border-b border-slate-200 pb-4 text-xs">
              <div>
                <div className="text-base font-bold text-slate-900">
                  {pharmacy?.name ?? 'Pharmacy'}
                </div>
                {pharmacy && (
                  <div className="text-slate-600 space-y-0.5 mt-1">
                    <div>
                      {pharmacy.address}
                      {pharmacy.city ? `, ${pharmacy.city}` : ''}
                      {pharmacy.pincode ? ` - ${pharmacy.pincode}` : ''}
                    </div>
                    <div>
                      Ph: {pharmacy.phone}
                      {pharmacy.gstin ? ` · GSTIN: ${pharmacy.gstin}` : ''}
                    </div>
                    {pharmacy.dlNumber && <div>DL No: {pharmacy.dlNumber}</div>}
                  </div>
                )}
              </div>

              <div className="text-right space-y-0.5">
                <div className="font-mono text-sm font-bold text-slate-900">
                  {sale.invoiceNumber}
                </div>
                <div className="text-slate-600">
                  {new Date(sale.invoiceDate).toLocaleString('en-IN')}
                </div>
                <div className="text-slate-700 font-medium">
                  Bill To: {sale.customer.name}
                </div>
                {sale.customer.phone && (
                  <div className="text-slate-500">Ph: {sale.customer.phone}</div>
                )}
                {sale.status === 'CANCELLED' && (
                  <span className="inline-block rounded bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800">
                    CANCELLED
                  </span>
                )}
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <div className="md:hidden divide-y divide-slate-100 print:hidden">
                {sale.items.map((item) => (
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
                        Qty: {item.soldQty} {item.soldUnitName} ({item.baseUnitsSold}{' '}
                        {item.medicine.baseUnit}s)
                      </span>
                      <span>
                        Disc {Number(item.discountPct)}% · GST {Number(item.gstRate)}% (
                        {formatINR(Number(item.gstAmount))})
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <table className="hidden md:table print:table w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">Medicine (HSN)</th>
                    <th className="px-3 py-2.5">Batch / Exp</th>
                    <th className="px-3 py-2.5 text-right">Qty</th>
                    <th className="px-3 py-2.5 text-right">Disc %</th>
                    <th className="px-3 py-2.5 text-right">GST</th>
                    <th className="px-3 py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sale.items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-slate-900">{item.medicine.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {item.medicine.code}
                          {item.medicine.hsn ? ` · HSN ${item.medicine.hsn}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-mono">{item.batch.batchNumber}</div>
                        <div className="text-slate-500">
                          Exp {formatShortDate(item.batch.expiryDate)}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {item.soldQty} {item.soldUnitName}
                        <div className="text-[11px] text-slate-400">
                          ({item.baseUnitsSold} {item.medicine.baseUnit}s)
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right">{Number(item.discountPct)}%</td>
                      <td className="px-3 py-2.5 text-right">
                        {Number(item.gstRate)}% ({formatINR(Number(item.gstAmount))})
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
                <span>{formatINR(Number(sale.subtotal))}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Item Discounts</span>
                <span>-{formatINR(Number(sale.itemDiscountTotal))}</span>
              </div>
              {Number(sale.customerDiscountAmount) > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Customer Discount</span>
                  <span>-{formatINR(Number(sale.customerDiscountAmount))}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Total GST</span>
                <span>{formatINR(Number(sale.gstAmount))}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                <span>Grand Total</span>
                <span>{formatINR(Number(sale.totalAmount))}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Paid ({sale.paymentStatus})</span>
                <span>{formatINR(Number(sale.paidAmount))}</span>
              </div>
              {Number(sale.balanceDue) > 0 && (
                <div className="flex justify-between font-semibold text-amber-700">
                  <span>Balance Due</span>
                  <span>{formatINR(Number(sale.balanceDue))}</span>
                </div>
              )}
            </div>

            {sale.cancellationReason && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                <strong>Cancellation Reason:</strong> {sale.cancellationReason}
              </div>
            )}

            {canViewAudit && auditLogs.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5 print:hidden">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                  <History className="h-3.5 w-3.5 text-teal-700" />
                  <span>Invoice Audit Trail ({auditLogs.length})</span>
                </div>
                <div className="space-y-2">
                  {auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold text-slate-800">
                          {log.action}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {log.performedBy.fullName} ·{' '}
                          {new Date(log.createdAt).toLocaleString('en-IN')}
                        </span>
                      </div>
                      {log.reason && (
                        <div className="mt-1 text-amber-900">
                          <strong>Reason:</strong> {log.reason}
                        </div>
                      )}
                      {Boolean(log.oldValues || log.newValues) && (
                        <div className="mt-1 text-[11px] text-slate-500">
                          {log.oldValues ? `Before: ${JSON.stringify(log.oldValues)} ` : ''}
                          {log.newValues ? `After: ${JSON.stringify(log.newValues)}` : ''}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {pharmacy?.invoiceFooterNote && (
              <div className="border-t border-slate-100 pt-3 text-center text-xs text-slate-500">
                {pharmacy.invoiceFooterNote}
              </div>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
