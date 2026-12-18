import { useState } from 'react';
import { Building2, History, ShieldCheck, Users } from 'lucide-react';
import { PharmacyProfilePanel } from '../components/settings/PharmacyProfilePanel';
import { EmployeeManagementPanel } from '../components/settings/EmployeeManagementPanel';
import { UserActivityPanel } from '../components/settings/UserActivityPanel';
import { AuditHistoryPanel } from '../components/audit/AuditHistoryPanel';

type SettingsTab = 'profile' | 'users' | 'activity' | 'audit';

const TABS: Array<{ id: SettingsTab; label: string; icon: typeof Building2 }> = [
  { id: 'profile', label: 'Pharmacy Profile', icon: Building2 },
  { id: 'users', label: 'Employee Accounts & Roles', icon: Users },
  { id: 'activity', label: 'User Activity History', icon: History },
  { id: 'audit', label: 'Audit History', icon: ShieldCheck },
];

export function SettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');

  return (
    <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0">
      <div className="shrink-0">
        <h1 className="text-lg font-bold text-slate-900">Pharmacy Settings, Staff &amp; Audit</h1>
        <p className="text-xs text-slate-500">
          Configure pharmacy profile, manage employee accounts and permissions, and inspect activity and audit history.
        </p>
      </div>

      <div className="flex shrink-0 gap-1.5 overflow-x-auto no-scrollbar border-b border-slate-200 pb-2">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'profile' && <PharmacyProfilePanel />}
      {activeTab === 'users' && <EmployeeManagementPanel />}
      {activeTab === 'activity' && <UserActivityPanel />}
      {activeTab === 'audit' && <AuditHistoryPanel />}
    </div>
  );
}
