import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { HeaderAlertsButton } from './common/HeaderAlertsButton';
import {
  LayoutDashboard,
  ShoppingCart,
  PackagePlus,
  Boxes,
  Pill,
  Users,
  Truck,
  IndianRupee,
  BarChart3,
  Clock,
  FileCheck2,
  Settings,
  Cross,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

// Phase 1 Navigation Structure (PRD Section 6)
const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/pos', label: 'Sales / POS', icon: ShoppingCart, highlight: true },
  { to: '/purchases', label: 'Purchases', icon: PackagePlus },
  { to: '/inventory', label: 'Inventory', icon: Boxes },
  { to: '/medicines', label: 'Medicines', icon: Pill },
  { to: '/customers', label: 'Customers', icon: Users },
  { to: '/suppliers', label: 'Suppliers', icon: Truck },
  { to: '/payments', label: 'Payments & Cash', icon: IndianRupee },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/documents', label: 'Documents', icon: FileCheck2 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const mobileBottomRoutes = ['/', '/pos', '/inventory', '/payments'];

export function Layout() {
  const { user, logout } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const sub = user?.subscription;
  const showDesktopSubscriptionBanner = Boolean(
    !bannerDismissed &&
      sub &&
      !sub.isExpired &&
      (sub.isExpiringSoon || sub.effectiveStatus === 'TRIAL') &&
      sub.message,
  );

  const isDrawerRouteActive = !mobileBottomRoutes.some((route) =>
    route === '/' ? location.pathname === '/' : location.pathname.startsWith(route),
  );

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  async function handleLogout() {
    setMobileMenuOpen(false);
    await logout();
    queryClient.clear();
    navigate('/login', { replace: true });
  }

  return (
    <div className="flex h-[100dvh] lg:h-screen overflow-hidden bg-slate-50 text-slate-900 print:block print:h-auto print:overflow-visible">
      {/* Desktop fixed sidebar (unchanged at lg+) */}
      <aside
        className={`hidden lg:flex ${
          collapsed ? 'w-14' : 'w-52'
        } shrink-0 h-full overflow-y-auto border-r border-slate-200 bg-white flex-col transition-[width] duration-150 print:hidden`}
      >
        <div
          className={`flex h-12 shrink-0 items-center border-b border-slate-200 ${
            collapsed ? 'justify-center px-2' : 'justify-between px-3'
          }`}
        >
          {!collapsed && (
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-teal-700 text-white">
                <Cross className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold tracking-tight text-slate-900 truncate">
                  MedDesk PWA
                </div>
                <div className="text-[10px] text-slate-500 truncate">
                  Pharmacy Phase 1
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 space-y-0.5 p-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  [
                    'flex items-center rounded-md text-xs font-medium transition-colors',
                    collapsed ? 'justify-center px-1.5 py-2' : 'gap-2.5 px-2.5 py-1.5',
                    isActive
                      ? 'bg-teal-700 text-white shadow-xs'
                      : item.highlight
                        ? 'bg-teal-50 text-teal-800 hover:bg-teal-100'
                        : 'text-slate-700 hover:bg-slate-100',
                  ].join(' ')
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-2.5 space-y-2">
          {!collapsed && user && (
            <div className="text-[11px] leading-tight">
              <div className="font-semibold text-slate-900 truncate">{user.fullName}</div>
              <div className="text-slate-500 truncate">
                {user.role.replace('_', ' ')} · @{user.username}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => void handleLogout()}
            title={collapsed ? 'Sign Out' : undefined}
            className="flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile slide-over navigation drawer (< lg) */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation"
        >
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-xl pt-safe pb-safe">
            <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-200 px-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-white">
                  <Cross className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold tracking-tight text-slate-900 truncate">
                    MedDesk PWA
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {user?.pharmacyName ?? 'Pharmacy Phase 1'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto space-y-1 p-3">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      [
                        'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-teal-700 text-white shadow-xs'
                          : item.highlight
                            ? 'bg-teal-50 text-teal-800 hover:bg-teal-100'
                            : 'text-slate-700 hover:bg-slate-100',
                      ].join(' ')
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>

            <div className="border-t border-slate-200 p-3 space-y-2.5">
              {user && (
                <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs leading-tight">
                  <div className="font-semibold text-slate-900 truncate">{user.fullName}</div>
                  <div className="mt-0.5 text-slate-500 truncate">
                    {user.role.replace('_', ' ')} · @{user.username}
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      <div className="flex flex-1 flex-col min-w-0 h-full overflow-hidden print:h-auto print:overflow-visible">
        <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 sm:px-5 pt-safe print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden -ml-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-teal-700 text-white lg:hidden">
              <Cross className="h-4 w-4" />
            </div>
            <span className="truncate text-sm lg:text-xs font-semibold text-slate-800 lg:text-slate-600">
              {user?.pharmacyName ?? 'MedDesk Pharmacy'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <HeaderAlertsButton />
            <NavLink
              to="/pos"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-teal-700 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              <span className="sm:hidden">POS</span>
              <span className="hidden sm:inline">New Bill (POS)</span>
            </NavLink>
          </div>
        </header>

        {showDesktopSubscriptionBanner && sub?.message && (
          <div className="hidden lg:flex shrink-0 items-center justify-between gap-3 border-b border-amber-200/80 bg-amber-50/90 px-5 py-1 text-[11px] text-amber-900 print:hidden">
            <div className="flex items-center gap-1.5 min-w-0">
              <Clock className="h-3 w-3 shrink-0 text-amber-700" />
              <span className="truncate font-medium">{sub.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              aria-label="Dismiss subscription notice"
              className="shrink-0 rounded p-0.5 text-amber-700 hover:bg-amber-100 hover:text-amber-900"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        <main className="flex-1 min-h-0 flex flex-col p-3 sm:p-4 overflow-y-auto lg:overflow-hidden print:block print:p-0 print:overflow-visible">
          <Outlet />
        </main>

        {/* Mobile bottom app bar (< lg) */}
        <nav
          aria-label="Mobile quick navigation"
          className="lg:hidden shrink-0 grid grid-cols-5 border-t border-slate-200 bg-white pb-safe print:hidden"
        >
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition-colors ${
                isActive ? 'text-teal-700' : 'text-slate-500 hover:text-slate-800'
              }`
            }
          >
            <LayoutDashboard className="h-4 w-4" />
            <span>Home</span>
          </NavLink>
          <NavLink
            to="/pos"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition-colors ${
                isActive ? 'text-teal-700' : 'text-slate-500 hover:text-slate-800'
              }`
            }
          >
            <ShoppingCart className="h-4 w-4" />
            <span>POS</span>
          </NavLink>
          <NavLink
            to="/inventory"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition-colors ${
                isActive ? 'text-teal-700' : 'text-slate-500 hover:text-slate-800'
              }`
            }
          >
            <Boxes className="h-4 w-4" />
            <span>Stock</span>
          </NavLink>
          <NavLink
            to="/payments"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition-colors ${
                isActive ? 'text-teal-700' : 'text-slate-500 hover:text-slate-800'
              }`
            }
          >
            <IndianRupee className="h-4 w-4" />
            <span>Cash</span>
          </NavLink>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition-colors ${
              mobileMenuOpen || isDrawerRouteActive
                ? 'text-teal-700'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Menu className="h-4 w-4" />
            <span>More</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
