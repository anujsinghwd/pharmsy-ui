import { useEffect, useRef } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { PwaInstallBanner } from './components/common/PwaInstallBanner';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { SetupPage } from './pages/SetupPage';
import { DashboardPage } from './pages/DashboardPage';
import { PosBillingPage } from './pages/PosBillingPage';
import { PurchasesPage } from './pages/PurchasesPage';
import { InventoryPage } from './pages/InventoryPage';
import { MedicinesPage } from './pages/MedicinesPage';
import { CustomersPage } from './pages/CustomersPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { ReportsPage } from './pages/ReportsPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { SettingsPage } from './pages/SettingsPage';
import { AuditHistoryPage } from './pages/AuditHistoryPage';
import { SuperAdminLayout } from './components/super-admin/SuperAdminLayout';
import { SuperAdminPharmaciesPage } from './pages/SuperAdminPharmaciesPage';
import { SuperAdminAuditPage } from './pages/SuperAdminAuditPage';

const queryClient = new QueryClient();

function TenantQuerySync() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const prevPharmacyIdRef = useRef<string | null>(null);

  useEffect(() => {
    const nextPharmacyId = user?.pharmacyId ?? null;
    if (prevPharmacyIdRef.current !== null && prevPharmacyIdRef.current !== nextPharmacyId) {
      qc.clear();
    }
    prevPharmacyIdRef.current = nextPharmacyId;
  }, [user?.pharmacyId, qc]);

  return null;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TenantQuerySync />
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<SetupPage />} />
            <Route path="/setup" element={<SetupPage />} />

            <Route element={<ProtectedRoute requireSuperAdmin />}>
              <Route element={<SuperAdminLayout />}>
                <Route path="/super-admin" element={<SuperAdminPharmaciesPage />} />
                <Route path="/super-admin/audit" element={<SuperAdminAuditPage />} />
              </Route>
            </Route>

            <Route element={<ProtectedRoute />}>
              <Route element={<Layout />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/pos" element={<PosBillingPage />} />
                <Route path="/purchases" element={<PurchasesPage />} />
                <Route path="/inventory" element={<InventoryPage />} />
                <Route path="/medicines" element={<MedicinesPage />} />
                <Route path="/customers" element={<CustomersPage />} />
                <Route path="/suppliers" element={<SuppliersPage />} />
                <Route path="/payments" element={<PaymentsPage />} />
                <Route path="/reports" element={<ReportsPage />} />
                <Route path="/documents" element={<DocumentsPage />} />
                <Route path="/audit" element={<AuditHistoryPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <PwaInstallBanner />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
