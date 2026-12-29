import React, { useEffect, useState } from 'react';
import {
  Award,
  Bell,
  Briefcase,
  Building2,
  CalendarClock,
  CalendarDays,
  CalendarHeart,
  ClipboardCheck,
  FileBarChart2,
  FolderOpen,
  History,
  Home,
  Inbox,
  KeyRound,
  Languages,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Search,
  Shield,
  ShieldCheck,
  Store,
  Sun,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { AnnouncementItem, Lang, User } from '../types';
import { AttendanceNotificationsBell } from './AttendanceNotificationsBell';
import { GlobalSearchModal } from './GlobalSearchModal';
import { LiveClock } from './LiveClock';
import { PermissionMatrixModal } from './PermissionMatrixModal';
import { PriorityBadge } from './StatusBadge';

export interface NavItem {
  id: string;
  label: string;
  mobileLabel?: string;
  group?: string;
  icon:
    | 'home'
    | 'dashboard'
    | 'admins'
    | 'workers'
    | 'departments'
    | 'shops'
    | 'attendance'
    | 'calendar'
    | 'holidays'
    | 'requests'
    | 'shifts'
    | 'recruitment'
    | 'onboarding'
    | 'performance'
    | 'documents'
    | 'permissions'
    | 'tasks'
    | 'reports'
    | 'payroll'
    | 'profile'
    | 'history';
}

interface SidebarLayoutProps {
  user: User;
  navItems: NavItem[];
  bottomNavItems?: NavItem[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
  selectedDate: string;
  onDateChange: (date: string) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  lang: Lang;
  onToggleLang: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

const ICONS = {
  home: Home,
  dashboard: LayoutDashboard,
  admins: UserCog,
  workers: Users,
  departments: Layers,
  shops: Store,
  attendance: UserCheck,
  calendar: CalendarDays,
  holidays: CalendarHeart,
  requests: Inbox,
  shifts: CalendarClock,
  recruitment: Briefcase,
  onboarding: ClipboardCheck,
  performance: Award,
  documents: FolderOpen,
  permissions: KeyRound,
  tasks: ClipboardCheck,
  reports: FileBarChart2,
  payroll: Wallet,
  profile: MapPin,
  history: History,
};

export const SidebarLayout: React.FC<SidebarLayoutProps> = ({
  user,
  navItems,
  bottomNavItems,
  activeTab,
  onTabChange,
  selectedDate,
  onDateChange,
  isDark,
  onToggleTheme,
  lang,
  onToggleLang,
  onLogout,
  children,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [matrixOpen, setMatrixOpen] = useState(false);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const isTa = lang === 'ta';

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    apiRequest<{ announcements: AnnouncementItem[] }>('/announcements')
      .then((res) => setAnnouncements(res.announcements))
      .catch(() => {});
  }, [activeTab]);

  useEffect(() => {
    if (!bellOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBellOpen(false);
    };
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-worker-bell-root]')) {
        setBellOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [bellOpen]);

  const roleLabel =
    user.role === 'md'
      ? isTa
        ? 'உரிமையாளர் / MD'
        : 'MD / Super Admin'
      : user.role === 'admin'
      ? isTa
        ? 'HR மேலாளர்'
        : 'HR Manager'
      : isTa
      ? 'ஊழியர்'
      : 'Employee';

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col border-r border-[#242429] bg-[#111114] text-[#eeece8]">
      <div className="flex items-center justify-between border-b border-[#242429] px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-[#cfe3d6] text-xs font-bold tracking-tight text-[#10201a] shadow-xs">
            UH
          </div>
          <div>
            <h1 className="text-[14.5px] font-semibold tracking-[-0.015em] text-[#eeece8]">
              Unique HRMS
            </h1>
            <p className="text-[11px] text-[#8d8a84]">
              {user.shopName || 'Enterprise Suite'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#8d8a84] hover:bg-[#1c1c20] lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="mx-3 mt-4 rounded-xl border border-[#242429] bg-gradient-to-br from-[#14261f] to-[#17171b] p-3">
        <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.07em] text-[#cfe3d6] uppercase">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          <span>{roleLabel}</span>
        </div>
        <p className="mt-1 truncate text-[13.5px] font-semibold text-[#eeece8]">{user.fullName}</p>
        <p className="truncate font-mono text-[11px] text-[#8d8a84]">
          {user.employeeId}
          {user.assignedShop ? ` • ${user.assignedShop}` : ' • ALL-10'}
        </p>
      </div>

      <nav className="mt-4 flex-1 space-y-0.5 overflow-y-auto px-3 pb-3">
        {navItems.map((item, idx) => {
          const Icon = ICONS[item.icon];
          const isActive = activeTab === item.id;
          const prevGroup = idx > 0 ? navItems[idx - 1].group : undefined;
          const showGroup = item.group && item.group !== prevGroup;
          return (
            <React.Fragment key={item.id}>
              {showGroup && (
                <p className="px-3 pt-3.5 pb-1 text-[10px] font-semibold tracking-[0.08em] text-[#6d6a64] uppercase">
                  {item.group}
                </p>
              )}
              <button
                type="button"
                onClick={() => {
                  onTabChange(item.id);
                  setMobileOpen(false);
                }}
                className={`group relative flex min-h-[40px] w-full items-center gap-3 rounded-[9px] px-3 py-2 text-left text-[13px] font-medium outline-none transition-all focus-visible:ring-2 focus-visible:ring-[#cfe3d6]/50 ${
                  isActive
                    ? 'bg-[#1b2d25] font-semibold text-[#cfe3d6] ring-1 ring-[#cfe3d6]/20'
                    : 'text-[#9d9991] hover:bg-[#19191d] hover:text-[#eeece8]'
                }`}
              >
                {isActive && (
                  <span className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-[#cfe3d6]" />
                )}
                <Icon
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    isActive ? 'text-[#cfe3d6]' : 'text-[#6d6a64] group-hover:text-[#c3c0b9]'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            </React.Fragment>
          );
        })}
      </nav>

      <div className="space-y-2 border-t border-[#242429] p-3.5">
        <div className="flex items-center gap-2 rounded-lg border border-[#242429] bg-[#16161a] px-3 py-2 text-[11px] text-[#c3c0b9]">
          {user.assignedShop ? (
            <>
              <Lock className="h-3.5 w-3.5 shrink-0 text-[#cfe3d6]" />
              <span className="truncate">{user.shopName || user.assignedShop}</span>
            </>
          ) : (
            <>
              <Building2 className="h-3.5 w-3.5 shrink-0 text-[#cfe3d6]" />
              <span>All 10 Shops</span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[9px] border border-[#29292f] bg-[#16161a] px-3 py-2 text-[13px] font-medium text-[#c3c0b9] transition hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-200"
        >
          <LogOut className="h-4 w-4" />
          <span>{isTa ? 'வெளியேறு' : 'Sign Out'}</span>
        </button>
      </div>
    </div>
  );

  const mobileTabs = (bottomNavItems || navItems).slice(0, 4);

  return (
    <div className="flex min-h-screen overflow-x-clip bg-slate-50">
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="fixed inset-y-0 left-0 z-30 w-64">{renderSidebarContent()}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw]">{renderSidebarContent()}</div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className={`sticky top-0 z-20 flex h-14 sm:h-16 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 backdrop-blur-md ${
            user.role === 'md' ? 'px-2.5 sm:px-6' : 'px-3 sm:px-6'
          }`}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className={`flex shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 lg:hidden ${
                user.role === 'md' ? 'h-9 w-9' : 'min-h-[38px] min-w-[38px]'
              }`}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className={user.role === 'md' ? 'min-w-0 flex-1' : 'hidden min-w-0 sm:block'}>
              <h2 className="truncate text-[12px] font-bold tracking-[-0.015em] text-slate-900 sm:text-[16px] sm:font-semibold">
                {navItems.find((n) => n.id === activeTab)?.label || 'Unique HRMS'}
              </h2>
              <p className="truncate text-[10px] text-slate-500 sm:text-[11px]">
                {user.role === 'md'
                  ? 'All 10 Shops'
                  : user.shopName || user.assignedShop}
              </p>
            </div>
          </div>

          <div className={`flex shrink-0 items-center ${user.role === 'md' ? 'gap-1 sm:gap-2' : 'gap-1.5 sm:gap-2'}`}>
            <div className={user.role !== 'worker' ? 'hidden sm:block' : 'block'}>
              <LiveClock lang={lang} />
            </div>

            {user.role !== 'worker' && (
              <>
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-600 transition hover:bg-slate-100 sm:min-h-[38px] sm:gap-2 sm:px-3 ${
                    user.role === 'md' ? 'h-9 px-2.5 py-0 sm:h-auto sm:py-1.5' : 'min-h-[34px] px-2.5 py-1.5'
                  }`}
                  title="Quick Search (Ctrl+K)"
                  aria-label="Quick Search"
                >
                  <Search className="h-3.5 w-3.5 text-slate-500" />
                  <span className="hidden sm:inline">Search</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMatrixOpen(true)}
                  aria-label="Role Matrix"
                  className="hidden min-h-[38px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 transition hover:opacity-90 sm:inline-flex"
                >
                  <Shield className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Role Matrix</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onToggleLang}
              className={`inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 sm:min-h-[38px] sm:gap-1.5 sm:px-2.5 sm:py-1.5 sm:text-xs ${
                user.role === 'md' ? 'h-9 px-2 py-0 sm:h-auto' : 'min-h-[34px] px-2 py-1'
              }`}
              title="Switch Language (English / தமிழ்)"
            >
              <Languages className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
              <span className={!isTa ? 'text-emerald-600 font-bold' : 'text-slate-400'}>EN</span>
              <span className="text-slate-300">/</span>
              <span className={isTa ? 'text-emerald-600 font-bold' : 'text-slate-400'}>தமிழ்</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className={`flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100 sm:min-h-[38px] sm:min-w-[38px] ${
                user.role === 'md' ? 'h-9 w-9 sm:h-auto sm:w-auto' : 'min-h-[34px] min-w-[34px]'
              }`}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>

            {user.role === 'worker' && (
              <button
                type="button"
                onClick={() => onTabChange('wrk-requests')}
                className="hidden min-h-[38px] items-center gap-1 rounded-lg bg-[#cfe3d6] px-3 py-1.5 text-xs font-semibold text-[#10201a] transition hover:opacity-90 md:inline-flex"
              >
                <span>+ New Request</span>
              </button>
            )}

            {user.role !== 'worker' && (
              <label className="hidden min-h-[38px] items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-600 md:flex">
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => onDateChange(e.target.value)}
                  className="bg-transparent font-medium text-slate-900 focus:outline-none"
                />
              </label>
            )}

            {user.role !== 'worker' ? (
              <AttendanceNotificationsBell
                user={user}
                announcements={announcements}
                isTa={isTa}
              />
            ) : (
              <div data-worker-bell-root className="relative">
                <button
                  type="button"
                  onClick={() => setBellOpen((p) => !p)}
                  className="relative flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100 sm:min-h-[38px] sm:min-w-[38px]"
                  title="Notices"
                  aria-label={`Notices (${announcements.length})`}
                >
                  <Bell className="h-4 w-4" />
                  {announcements.length > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-400 text-[10px] font-bold text-emerald-950">
                      {announcements.length}
                    </span>
                  )}
                </button>

                {bellOpen && (
                  <div className="absolute right-0 top-full z-40 mt-2 w-[min(22rem,calc(100vw-24px))] rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                      <h4 className="text-xs font-bold text-slate-900 uppercase">
                        {isTa ? 'அறிவிப்புகள்' : 'Notices'} ({announcements.length})
                      </h4>
                      <button
                        type="button"
                        onClick={() => setBellOpen(false)}
                        className="text-xs text-slate-500 hover:text-slate-900"
                      >
                        {isTa ? 'மூடு' : 'Close'}
                      </button>
                    </div>
                    <div className="mt-3 max-h-72 space-y-2.5 overflow-y-auto">
                      {announcements.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          {isTa ? 'அறிவிப்புகள் இல்லை.' : 'No active notices.'}
                        </p>
                      ) : (
                        announcements.map((ann) => (
                          <div
                            key={ann.id}
                            className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <PriorityBadge priority={ann.priority} />
                              <span className="text-[10px] font-semibold text-slate-500">
                                {ann.targetShop || 'All'}
                              </span>
                            </div>
                            <p className="mt-1 font-bold text-slate-900">{ann.title}</p>
                            <p className="mt-0.5 text-slate-600">{ann.message}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 overflow-x-hidden p-4 pb-24 apex-fade-in sm:p-6 md:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Bar (4 icon+label tabs below 768px for worker & admin) */}
      {(user.role === 'worker' || user.role === 'admin') && (
        <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden">
          {mobileTabs.map((tab) => {
            const Icon = ICONS[tab.icon];
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`flex min-h-[58px] flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] font-bold transition ${
                  isActive
                    ? 'text-emerald-500'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="truncate max-w-full">{tab.mobileLabel || tab.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        user={user}
        onNavigateTab={onTabChange}
      />
      <PermissionMatrixModal
        open={matrixOpen}
        onClose={() => setMatrixOpen(false)}
        user={user}
      />
    </div>
  );
};
