import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  apiFetch,
  AUTH_SUBSCRIPTION_EXPIRED_EVENT,
  AUTH_UNAUTHORIZED_EVENT,
  clearStoredToken,
  getStoredToken,
  setStoredToken,
} from '../lib/api';
import type {
  AccountType,
  AuthResponse,
  AuthStatusResponse,
  AuthUser,
  PharmacySubscriptionState,
} from '../types/pharmacy';

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isSuperAdmin: boolean;
  isLoading: boolean;
  isInitialized: boolean | null;
  login: (
    username: string,
    password: string,
    loginAs?: AccountType,
  ) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isInitialized, setIsInitialized] = useState<boolean | null>(null);

  const loadSession = useCallback(async () => {
    setIsLoading(true);
    try {
      const status = await apiFetch<AuthStatusResponse>('/auth/status');
      setIsInitialized(status.initialized);

      if (getStoredToken()) {
        const me = await apiFetch<AuthUser>('/auth/me');
        setUser(me);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
    };
    const handleSubscriptionExpired = (event: Event) => {
      const custom = event as CustomEvent<PharmacySubscriptionState | null>;
      setUser((prev) =>
        prev
          ? {
              ...prev,
              subscription: custom.detail ?? prev.subscription,
            }
          : prev,
      );
    };
    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
    window.addEventListener(
      AUTH_SUBSCRIPTION_EXPIRED_EVENT,
      handleSubscriptionExpired,
    );
    return () => {
      window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
      window.removeEventListener(
        AUTH_SUBSCRIPTION_EXPIRED_EVENT,
        handleSubscriptionExpired,
      );
    };
  }, []);

  const login = useCallback(
    async (username: string, password: string, loginAs?: AccountType) => {
      const res = await apiFetch<AuthResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          username,
          password,
          ...(loginAs ? { loginAs } : {}),
        }),
      });
      setStoredToken(res.token);
      setUser(res.user);
      setIsInitialized(true);
      return res.user;
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      if (getStoredToken()) {
        await apiFetch('/auth/logout', { method: 'POST' });
      }
    } catch {
      // Ignore network errors during stateless JWT sign-out
    } finally {
      clearStoredToken();
      setUser(null);
    }
  }, []);

  const isSuperAdmin = Boolean(
    user && (user.accountType === 'SUPER_ADMIN' || user.role === 'SUPER_ADMIN'),
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isSuperAdmin,
      isLoading,
      isInitialized,
      login,
      logout,
      refreshSession: loadSession,
    }),
    [user, isSuperAdmin, isLoading, isInitialized, login, logout, loadSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
