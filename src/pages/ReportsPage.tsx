import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Printer } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { downloadExcelCsv } from '../lib/export';
import { formatINR, formatShortDate, formatUnitStock } from '../lib/format';
import { PaginationControls } from '../components/common/PaginationControls';
import {
  toPaginationControlsProps,
  useServerPagination,
} from '../hooks/usePagination';
import type {
  BatchWithMedicine,
  Customer,
  Medicine,
  MedicineStockSummary,
  PaginatedResponse,
  PaginationMeta,
  PurchaseInvoice,
  SaleInvoice,
  StockMovementRecord,
  Supplier,
} from '../types/pharmacy';

type ReportKey =
  | 'daily-sales'
  | 'datewise-sales'
  | 'purchases'
  | 'current-stock'
  | 'batch-stock'
  | 'near-expiry'
  | 'expired-stock'
  | 'stock-movements'
  | 'customer-outstanding'
  | 'supplier-outstanding'
  | 'daily-cash';

const REPORTS: Array<{ id: ReportKey; label: string }> = [
  { id: 'daily-sales', label: 'Daily Sales Report' },
  { id: 'datewise-sales', label: 'Date-wise Sales Report' },
  { id: 'purchases', label: 'Purchase Report' },
  { id: 'current-stock', label: 'Current Stock Report' },
  { id: 'batch-stock', label: 'Batch-wise Stock Report' },
  { id: 'near-expiry', label: 'Near-Expiry Report' },
  { id: 'expired-stock', label: 'Expired Stock Report' },
  { id: 'stock-movements', label: 'Stock Movement Report' },
  { id: 'customer-outstanding', label: 'Customer Outstanding Report' },
  { id: 'supplier-outstanding', label: 'Supplier Outstanding Report' },
  { id: 'daily-cash', label: 'Daily Cash & Payment Summary' },
];

interface SalesReportResponse {
  invoices: SaleInvoice[];
  dateSummary: Array<{
    date: string;
    invoiceCount: number;
    subtotal: number;
    gstAmount: number;
    totalAmount: number;
    paidAmount: number;
    balanceDue: number;
  }>;
  pagination?: PaginationMeta;
}

interface CashReportResponse {
  from: string;
  to: string;
  totals: {
    salesTotal: number;
    salesCount: number;
    creditDue: number;
    cashReceived: number;
    upiReceived: number;
    cardReceived: number;
    bankReceived: number;
    refundsTotal: number;
    supplierCashPaid: number;
    supplierDigitalPaid: number;
  };
  payments: Array<{
    id: string;
    paymentDate: string;
    direction: string;
    mode: string;
    amount: number;
    referenceNumber?: string | null;
    customer?: { name: string } | null;
    supplier?: { name: string } | null;
  }>;
  pagination?: PaginationMeta;
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function thirtyDaysAgoISO(): string {
  return new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
}

export function ReportsPage() {
  const [selectedReport, setSelectedReport] = useState<ReportKey>('daily-sales');
  const [fromDate, setFromDate] = useState<string>(thirtyDaysAgoISO());
  const [toDate, setToDate] = useState<string>(todayISO());
  const [dailyDate, setDailyDate] = useState<string>(todayISO());
  const [medicineId, setMedicineId] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [supplierId, setSupplierId] = useState('');

  const { data: medicines = [] } = useQuery({
    queryKey: ['medicines', '', true],
    queryFn: () => apiFetch<Medicine[]>('/medicines?includeInactive=true'),
  });

  const { data: customers = [] } = useQuery({
    queryKey: ['customers', '', false],
    queryFn: () => apiFetch<Customer[]>('/customers'),
  });

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers', '', false],
    queryFn: () => apiFetch<Supplier[]>('/suppliers'),
  });

  const isSalesReport =
    selectedReport === 'daily-sales' || selectedReport === 'datewise-sales';
  const effectiveFrom =
    selectedReport === 'daily-sales' || selectedReport === 'daily-cash'
      ? dailyDate
      : fromDate;
  const effectiveTo =
    selectedReport === 'daily-sales' || selectedReport === 'daily-cash'
      ? dailyDate
      : toDate;

  const filterKey = `${selectedReport}|${fromDate}|${toDate}|${dailyDate}|${medicineId}|${customerId}|${supplierId}`;
  const reportPage = useServerPagination(filterKey);

  const { data: salesReport } = useQuery({
    queryKey: [
      'report-sales',
      selectedReport,
      effectiveFrom,
      effectiveTo,
      customerId,
      medicineId,
      reportPage.page,
    ],
    queryFn: () => {
      const p = new URLSearchParams({
        from: effectiveFrom,
        to: effectiveTo,
        mode: selectedReport === 'datewise-sales' ? 'datewise' : 'daily',
        page: String(reportPage.page),
        pageSize: String(reportPage.pageSize),
      });
      if (customerId) p.set('customerId', customerId);
      if (medicineId) p.set('medicineId', medicineId);
      return apiFetch<SalesReportResponse>(`/reports/sales?${p.toString()}`);
    },
    placeholderData: (prev) => prev,
    enabled: isSalesReport,
  });

  const { data: purchasesRes } = useQuery({
    queryKey: ['report-purchases', fromDate, toDate, supplierId, medicineId, reportPage.page],
    queryFn: () => {
      const p = new URLSearchParams({
        from: fromDate,
        to: toDate,
        page: String(reportPage.page),
        pageSize: String(reportPage.pageSize),
      });
      if (supplierId) p.set('supplierId', supplierId);
      if (medicineId) p.set('medicineId', medicineId);
      return apiFetch<PaginatedResponse<PurchaseInvoice>>(
        `/reports/purchases?${p.toString()}`,
      );
    },
    placeholderData: (prev) => prev,
    enabled: selectedReport === 'purchases',
  });

  const { data: stockRes } = useQuery({
    queryKey: ['report-stock', medicineId, reportPage.page],
    queryFn: () => {
      const p = new URLSearchParams({
        page: String(reportPage.page),
        pageSize: String(reportPage.pageSize),
      });
      if (medicineId) p.set('medicineId', medicineId);
      return apiFetch<PaginatedResponse<MedicineStockSummary>>(
        `/reports/stock?${p.toString()}`,
      );
    },
    placeholderData: (prev) => prev,
    enabled: selectedReport === 'current-stock',
  });

  const batchFilter =
    selectedReport === 'near-expiry'
      ? 'near-expiry'
      : selectedReport === 'expired-stock'
        ? 'expired'
        : 'all';

  const { data: batchRes } = useQuery({
    queryKey: ['report-batches', batchFilter, medicineId, reportPage.page],
    queryFn: () => {
      const p = new URLSearchParams({
        filter: batchFilter,
        page: String(reportPage.page),
        pageSize: String(reportPage.pageSize),
      });
      if (medicineId) p.set('medicineId', medicineId);
      return apiFetch<PaginatedResponse<BatchWithMedicine>>(
        `/reports/batches?${p.toString()}`,
      );
    },
    placeholderData: (prev) => prev,
    enabled:
      selectedReport === 'batch-stock' ||
      selectedReport === 'near-expiry' ||
      selectedReport === 'expired-stock',
  });

  const { data: movementRes } = useQuery({
    queryKey: ['report-movements', fromDate, toDate, medicineId, reportPage.page],
    queryFn: () => {
      const p = new URLSearchParams({
        from: fromDate,
        to: toDate,
        page: String(reportPage.page),
        pageSize: String(reportPage.pageSize),
      });
      if (medicineId) p.set('medicineId', medicineId);
      return apiFetch<PaginatedResponse<StockMovementRecord>>(
        `/reports/movements?${p.toString()}`,
      );
    },
    placeholderData: (prev) => prev,
    enabled: selectedReport === 'stock-movements',
  });

  const { data: outstandingReport } = useQuery({
    queryKey: ['report-outstanding', selectedReport, customerId, supplierId, reportPage.page],
    queryFn: () => {
      const p = new URLSearchParams({
        partyType: selectedReport === 'supplier-outstanding' ? 'supplier' : 'customer',
        page: String(reportPage.page),
        pageSize: String(reportPage.pageSize),
      });
      if (customerId) p.set('customerId', customerId);
      if (supplierId) p.set('supplierId', supplierId);
      return apiFetch<{
        customers: Customer[];
        suppliers: Supplier[];
        pagination?: PaginationMeta;
      }>(`/reports/outstanding?${p.toString()}`);
    },
    placeholderData: (prev) => prev,
    enabled:
      selectedReport === 'customer-outstanding' ||
      selectedReport === 'supplier-outstanding',
  });

  const { data: cashReport } = useQuery({
    queryKey: ['report-cash', dailyDate, reportPage.page],
    queryFn: () =>
      apiFetch<CashReportResponse>(
        `/reports/cash?from=${dailyDate}&to=${dailyDate}&page=${reportPage.page}&pageSize=${reportPage.pageSize}`,
      ),
    placeholderData: (prev) => prev,
    enabled: selectedReport === 'daily-cash',
  });

  const purchasesReport = purchasesRes?.items ?? [];
  const stockReport = stockRes?.items ?? [];
  const batchReport = batchRes?.items ?? [];
  const movementReport = movementRes?.items ?? [];

  const activeMeta: PaginationMeta | undefined =
    selectedReport === 'daily-sales' || selectedReport === 'datewise-sales'
      ? salesReport?.pagination
      : selectedReport === 'purchases'
        ? purchasesRes
        : selectedReport === 'current-stock'
          ? stockRes
          : selectedReport === 'batch-stock' ||
              selectedReport === 'near-expiry' ||
              selectedReport === 'expired-stock'
            ? batchRes
            : selectedReport === 'stock-movements'
              ? movementRes
              : selectedReport === 'customer-outstanding' ||
                  selectedReport === 'supplier-outstanding'
                ? outstandingReport?.pagination
                : cashReport?.pagination;

  const showDateRange =
    selectedReport === 'datewise-sales' ||
    selectedReport === 'purchases' ||
    selectedReport === 'stock-movements';
  const showSingleDate =
    selectedReport === 'daily-sales' || selectedReport === 'daily-cash';
  const showMedicineFilter =
    selectedReport === 'daily-sales' ||
    selectedReport === 'datewise-sales' ||
    selectedReport === 'purchases' ||
    selectedReport === 'current-stock' ||
    selectedReport === 'batch-stock' ||
    selectedReport === 'near-expiry' ||
    selectedReport === 'expired-stock' ||
    selectedReport === 'stock-movements';
  const showCustomerFilter =
    selectedReport === 'daily-sales' ||
    selectedReport === 'datewise-sales' ||
    selectedReport === 'customer-outstanding';
  const showSupplierFilter =
    selectedReport === 'purchases' || selectedReport === 'supplier-outstanding';

  const activeTitle = useMemo(
    () => REPORTS.find((r) => r.id === selectedReport)?.label ?? 'Report',
    [selectedReport],
  );

  async function handleExportExcel() {
    if (selectedReport === 'daily-sales') {
      const p = new URLSearchParams({ from: effectiveFrom, to: effectiveTo });
      if (customerId) p.set('customerId', customerId);
      if (medicineId) p.set('medicineId', medicineId);
      const full = await apiFetch<SalesReportResponse>(`/reports/sales?${p.toString()}`);
      downloadExcelCsv(
        `daily-sales-${dailyDate}.csv`,
        ['Invoice #', 'Date', 'Customer', 'Status', 'Subtotal', 'GST', 'Total', 'Paid', 'Due'],
        full.invoices.map((s) => [
          s.invoiceNumber,
          formatShortDate(s.invoiceDate),
          s.customer.name,
          s.status,
          Number(s.subtotal).toFixed(2),
          Number(s.gstAmount).toFixed(2),
          Number(s.totalAmount).toFixed(2),
          Number(s.paidAmount).toFixed(2),
          Number(s.balanceDue).toFixed(2),
        ]),
      );
      return;
    }

    if (selectedReport === 'datewise-sales') {
      const p = new URLSearchParams({ from: effectiveFrom, to: effectiveTo });
      if (customerId) p.set('customerId', customerId);
      if (medicineId) p.set('medicineId', medicineId);
      const full = await apiFetch<SalesReportResponse>(`/reports/sales?${p.toString()}`);
      downloadExcelCsv(
        `datewise-sales-${fromDate}-to-${toDate}.csv`,
        ['Date', 'Invoices', 'Subtotal', 'GST', 'Total Sales', 'Paid', 'Balance Due'],
        full.dateSummary.map((d) => [
          d.date,
          d.invoiceCount,
          d.subtotal.toFixed(2),
          d.gstAmount.toFixed(2),
          d.totalAmount.toFixed(2),
          d.paidAmount.toFixed(2),
          d.balanceDue.toFixed(2),
        ]),
      );
      return;
    }

    if (selectedReport === 'purchases') {
      const p = new URLSearchParams({ from: fromDate, to: toDate });
      if (supplierId) p.set('supplierId', supplierId);
      if (medicineId) p.set('medicineId', medicineId);
      const full = await apiFetch<PurchaseInvoice[]>(`/reports/purchases?${p.toString()}`);
      downloadExcelCsv(
        `purchases-${fromDate}-to-${toDate}.csv`,
        ['Invoice #', 'Date', 'Supplier', 'Subtotal', 'Discount', 'GST', 'Total', 'Paid', 'Status'],
        full.map((inv) => [
          inv.supplierInvoiceNumber,
          formatShortDate(inv.invoiceDate),
          inv.supplier.name,
          Number(inv.subtotal).toFixed(2),
          Number(inv.discountAmount).toFixed(2),
          Number(inv.gstAmount).toFixed(2),
          Number(inv.totalAmount).toFixed(2),
          Number(inv.paidAmount).toFixed(2),
          inv.paymentStatus,
        ]),
      );
      return;
    }

    if (selectedReport === 'current-stock') {
      const qs = medicineId ? `?medicineId=${medicineId}` : '';
      const full = await apiFetch<MedicineStockSummary[]>(`/reports/stock${qs}`);
      downloadExcelCsv(
        `current-stock-${todayISO()}.csv`,
        ['Code', 'Medicine', 'Batches', 'Sellable Base Units', 'Min Stock', 'Stock Value', 'Low Stock'],
        full.map((m) => [
          m.code,
          m.name,
          m.batchCount,
          m.availableBaseUnits,
          m.minStockLevel,
          m.stockValue.toFixed(2),
          m.isLowStock ? 'YES' : 'NO',
        ]),
      );
      return;
    }

    if (
      selectedReport === 'batch-stock' ||
      selectedReport === 'near-expiry' ||
      selectedReport === 'expired-stock'
    ) {
      const p = new URLSearchParams({ filter: batchFilter });
      if (medicineId) p.set('medicineId', medicineId);
      const full = await apiFetch<BatchWithMedicine[]>(`/reports/batches?${p.toString()}`);
      downloadExcelCsv(
        `${selectedReport}-${todayISO()}.csv`,
        ['Code', 'Medicine', 'Batch #', 'Expiry Date', 'Available Base Units', 'Buy Price', 'MRP', 'Selling Price'],
        full.map((b) => [
          b.medicine.code,
          b.medicine.name,
          b.batchNumber,
          formatShortDate(b.expiryDate),
          b.availableQtyBaseUnits,
          Number(b.purchasePrice).toFixed(2),
          Number(b.mrp).toFixed(2),
          Number(b.sellingPrice).toFixed(2),
        ]),
      );
      return;
    }

    if (selectedReport === 'stock-movements') {
      const p = new URLSearchParams({ from: fromDate, to: toDate });
      if (medicineId) p.set('medicineId', medicineId);
      const full = await apiFetch<StockMovementRecord[]>(`/reports/movements?${p.toString()}`);
      downloadExcelCsv(
        `stock-movements-${fromDate}-to-${toDate}.csv`,
        ['Timestamp', 'Medicine', 'Batch', 'Type', 'Qty Change', 'Balance After', 'Reference', 'Reason', 'Employee'],
        full.map((mv) => [
          new Date(mv.createdAt).toLocaleString('en-IN'),
          mv.medicine.name,
          mv.batch.batchNumber,
          mv.movementType,
          mv.qtyChangeBaseUnits,
          mv.balanceAfterBaseUnits,
          mv.referenceId,
          mv.reason ?? '',
          mv.createdBy.fullName,
        ]),
      );
      return;
    }

    if (selectedReport === 'customer-outstanding') {
      const p = new URLSearchParams();
      if (customerId) p.set('customerId', customerId);
      const qs = p.toString();
      const full = await apiFetch<{ customers: Customer[]; suppliers: Supplier[] }>(
        `/reports/outstanding${qs ? `?${qs}` : ''}`,
      );
      downloadExcelCsv(
        `customer-outstanding-${todayISO()}.csv`,
        ['Customer', 'Phone', 'Credit Limit', 'Outstanding Balance'],
        full.customers.map((c) => [
          c.name,
          c.phone ?? '',
          Number(c.creditLimit).toFixed(2),
          Number(c.currentBalance).toFixed(2),
        ]),
      );
      return;
    }

    if (selectedReport === 'supplier-outstanding') {
      const p = new URLSearchParams();
      if (supplierId) p.set('supplierId', supplierId);
      const qs = p.toString();
      const full = await apiFetch<{ customers: Customer[]; suppliers: Supplier[] }>(
        `/reports/outstanding${qs ? `?${qs}` : ''}`,
      );
      downloadExcelCsv(
        `supplier-outstanding-${todayISO()}.csv`,
        ['Supplier', 'Phone', 'GSTIN', 'Payable Balance'],
        full.suppliers.map((s) => [
          s.name,
          s.phone,
          s.gstin ?? '',
          Number(s.currentBalance).toFixed(2),
        ]),
      );
      return;
    }

    if (selectedReport === 'daily-cash') {
      const full = await apiFetch<CashReportResponse>(
        `/reports/cash?from=${dailyDate}&to=${dailyDate}`,
      );
      downloadExcelCsv(
        `daily-cash-payment-summary-${dailyDate}.csv`,
        ['Date', 'Direction', 'Mode', 'Party', 'Reference', 'Amount'],
        full.payments.map((p) => [
          formatShortDate(p.paymentDate),
          p.direction,
          p.mode,
          p.customer?.name ?? p.supplier?.name ?? '',
          p.referenceNumber ?? '',
          Number(p.amount).toFixed(2),
        ]),
      );
    }
  }

  return (
    <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0 print:block">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 print:hidden">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Reports</h1>
          <p className="text-xs text-slate-500">
            Operational, stock, expiry, outstanding, and daily cash reports with Excel &amp; PDF export.
          </p>
        </div>

        <div className="flex w-full sm:w-auto gap-1.5">
          <button
            type="button"
            onClick={() => void handleExportExcel()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export Excel (.csv)
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </button>
        </div>
      </div>

      <div className="flex shrink-0 gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap print:hidden">
        {REPORTS.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => setSelectedReport(r.id)}
            className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              selectedReport === r.id
                ? 'bg-teal-700 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      <div className="flex shrink-0 flex-wrap items-end gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs print:hidden">
        {showSingleDate && (
          <div>
            <label className="block text-[11px] font-semibold text-slate-600">Date</label>
            <input
              type="date"
              value={dailyDate}
              onChange={(e) => setDailyDate(e.target.value)}
              className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
          </div>
        )}

        {showDateRange && (
          <>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600">From</label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600">To</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>
          </>
        )}

        {showMedicineFilter && (
          <div>
            <label className="block text-[11px] font-semibold text-slate-600">Medicine</label>
            <select
              value={medicineId}
              onChange={(e) => setMedicineId(e.target.value)}
              className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            >
              <option value="">All Medicines</option>
              {medicines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.code})
                </option>
              ))}
            </select>
          </div>
        )}

        {showCustomerFilter && (
          <div>
            <label className="block text-[11px] font-semibold text-slate-600">Customer</label>
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            >
              <option value="">All Customers</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {showSupplierFilter && (
          <div>
            <label className="block text-[11px] font-semibold text-slate-600">Supplier</label>
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            >
              <option value="">All Suppliers</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:flex-1 lg:min-h-0 print:overflow-visible">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-2">
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-800">{activeTitle}</h2>
          <span className="text-[11px] text-slate-500">
            {showSingleDate ? dailyDate : showDateRange ? `${fromDate} to ${toDate}` : todayISO()}
          </span>
        </div>

        <div className="overflow-auto lg:flex-1 lg:min-h-0 print:overflow-visible">
          {selectedReport === 'daily-sales' && (
            <>
              <div className="md:hidden divide-y divide-slate-100 print:hidden">
                {(salesReport?.invoices ?? []).length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-slate-400">
                    No sales on selected date.
                  </p>
                ) : (
                  salesReport!.invoices.map((s) => (
                    <div key={s.id} className="p-3 space-y-1 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-mono font-semibold text-slate-900">
                            {s.invoiceNumber}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {s.customer.name} · {new Date(s.invoiceDate).toLocaleTimeString('en-IN')}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-bold tabular-nums text-slate-900">
                            {formatINR(Number(s.totalAmount))}
                          </div>
                          <div className="text-[10px] font-medium text-slate-500">{s.status}</div>
                        </div>
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-600 tabular-nums">
                        <span>GST {formatINR(Number(s.gstAmount))}</span>
                        <span>
                          Paid {formatINR(Number(s.paidAmount))} · Due{' '}
                          {formatINR(Number(s.balanceDue))}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <table className="hidden md:table print:table w-full text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Invoice #</th>
                  <th className="px-3 py-2">Time</th>
                  <th className="px-3 py-2">Customer</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">GST</th>
                  <th className="px-3 py-2 text-right">Total</th>
                  <th className="px-3 py-2 text-right">Paid / Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(salesReport?.invoices ?? []).length === 0 ? (
                  <EmptyRow cols={7} text="No sales on selected date." />
                ) : (
                  salesReport!.invoices.map((s) => (
                    <tr key={s.id}>
                      <td className="px-3 py-1.5 font-mono font-semibold">{s.invoiceNumber}</td>
                      <td className="px-3 py-1.5 text-slate-500">
                        {new Date(s.invoiceDate).toLocaleTimeString('en-IN')}
                      </td>
                      <td className="px-3 py-1.5">{s.customer.name}</td>
                      <td className="px-3 py-1.5">{s.status}</td>
                      <td className="px-3 py-1.5 text-right">{formatINR(Number(s.gstAmount))}</td>
                      <td className="px-3 py-1.5 text-right font-semibold">
                        {formatINR(Number(s.totalAmount))}
                      </td>
                      <td className="px-3 py-1.5 text-right">
                        {formatINR(Number(s.paidAmount))} / {formatINR(Number(s.balanceDue))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            </>
          )}

          {selectedReport === 'datewise-sales' && (
            <>
              <div className="md:hidden divide-y divide-slate-100 print:hidden">
                {(salesReport?.dateSummary ?? []).length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-slate-400">
                    No sales in selected date range.
                  </p>
                ) : (
                  salesReport!.dateSummary.map((d) => (
                    <div key={d.date} className="p-3 space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {formatShortDate(d.date)} ({d.invoiceCount} inv)
                        </span>
                        <span className="font-bold tabular-nums text-slate-900">
                          {formatINR(d.totalAmount)}
                        </span>
                      </div>
                      <div className="flex flex-wrap justify-between gap-2 text-[11px] tabular-nums">
                        <span className="text-slate-600">
                          Sub {formatINR(d.subtotal)} · GST {formatINR(d.gstAmount)}
                        </span>
                        <span>
                          <span className="text-emerald-700">Paid {formatINR(d.paidAmount)}</span> ·{' '}
                          <span className="text-amber-700">Due {formatINR(d.balanceDue)}</span>
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <table className="hidden md:table print:table w-full text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2 text-right">Invoices</th>
                  <th className="px-3 py-2 text-right">Subtotal</th>
                  <th className="px-3 py-2 text-right">GST</th>
                  <th className="px-3 py-2 text-right">Total Sales</th>
                  <th className="px-3 py-2 text-right">Paid</th>
                  <th className="px-3 py-2 text-right">Balance Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(salesReport?.dateSummary ?? []).length === 0 ? (
                  <EmptyRow cols={7} text="No sales in selected date range." />
                ) : (
                  salesReport!.dateSummary.map((d) => (
                    <tr key={d.date}>
                      <td className="px-3 py-1.5 font-medium">{formatShortDate(d.date)}</td>
                      <td className="px-3 py-1.5 text-right">{d.invoiceCount}</td>
                      <td className="px-3 py-1.5 text-right">{formatINR(d.subtotal)}</td>
                      <td className="px-3 py-1.5 text-right">{formatINR(d.gstAmount)}</td>
                      <td className="px-3 py-1.5 text-right font-semibold">
                        {formatINR(d.totalAmount)}
                      </td>
                      <td className="px-3 py-1.5 text-right text-emerald-700">
                        {formatINR(d.paidAmount)}
                      </td>
                      <td className="px-3 py-1.5 text-right text-amber-700">
                        {formatINR(d.balanceDue)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            </>
          )}

          {selectedReport === 'purchases' && (
            <>
              <div className="md:hidden divide-y divide-slate-100 print:hidden">
                {purchasesReport.length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-slate-400">
                    No purchases in selected range.
                  </p>
                ) : (
                  purchasesReport.map((p) => (
                    <div key={p.id} className="p-3 space-y-1 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-mono font-semibold text-slate-900">
                            {p.supplierInvoiceNumber}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {p.supplier.name} · {formatShortDate(p.invoiceDate)}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-bold tabular-nums text-slate-900">
                            {formatINR(Number(p.totalAmount))}
                          </div>
                          <div className="text-[10px] font-medium text-slate-500">
                            {p.paymentStatus}
                          </div>
                        </div>
                      </div>
                      <div className="text-[11px] text-slate-600 tabular-nums">
                        GST {formatINR(Number(p.gstAmount))}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <table className="hidden md:table print:table w-full text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Invoice #</th>
                  <th className="px-3 py-2">Supplier</th>
                  <th className="px-3 py-2 text-right">GST</th>
                  <th className="px-3 py-2 text-right">Total</th>
                  <th className="px-3 py-2">Payment Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchasesReport.length === 0 ? (
                  <EmptyRow cols={6} text="No purchases in selected range." />
                ) : (
                  purchasesReport.map((p) => (
                    <tr key={p.id}>
                      <td className="px-3 py-1.5">{formatShortDate(p.invoiceDate)}</td>
                      <td className="px-3 py-1.5 font-mono font-semibold">
                        {p.supplierInvoiceNumber}
                      </td>
                      <td className="px-3 py-1.5">{p.supplier.name}</td>
                      <td className="px-3 py-1.5 text-right">{formatINR(Number(p.gstAmount))}</td>
                      <td className="px-3 py-1.5 text-right font-semibold">
                        {formatINR(Number(p.totalAmount))}
                      </td>
                      <td className="px-3 py-1.5">{p.paymentStatus}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            </>
          )}

          {selectedReport === 'current-stock' && (
            <>
              <div className="md:hidden divide-y divide-slate-100 print:hidden">
                {stockReport.length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-slate-400">
                    No stock records found.
                  </p>
                ) : (
                  stockReport.map((m) => (
                    <div key={m.id} className="p-3 space-y-1 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{m.name}</div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {m.code} · {m.batchCount} batches
                          </div>
                        </div>
                        <div className="text-right shrink-0 font-bold tabular-nums text-slate-900">
                          {formatINR(m.stockValue)}
                        </div>
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-600">
                        <span className="font-semibold text-slate-800">
                          {formatUnitStock(
                            m.availableBaseUnits,
                            m.conversionFactor,
                            m.sellingUnit,
                            m.baseUnit,
                          )}
                        </span>
                        <span>
                          Min {m.minStockLevel} {m.baseUnit}s
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <table className="hidden md:table print:table w-full text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">Medicine</th>
                  <th className="px-3 py-2 text-right">Batches</th>
                  <th className="px-3 py-2 text-right">Sellable Stock</th>
                  <th className="px-3 py-2 text-right">Min Stock</th>
                  <th className="px-3 py-2 text-right">Stock Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stockReport.length === 0 ? (
                  <EmptyRow cols={6} text="No stock records found." />
                ) : (
                  stockReport.map((m) => (
                    <tr key={m.id}>
                      <td className="px-3 py-1.5 font-mono">{m.code}</td>
                      <td className="px-3 py-1.5 font-medium">{m.name}</td>
                      <td className="px-3 py-1.5 text-right">{m.batchCount}</td>
                      <td className="px-3 py-1.5 text-right font-semibold">
                        {formatUnitStock(
                          m.availableBaseUnits,
                          m.conversionFactor,
                          m.sellingUnit,
                          m.baseUnit,
                        )}
                      </td>
                      <td className="px-3 py-1.5 text-right">
                        {m.minStockLevel} {m.baseUnit}s
                      </td>
                      <td className="px-3 py-1.5 text-right font-semibold">
                        {formatINR(m.stockValue)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            </>
          )}

          {(selectedReport === 'batch-stock' ||
            selectedReport === 'near-expiry' ||
            selectedReport === 'expired-stock') && (
            <>
              <div className="md:hidden divide-y divide-slate-100 print:hidden">
                {batchReport.length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-slate-400">
                    No matching batches.
                  </p>
                ) : (
                  batchReport.map((b) => (
                    <div key={b.id} className="p-3 space-y-1 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            {b.medicine.name}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Batch <span className="font-mono">{b.batchNumber}</span> · Exp{' '}
                            {formatShortDate(b.expiryDate)}
                          </div>
                        </div>
                        <div className="text-right shrink-0 font-semibold text-slate-900">
                          {formatUnitStock(
                            b.availableQtyBaseUnits,
                            b.medicine.conversionFactor,
                            b.medicine.sellingUnit,
                            b.medicine.baseUnit,
                          )}
                        </div>
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-600 tabular-nums">
                        <span>Buy {formatINR(Number(b.purchasePrice))}</span>
                        <span className="font-semibold">MRP {formatINR(Number(b.mrp))}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <table className="hidden md:table print:table w-full text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Medicine</th>
                  <th className="px-3 py-2">Batch #</th>
                  <th className="px-3 py-2">Expiry Date</th>
                  <th className="px-3 py-2 text-right">Available Qty</th>
                  <th className="px-3 py-2 text-right">Buy Price</th>
                  <th className="px-3 py-2 text-right">MRP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batchReport.length === 0 ? (
                  <EmptyRow cols={6} text="No matching batches." />
                ) : (
                  batchReport.map((b) => (
                    <tr key={b.id}>
                      <td className="px-3 py-1.5 font-medium">{b.medicine.name}</td>
                      <td className="px-3 py-1.5 font-mono">{b.batchNumber}</td>
                      <td className="px-3 py-1.5">{formatShortDate(b.expiryDate)}</td>
                      <td className="px-3 py-1.5 text-right font-semibold">
                        {formatUnitStock(
                          b.availableQtyBaseUnits,
                          b.medicine.conversionFactor,
                          b.medicine.sellingUnit,
                          b.medicine.baseUnit,
                        )}
                      </td>
                      <td className="px-3 py-1.5 text-right">
                        {formatINR(Number(b.purchasePrice))}
                      </td>
                      <td className="px-3 py-1.5 text-right font-semibold">
                        {formatINR(Number(b.mrp))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            </>
          )}

          {selectedReport === 'stock-movements' && (
            <>
              <div className="md:hidden divide-y divide-slate-100 print:hidden">
                {movementReport.length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-slate-400">
                    No movements in selected range.
                  </p>
                ) : (
                  movementReport.map((mv) => (
                    <div key={mv.id} className="p-3 space-y-1 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            {mv.medicine.name} ·{' '}
                            <span className="font-mono font-normal">{mv.batch.batchNumber}</span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {new Date(mv.createdAt).toLocaleString('en-IN')}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div
                            className={`font-bold tabular-nums ${
                              mv.qtyChangeBaseUnits >= 0 ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {mv.qtyChangeBaseUnits > 0
                              ? `+${mv.qtyChangeBaseUnits}`
                              : mv.qtyChangeBaseUnits}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Bal {mv.balanceAfterBaseUnits}
                          </div>
                        </div>
                      </div>
                      <div className="flex justify-between gap-2 text-[11px] text-slate-600">
                        <span className="font-mono">{mv.movementType}</span>
                        <span className="truncate">
                          {mv.reason ?? mv.referenceId} · {mv.createdBy.fullName}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <table className="hidden md:table print:table w-full text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Timestamp</th>
                  <th className="px-3 py-2">Medicine / Batch</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2 text-right">Change</th>
                  <th className="px-3 py-2 text-right">Balance After</th>
                  <th className="px-3 py-2">Reference / Reason</th>
                  <th className="px-3 py-2">Employee</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movementReport.length === 0 ? (
                  <EmptyRow cols={7} text="No movements in selected range." />
                ) : (
                  movementReport.map((mv) => (
                    <tr key={mv.id}>
                      <td className="px-3 py-1.5 whitespace-nowrap">
                        {new Date(mv.createdAt).toLocaleString('en-IN')}
                      </td>
                      <td className="px-3 py-1.5">
                        {mv.medicine.name} ·{' '}
                        <span className="font-mono">{mv.batch.batchNumber}</span>
                      </td>
                      <td className="px-3 py-1.5 font-mono">{mv.movementType}</td>
                      <td
                        className={`px-4 py-2.5 text-right font-semibold ${
                          mv.qtyChangeBaseUnits >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {mv.qtyChangeBaseUnits > 0
                          ? `+${mv.qtyChangeBaseUnits}`
                          : mv.qtyChangeBaseUnits}
                      </td>
                      <td className="px-3 py-1.5 text-right">{mv.balanceAfterBaseUnits}</td>
                      <td className="px-3 py-1.5">{mv.reason ?? mv.referenceId}</td>
                      <td className="px-3 py-1.5">{mv.createdBy.fullName}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            </>
          )}

          {selectedReport === 'customer-outstanding' && (
            <>
              <div className="md:hidden divide-y divide-slate-100 print:hidden">
                {(outstandingReport?.customers ?? []).length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-slate-400">
                    No customer dues found.
                  </p>
                ) : (
                  outstandingReport!.customers.map((c) => (
                    <div key={c.id} className="flex items-center justify-between gap-2 p-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{c.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {c.phone ?? '—'} · Limit {formatINR(Number(c.creditLimit))}
                        </div>
                      </div>
                      <div className="font-bold tabular-nums text-amber-700 shrink-0">
                        {formatINR(Number(c.currentBalance))}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <table className="hidden md:table print:table w-full text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Customer</th>
                  <th className="px-3 py-2">Phone</th>
                  <th className="px-3 py-2 text-right">Credit Limit</th>
                  <th className="px-3 py-2 text-right">Outstanding</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(outstandingReport?.customers ?? []).length === 0 ? (
                  <EmptyRow cols={4} text="No customer dues found." />
                ) : (
                  outstandingReport!.customers.map((c) => (
                    <tr key={c.id}>
                      <td className="px-3 py-1.5 font-medium">{c.name}</td>
                      <td className="px-3 py-1.5">{c.phone ?? '—'}</td>
                      <td className="px-3 py-1.5 text-right">
                        {formatINR(Number(c.creditLimit))}
                      </td>
                      <td className="px-3 py-1.5 text-right font-semibold text-amber-700">
                        {formatINR(Number(c.currentBalance))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            </>
          )}

          {selectedReport === 'supplier-outstanding' && (
            <>
              <div className="md:hidden divide-y divide-slate-100 print:hidden">
                {(outstandingReport?.suppliers ?? []).length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-slate-400">
                    No supplier payables found.
                  </p>
                ) : (
                  outstandingReport!.suppliers.map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-2 p-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{s.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {s.phone} {s.gstin ? `· ${s.gstin}` : ''}
                        </div>
                      </div>
                      <div className="font-bold tabular-nums text-rose-700 shrink-0">
                        {formatINR(Number(s.currentBalance))}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <table className="hidden md:table print:table w-full text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Supplier</th>
                  <th className="px-3 py-2">Phone</th>
                  <th className="px-3 py-2">GSTIN</th>
                  <th className="px-3 py-2 text-right">Payable</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(outstandingReport?.suppliers ?? []).length === 0 ? (
                  <EmptyRow cols={4} text="No supplier payables found." />
                ) : (
                  outstandingReport!.suppliers.map((s) => (
                    <tr key={s.id}>
                      <td className="px-3 py-1.5 font-medium">{s.name}</td>
                      <td className="px-3 py-1.5">{s.phone}</td>
                      <td className="px-3 py-1.5 font-mono">{s.gstin ?? '—'}</td>
                      <td className="px-3 py-1.5 text-right font-semibold text-rose-700">
                        {formatINR(Number(s.currentBalance))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            </>
          )}

          {selectedReport === 'daily-cash' && cashReport && (
            <div className="p-3 sm:p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5 text-xs">
                <SummaryBox label="Total Sales" value={formatINR(cashReport.totals.salesTotal)} />
                <SummaryBox label="Cash Received" value={formatINR(cashReport.totals.cashReceived)} />
                <SummaryBox label="UPI Received" value={formatINR(cashReport.totals.upiReceived)} />
                <SummaryBox label="Card Received" value={formatINR(cashReport.totals.cardReceived)} />
                <SummaryBox label="Bank Received" value={formatINR(cashReport.totals.bankReceived)} />
              </div>

              <div className="md:hidden divide-y divide-slate-100 rounded-lg border border-slate-200 print:hidden">
                {cashReport.payments.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-slate-400">
                    No payments on selected date.
                  </p>
                ) : (
                  cashReport.payments.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 p-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">
                          {p.customer?.name ?? p.supplier?.name ?? '—'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {p.direction} · {p.mode}
                          {p.referenceNumber ? ` · ${p.referenceNumber}` : ''}
                        </div>
                      </div>
                      <div className="font-bold tabular-nums text-slate-900 shrink-0">
                        {formatINR(Number(p.amount))}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <table className="hidden md:table print:table w-full text-left text-xs border border-slate-200 rounded-lg overflow-hidden">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-1.5">Direction</th>
                    <th className="px-3 py-1.5">Mode</th>
                    <th className="px-3 py-1.5">Party</th>
                    <th className="px-3 py-1.5">Reference</th>
                    <th className="px-3 py-1.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cashReport.payments.length === 0 ? (
                    <EmptyRow cols={5} text="No payments on selected date." />
                  ) : (
                    cashReport.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="px-3 py-1.5">{p.direction}</td>
                        <td className="px-3 py-1.5 font-semibold">{p.mode}</td>
                        <td className="px-3 py-1.5">
                          {p.customer?.name ?? p.supplier?.name ?? '—'}
                        </td>
                        <td className="px-3 py-1.5 font-mono">{p.referenceNumber ?? '—'}</td>
                        <td className="px-3 py-1.5 text-right font-semibold">
                          {formatINR(Number(p.amount))}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <PaginationControls
          {...toPaginationControlsProps(activeMeta, reportPage.setPage)}
        />
      </div>
    </div>
  );
}

function EmptyRow({ cols, text }: { cols: number; text: string }) {
  return (
    <tr>
      <td colSpan={cols} className="px-4 py-8 text-center text-slate-400">
        {text}
      </td>
    </tr>
  );
}

function SummaryBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5">
      <div className="text-slate-500">{label}</div>
      <div className="mt-0.5 text-sm font-bold text-slate-900">{value}</div>
    </div>
  );
}
