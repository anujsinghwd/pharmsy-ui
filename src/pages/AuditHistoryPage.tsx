import { AuditHistoryPanel } from '../components/audit/AuditHistoryPanel';

export function AuditHistoryPage() {
  return (
    <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0">
      <div className="shrink-0">
        <h1 className="text-lg font-bold text-slate-900">Audit History</h1>
        <p className="text-xs text-slate-500">
          Review every creation, modification, return, adjustment, cancellation, payment, and
          permission change across the pharmacy.
        </p>
      </div>
      <AuditHistoryPanel />
    </div>
  );
}
