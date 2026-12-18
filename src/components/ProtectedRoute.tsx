import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AppLoader } from './common/AppLoader';
import { SubscriptionExpiredScreen } from './common/SubscriptionExpiredScreen';

interface ProtectedRouteProps {
  requireSuperAdmin?: boolean;
}

export function ProtectedRoute({ requireSuperAdmin = false }: ProtectedRouteProps) {
  const { user, isAuthenticated, isSuperAdmin, isLoading, isInitialized } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <AppLoader fullScreen size="sm" label="Verifying session..." />;
  }

  if (isInitialized === false && !isAuthenticated) {
    return <Navigate to="/setup" replace />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (requireSuperAdmin) {
    if (!isSuperAdmin) {
      return <Navigate to="/" replace />;
    }
    return <Outlet />;
  }

  if (isSuperAdmin) {
    return <Navigate to="/super-admin" replace />;
  }

  if (user?.subscription?.isExpired) {
    return <SubscriptionExpiredScreen />;
  }

  return <Outlet />;
}
