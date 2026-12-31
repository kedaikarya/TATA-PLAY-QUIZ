import { ReactNode, useState } from 'react';
import {
  ArrowLeft,
  ClipboardCheck,
  CreditCard,
  Gamepad2,
  Home,
  LayoutDashboard,
  LogIn,
  Menu,
  PenTool,
  X,
} from 'lucide-react';
import { ROUTE_META } from '../data/tataData';
import { PlanTier } from '../types/platform';
import { AppRoute } from '../types/tata';

interface WorkspaceShellProps {
  activeRoute: AppRoute;
  userEmail?: string | null;
  planTier?: PlanTier;
  onNavigate: (route: AppRoute) => void;
  headerExtras?: ReactNode;
  children: ReactNode;
}

const PRIMARY_NAV: { route: AppRoute; label: string; meta: string; icon: typeof LayoutDashboard }[] = [
  { route: 'dasbor', label: 'Dashboard', meta: 'Insight', icon: LayoutDashboard },
  { route: 'play', label: 'Play', meta: 'Gratis', icon: Gamepad2 },
  { route: 'quiz', label: 'Quiz', meta: 'Asesmen', icon: ClipboardCheck },
  { route: 'create', label: 'Create Quiz', meta: 'Guru', icon: PenTool },
];

const SECONDARY_NAV: { route: AppRoute; label: string; icon: typeof CreditCard }[] = [
  { route: 'login', label: 'Login', icon: LogIn },
  { route: 'akun', label: 'Akun & Paket', icon: CreditCard },
];

export function WorkspaceShell({
  activeRoute,
  userEmail,
  planTier = 'free',
  onNavigate,
  headerExtras,
  children,
}: WorkspaceShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleSelectRoute = (route: AppRoute) => {
    onNavigate(route);
    setDrawerOpen(false);
  };

  const routeInfo = ROUTE_META[activeRoute] ?? ROUTE_META.dasbor;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#FFFFFF] dark:bg-[#131E3E] border-r border-[#D9E2F2] dark:border-[#263663] transition-colors">
      {/* Brand header — 2-line hierarchy for TATA Play & Quiz */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-[#D9E2F2] dark:border-[#263663]">
        <button
          type="button"
          onClick={() => handleSelectRoute('beranda')}
          className="text-left leading-tight shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3478F6] rounded"
        >
          <span
            className="block text-lg font-extrabold tracking-tight text-[#172B59] dark:text-white"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            TATA
          </span>
          <span className="block text-[11px] font-bold tracking-wide text-[#3478F6] dark:text-[#93C5FD] -mt-0.5">
            PLAY &amp; QUIZ
          </span>
        </button>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden p-1.5 text-[#1C2435]/70 dark:text-[#9FB0D4] hover:text-[#172B59] dark:hover:text-white rounded-lg hover:bg-[#E9EFFB] dark:hover:bg-[#1C2A52]"
          aria-label="Tutup menu samping"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation links */}
      <div className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        <nav aria-label="Navigasi ruang kerja" className="space-y-1">
          <p className="px-3 mb-2 text-xs font-medium text-[#1C2435]/55 dark:text-[#9FB0D4]">
            Menu Utama
          </p>
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const isActive = activeRoute === item.route;
            const activeStyle =
              item.route === 'create'
                ? 'bg-[#8157D9]/12 dark:bg-[#8157D9]/25 text-[#8157D9] dark:text-[#C4B5FD]'
                : 'bg-[#E9EFFB] dark:bg-[#3478F6]/20 text-[#3478F6] dark:text-[#93C5FD]';
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleSelectRoute(item.route)}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? activeStyle
                    : 'text-[#1C2435]/75 dark:text-[#CBD5F0] hover:bg-[#F2F5FC] dark:hover:bg-[#1C2A52] hover:text-[#172B59] dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" strokeWidth={isActive ? 2.2 : 1.8} />
                  <span className="truncate">{item.label}</span>
                </span>
                <span
                  className={`font-mono text-[11px] shrink-0 ${
                    isActive
                      ? item.route === 'create'
                        ? 'text-[#8157D9] dark:text-[#C4B5FD]'
                        : 'text-[#3478F6] dark:text-[#93C5FD]'
                      : item.meta === 'Gratis'
                      ? 'text-[#25B98A]'
                      : 'text-[#1C2435]/50 dark:text-[#9FB0D4]/70'
                  }`}
                >
                  {item.meta}
                </span>
              </button>
            );
          })}
        </nav>

        <nav
          aria-label="Navigasi akun dan paket"
          className="space-y-1 pt-5 border-t border-[#D9E2F2] dark:border-[#263663]"
        >
          <p className="px-3 mb-2 text-xs font-medium text-[#1C2435]/55 dark:text-[#9FB0D4]">
            Pengelolaan
          </p>
          {SECONDARY_NAV.map((item) => {
            const Icon = item.icon;
            const isActive = activeRoute === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleSelectRoute(item.route)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-[#E9EFFB] dark:bg-[#3478F6]/20 text-[#3478F6] dark:text-[#93C5FD]'
                    : 'text-[#1C2435]/75 dark:text-[#CBD5F0] hover:bg-[#F2F5FC] dark:hover:bg-[#1C2A52] hover:text-[#172B59] dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={isActive ? 2.2 : 1.8} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom workspace info & back home */}
      <div className="p-4 border-t border-[#D9E2F2] dark:border-[#263663] space-y-3">
        <div className="px-3 py-2.5 rounded-lg bg-[#F2F5FC] dark:bg-[#0B132B] border border-[#D9E2F2] dark:border-[#263663]">
          {userEmail ? (
            <>
              <p className="text-xs font-semibold text-[#172B59] dark:text-white">
                {planTier === 'guru_pro' ? 'Paket Guru Aktif' : 'Akun Terhubung'}
              </p>
              <p className="text-[11px] text-[#52607A] dark:text-[#9FB0D4] mt-0.5 truncate">
                {userEmail}
              </p>
            </>
          ) : (
            <>
              <p className="text-[11px] text-[#8157D9] dark:text-[#C4B5FD] font-medium mt-0.5">
                Mode Tamu (Lokal)
              </p>
              <button
                type="button"
                onClick={() => handleSelectRoute('login')}
                className="text-xs font-semibold text-[#3478F6] dark:text-[#93C5FD] hover:underline mt-1 text-left cursor-pointer"
              >
                Masuk / Daftar Akun →
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => handleSelectRoute('beranda')}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-[#1C2435]/75 dark:text-[#CBD5F0] hover:text-[#172B59] dark:hover:text-white hover:bg-[#F2F5FC] dark:hover:bg-[#1C2A52] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>Halaman Utama</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F2F5FC] dark:bg-[#0B132B] text-[#1C2435] dark:text-[#E5ECFA] flex transition-colors overflow-x-hidden">
      {/* Desktop Sidebar 244px */}
      <aside className="hidden lg:block w-[244px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0B132B]/65 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-[268px] max-w-[85vw] h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-30 h-16 bg-[#FFFFFF]/95 dark:bg-[#131E3E]/95 backdrop-blur border-b border-[#D9E2F2] dark:border-[#263663] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 transition-colors">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#172B59] dark:text-white hover:bg-[#E9EFFB] dark:hover:bg-[#1C2A52] rounded-lg transition-colors"
              aria-label="Buka menu samping"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <button
                type="button"
                onClick={() => onNavigate('beranda')}
                className="hidden sm:inline-flex text-[#1C2435]/55 dark:text-[#9FB0D4] hover:text-[#172B59] dark:hover:text-white transition-colors cursor-pointer"
                aria-label="Kembali ke beranda"
              >
                <Home className="w-4 h-4" />
              </button>
              <span className="hidden sm:inline text-[#BBD4FF] dark:text-[#263663]" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-[#172B59] dark:text-white truncate whitespace-nowrap">
                {routeInfo.breadcrumb}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {headerExtras}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 min-w-0">
          <div className="max-w-[1220px] mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}
