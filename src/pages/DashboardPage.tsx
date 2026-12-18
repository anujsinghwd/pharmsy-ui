import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Boxes,
  Clock,
  IndianRupee,
  PackageX,
  ShoppingBag,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatINR, formatShortDate } from '../lib/format';
import type { DashboardSummary } from '../types/pharmacy';
import { AppLoader } from '../components/common/AppLoader';

const fallbackSummary: DashboardSummary = {
  todaySales: 0,
  todaySalesCount: 0,
  todayPurchases: 0,
  todayPurchasesCount: 0,
  customerReceivable: 0,
  supplierPayable: 0,
  currentStockValue: 0,
  dailyPayments: {
    cashReceived: 0,
    upiReceived: 0,
    cardReceived: 0,
    bankReceived: 0,
    cashRefunds: 0,
    supplierPaid: 0,
  },
  alerts: {
    lowStockCount: 0,
    nearExpiryCount: 0,
    expiredCount: 0,
    lowStockMedicines: [],
    nearExpiryBatches: [],
    expiredBatches: [],
  },
};

export function DashboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => apiFetch<DashboardSummary>('/dashboard'),
  });

  const summary = data ?? fallbackSummary;

  return (
    <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Business Overview</h1>
          <p className="text-xs text-slate-500">
            Actionable daily summary, stock alerts, payment breakdown, and outstanding balances.
          </p>
        </div>
        {isLoading && <AppLoader inline size="xs" label="Refreshing metrics..." />}
      </div>

      <div className="space-y-4 lg:flex-1 lg:min-h-0 lg:overflow-y-auto lg:pr-0.5">
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-5">
        <KpiCard
          title="Today's Sales"
          value={formatINR(summary.todaySales)}
          subtitle={`${summary.todaySalesCount} bill(s) generated`}
          icon={<TrendingUp className="h-5 w-5 text-teal-700" />}
          to="/pos"
        />
        <KpiCard
          title="Today's Purchases"
          value={formatINR(summary.todayPurchases)}
          subtitle={`${summary.todayPurchasesCount} invoice(s)`}
          icon={<ShoppingBag className="h-5 w-5 text-sky-700" />}
          to="/purchases"
        />
        <KpiCard
          title="Customer Outstanding"
          value={formatINR(summary.customerReceivable)}
          subtitle="Total receivable"
          icon={<Wallet className="h-5 w-5 text-amber-600" />}
          to="/customers"
        />
        <KpiCard
          title="Supplier Payable"
          value={formatINR(summary.supplierPayable)}
          subtitle="Total payable"
          icon={<Wallet className="h-5 w-5 text-rose-600" />}
          to="/suppliers"
        />
        <KpiCard
          title="Current Stock Value"
          value={formatINR(summary.currentStockValue)}
          subtitle="Sellable stock at cost"
          icon={<Boxes className="h-5 w-5 text-emerald-700" />}
          to="/inventory"
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <IndianRupee className="h-4 w-4 text-teal-700" />
            <h2 className="text-sm font-semibold text-slate-900">
              Today&apos;s Payment Summary
            </h2>
          </div>
          <Link
            to="/payments"
            className="text-xs font-semibold text-teal-700 hover:underline"
          >
            Manage Payments &amp; Cash Closing →
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 text-xs">
          <MiniStat label="Cash Received" value={formatINR(summary.dailyPayments.cashReceived)} />
          <MiniStat label="UPI Received" value={formatINR(summary.dailyPayments.upiReceived)} />
          <MiniStat label="Card Received" value={formatINR(summary.dailyPayments.cardReceived)} />
          <MiniStat label="Bank Received" value={formatINR(summary.dailyPayments.bankReceived)} />
          <MiniStat label="Cash Refunds" value={formatINR(summary.dailyPayments.cashRefunds)} />
          <MiniStat label="Paid to Suppliers" value={formatINR(summary.dailyPayments.supplierPaid)} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <AlertSection
          to="/inventory?filter=expired"
          title="Expired Stock Alerts"
          count={summary.alerts.expiredCount}
          emptyText="No expired stock on shelves."
          tone="rose"
          icon={<PackageX className="h-5 w-5" />}
          rows={summary.alerts.expiredBatches.map((b) => ({
            id: b.id,
            primary: b.medicineName,
            secondary: `Batch ${b.batchNumber} · Exp ${formatShortDate(b.expiryDate)}`,
            badge: `${b.availableBaseUnits} ${b.baseUnit}s`,
          }))}
        />

        <AlertSection
          to="/inventory?filter=near-expiry"
          title="Near-Expiry Stock"
          count={summary.alerts.nearExpiryCount}
          emptyText="No near-expiry batches within alert window."
          tone="amber"
          icon={<Clock className="h-5 w-5" />}
          rows={summary.alerts.nearExpiryBatches.map((b) => ({
            id: b.id,
            primary: b.medicineName,
            secondary: `Batch ${b.batchNumber} · Exp ${formatShortDate(b.expiryDate)}`,
            badge: `${b.availableBaseUnits} ${b.baseUnit}s`,
          }))}
        />

        <AlertSection
          to="/inventory"
          title="Low-Stock Medicines"
          count={summary.alerts.lowStockCount}
          emptyText="All medicines are above minimum stock levels."
          tone="sky"
          icon={<AlertTriangle className="h-5 w-5" />}
          rows={summary.alerts.lowStockMedicines.map((m) => ({
            id: m.id,
            primary: m.name,
            secondary: `Min level: ${m.minStockLevel} ${m.baseUnit}s`,
            badge: `${m.available} ${m.baseUnit}s`,
          }))}
        />
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  title,
  value,
  subtitle,
  icon,
  to,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: React.ReactNode;
  to: string;
}) {
  return (
    <Link
      to={to}
      className="block rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-teal-300"
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          {title}
        </span>
        {icon}
      </div>
      <div className="mt-2 text-xl font-bold text-slate-900">{value}</div>
      <div className="mt-1 text-xs text-slate-500">{subtitle}</div>
    </Link>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2.5">
      <div className="text-slate-500">{label}</div>
      <div className="mt-0.5 text-sm font-bold text-slate-900">{value}</div>
    </div>
  );
}

function AlertSection({
  to,
  title,
  count,
  emptyText,
  tone,
  icon,
  rows,
}: {
  to: string;
  title: string;
  count: number;
  emptyText: string;
  tone: 'rose' | 'amber' | 'sky';
  icon: React.ReactNode;
  rows: Array<{ id: string; primary: string; secondary: string; badge: string }>;
}) {
  const headerTone = {
    rose: 'border-rose-200 bg-rose-50 text-rose-900',
    amber: 'border-amber-200 bg-amber-50 text-amber-900',
    sky: 'border-sky-200 bg-sky-50 text-sky-900',
  }[tone];

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs flex flex-col">
      <Link
        to={to}
        className={`flex items-center justify-between border-b px-4 py-3 ${headerTone}`}
      >
        <div className="flex items-center gap-2 font-semibold text-sm">
          {icon}
          <span>{title}</span>
        </div>
        <span className="text-lg font-bold">{count}</span>
      </Link>

      <div className="flex-1 p-4">
        {rows.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">{emptyText}</p>
        ) : (
          <div className="divide-y divide-slate-100 text-xs">
            {rows.map((r) => (
              <div key={r.id} className="flex items-center justify-between py-2 gap-2">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 truncate">{r.primary}</div>
                  <div className="text-[11px] text-slate-500 truncate">{r.secondary}</div>
                </div>
                <span className="shrink-0 font-semibold text-slate-800">{r.badge}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="border-t border-slate-100 px-4 py-2 text-right">
        <Link to={to} className="text-xs font-semibold text-teal-700 hover:underline">
          View all →
        </Link>
      </div>
    </div>
  );
}
