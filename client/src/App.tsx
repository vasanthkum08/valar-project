import { useCallback, useEffect, useMemo, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { LoginPage } from './components/LoginPage';
import { MdDashboard } from './components/MdDashboard';
import { ShopAdminDashboard } from './components/ShopAdminDashboard';
import { SidebarLayout, type NavItem } from './components/SidebarLayout';
import { WorkerPortal } from './components/WorkerPortal';
import { apiRequest, getStoredToken, getTodayLocalDate, setStoredToken } from './lib/api';
import type { Lang, User } from './types';

function getDefaultTabForRole(role: User['role']): string {
  if (role === 'md') return 'md-overview';
  if (role === 'admin') return 'adm-overview';
  return 'wrk-overview';
}

function getHashRequestedShop(): string | null {
  const match = window.location.hash.match(/shop\/([^/?]+)/i);
  return match ? decodeURIComponent(match[1]).toUpperCase() : null;
}

function getHashRequestedTab(): string | null {
  const queryIdx = window.location.hash.indexOf('?');
  if (queryIdx === -1) return null;
  const params = new URLSearchParams(window.location.hash.slice(queryIdx + 1));
  return params.get('tab');
}

const MD_ALLOWED_TABS = new Set([
  'md-overview',
  'md-shops',
  'md-admins',
  'md-requests',
  'md-payroll',
  'md-reports',
  'md-holidays',
  'md-permissions',
]);

function isTabValidForRole(role: User['role'], tabId: string | null): tabId is string {
  if (!tabId) return false;
  if (role === 'md') return MD_ALLOWED_TABS.has(tabId);
  if (role === 'admin') return tabId.startsWith('adm-');
  return tabId.startsWith('wrk-');
}

function buildPortalHash(role: User['role'], assignedShop: string | null, tabId: string): string {
  const base = role === 'md' || !assignedShop ? '#/owner-command' : `#/shop/${assignedShop}`;
  return `${base}?tab=${encodeURIComponent(tabId)}`;
}

function resetScrollTop() {
  window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [activeTab, setActiveTab] = useState<string>('md-overview');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayLocalDate());
  const [hashShop, setHashShop] = useState<string | null>(() => getHashRequestedShop());
  const [isDark, setIsDark] = useState<boolean>(() => {
    const saved = localStorage.getItem('apex_hrms_theme_v2');
    return saved ? saved === 'dark' : true;
  });
  const [lang, setLang] = useState<Lang>(() => {
    return localStorage.getItem('apex_hrms_lang') === 'ta' ? 'ta' : 'en';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem('apex_hrms_theme_v2', isDark ? 'dark' : 'light');
  }, [isDark]);

  useEffect(() => {
    localStorage.setItem('apex_hrms_lang', lang);
  }, [lang]);

  useEffect(() => {
    const onHashChange = () => {
      setHashShop(getHashRequestedShop());
      if (!user) return;
      const requestedTab = getHashRequestedTab();
      if (isTabValidForRole(user.role, requestedTab)) {
        setActiveTab(requestedTab);
      } else if (
        window.location.hash === '#/owner-command' ||
        window.location.hash === `#/shop/${user.assignedShop}`
      ) {
        setActiveTab(getDefaultTabForRole(user.role));
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [user]);

  useEffect(() => {
    resetScrollTop();
    const raf = window.requestAnimationFrame(() => resetScrollTop());
    return () => window.cancelAnimationFrame(raf);
  }, [activeTab]);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setCheckingSession(false);
      return;
    }

    apiRequest<{ user: User; mustChangePassword?: boolean }>('/auth/me')
      .then((res) => {
        const mergedUser = {
          ...res.user,
          mustChangePassword: Boolean(res.mustChangePassword || res.user.mustChangePassword),
        };
        setUser(mergedUser);
        const hashTab = getHashRequestedTab();
        const initialTab = isTabValidForRole(mergedUser.role, hashTab)
          ? hashTab
          : getDefaultTabForRole(mergedUser.role);
        setActiveTab(initialTab);
        const existingShop = getHashRequestedShop();
        if (!(mergedUser.role !== 'md' && existingShop && existingShop !== mergedUser.assignedShop)) {
          const targetHash = buildPortalHash(mergedUser.role, mergedUser.assignedShop, initialTab);
          if (window.location.hash !== targetHash) {
            window.history.replaceState(null, '', targetHash);
          }
        }
      })
      .catch(() => {
        setStoredToken(null);
      })
      .finally(() => {
        setCheckingSession(false);
      });
  }, []);

  const isTa = lang === 'ta';

  const navItems: NavItem[] = useMemo(() => {
    if (!user) return [];
    if (user.role === 'md') {
      return [
        { id: 'md-overview', label: 'Executive Overview', group: 'Executive Command', icon: 'dashboard' },
        { id: 'md-shops', label: 'Branches & Departments', group: 'Organization', icon: 'shops' },
        { id: 'md-admins', label: 'HR Managers', group: 'Organization', icon: 'admins' },
        { id: 'md-requests', label: 'Leave & Approvals', group: 'Governance & Finance', icon: 'requests' },
        { id: 'md-payroll', label: 'Payroll Summary', group: 'Governance & Finance', icon: 'payroll' },
        { id: 'md-reports', label: 'Reports & Analytics', group: 'Governance & Finance', icon: 'reports' },
        { id: 'md-holidays', label: 'Holidays & Notices', group: 'System Settings', icon: 'holidays' },
        { id: 'md-permissions', label: 'Roles & Settings', group: 'System Settings', icon: 'permissions' },
      ];
    }
    if (user.role === 'admin') {
      return [
        {
          id: 'adm-overview',
          label: isTa ? 'முகப்பு' : 'HR Home',
          mobileLabel: isTa ? 'முகப்பு' : 'Home',
          group: 'Core HR',
          icon: 'home',
        },
        {
          id: 'adm-employees',
          label: isTa ? 'ஊழியர்கள்' : 'Staff Directory',
          mobileLabel: isTa ? 'ஊழியர்' : 'Staff',
          group: 'Core HR',
          icon: 'workers',
        },
        {
          id: 'adm-departments',
          label: isTa ? 'துறைகள்' : 'Departments',
          group: 'Core HR',
          icon: 'departments',
        },
        {
          id: 'adm-attendance',
          label: isTa ? 'வருகைப் பதிவு' : 'Attendance',
          mobileLabel: isTa ? 'வருகை' : 'Attend',
          group: 'Workforce & Shifts',
          icon: 'attendance',
        },
        {
          id: 'adm-requests',
          label: isTa ? 'கோரிக்கைகள்' : 'Leave & Requests',
          mobileLabel: isTa ? 'கோரிக்கை' : 'Requests',
          group: 'Workforce & Shifts',
          icon: 'requests',
        },
        {
          id: 'adm-shifts',
          label: isTa ? 'ஷிப்ட்' : 'Shift Roster',
          group: 'Workforce & Shifts',
          icon: 'shifts',
        },
        {
          id: 'adm-tasks',
          label: isTa ? 'வேலைகள்' : 'Tasks & Notices',
          group: 'Workforce & Shifts',
          icon: 'tasks',
        },
        {
          id: 'adm-recruitment',
          label: isTa ? 'ஆட்சேர்ப்பு' : 'Recruitment ATS',
          group: 'Talent & Growth',
          icon: 'recruitment',
        },
        {
          id: 'adm-onboarding',
          label: isTa ? 'சேர்க்கை' : 'Onboarding',
          group: 'Talent & Growth',
          icon: 'onboarding',
        },
        {
          id: 'adm-performance',
          label: isTa ? 'செயல்திறன்' : 'Performance & KPIs',
          group: 'Talent & Growth',
          icon: 'performance',
        },
        {
          id: 'adm-documents',
          label: isTa ? 'ஆவணங்கள்' : 'Document Vault',
          group: 'Talent & Growth',
          icon: 'documents',
        },
        {
          id: 'adm-payroll',
          label: isTa ? 'சம்பளம்' : 'Shop Payroll',
          group: 'Finance & Reports',
          icon: 'payroll',
        },
        {
          id: 'adm-holidays',
          label: isTa ? 'விடுமுறை' : 'Holidays',
          group: 'Finance & Reports',
          icon: 'holidays',
        },
        {
          id: 'adm-reports',
          label: isTa ? 'அறிக்கைகள்' : 'Shop Reports',
          mobileLabel: isTa ? 'அறிக்கை' : 'Reports',
          group: 'Finance & Reports',
          icon: 'reports',
        },
      ];
    }
    return [
      {
        id: 'wrk-overview',
        label: isTa ? 'முகப்பு' : 'Home',
        mobileLabel: isTa ? 'முகப்பு' : 'Home',
        group: 'Overview',
        icon: 'home',
      },
      {
        id: 'wrk-calendar',
        label: isTa ? 'நாட்காட்டி' : 'Calendar & Log',
        mobileLabel: isTa ? 'நாட்காட்டி' : 'Calendar',
        group: 'Attendance',
        icon: 'calendar',
      },
      {
        id: 'wrk-shifts',
        label: isTa ? 'என் ஷிப்ட்' : 'Shift & Office',
        group: 'Attendance',
        icon: 'shifts',
      },
      {
        id: 'wrk-requests',
        label: isTa ? 'விடுப்பு / பதிவு' : 'Leave & Requests',
        mobileLabel: isTa ? 'கோரிக்கை' : 'Requests',
        group: 'Requests & Work',
        icon: 'requests',
      },
      {
        id: 'wrk-tasks',
        label: isTa ? 'என் வேலைகள்' : 'My Tasks',
        mobileLabel: isTa ? 'வேலை' : 'Tasks',
        group: 'Requests & Work',
        icon: 'tasks',
      },
      {
        id: 'wrk-payroll',
        label: isTa ? 'சம்பளம்' : 'Salary & Payslips',
        mobileLabel: isTa ? 'சம்பளம்' : 'Salary',
        group: 'Pay & Company',
        icon: 'payroll',
      },
      {
        id: 'wrk-holidays',
        label: isTa ? 'விடுமுறை' : 'Holidays',
        group: 'Pay & Company',
        icon: 'holidays',
      },
      {
        id: 'wrk-growth',
        label: isTa ? 'செயல்திறன் & ஆவணம்' : 'Performance & Docs',
        group: 'Pay & Company',
        icon: 'performance',
      },
      {
        id: 'wrk-onboarding',
        label: isTa ? 'சேர்க்கை' : 'Onboarding Checklist',
        group: 'Pay & Company',
        icon: 'onboarding',
      },
      {
        id: 'wrk-profile',
        label: isTa ? 'என் சுயவிவரம்' : 'My Profile',
        group: 'Account',
        icon: 'profile',
      },
    ];
  }, [user, isTa]);

  const bottomNavItems: NavItem[] = useMemo(() => {
    if (!user) return [];
    if (user.role === 'worker') {
      return navItems.filter((n) =>
        ['wrk-overview', 'wrk-calendar', 'wrk-requests', 'wrk-payroll'].includes(n.id)
      );
    }
    if (user.role === 'admin') {
      return navItems.filter((n) =>
        ['adm-overview', 'adm-employees', 'adm-requests', 'adm-reports'].includes(n.id)
      );
    }
    return [];
  }, [user, navItems]);

  const handleNavigateTab = useCallback(
    (nextTabId: string) => {
      if (!user) return;
      const targetTab = isTabValidForRole(user.role, nextTabId)
        ? nextTabId
        : getDefaultTabForRole(user.role);
      setActiveTab(targetTab);
      const nextHash = buildPortalHash(user.role, user.assignedShop, targetTab);
      if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      }
      resetScrollTop();
    },
    [user]
  );

  const handleLoginSuccess = (
    token: string,
    loggedUser: User,
    mustChange: boolean,
    rememberMe = true
  ) => {
    setStoredToken(token, rememberMe);
    const updatedUser = { ...loggedUser, mustChangePassword: mustChange };
    const defaultTab = getDefaultTabForRole(updatedUser.role);
    setUser(updatedUser);
    setActiveTab(defaultTab);
    window.location.hash = buildPortalHash(updatedUser.role, updatedUser.assignedShop, defaultTab);
    resetScrollTop();
  };

  const handleLogout = () => {
    setStoredToken(null);
    setUser(null);
    window.history.replaceState(null, '', '#');
    resetScrollTop();
  };

  if (checkingSession) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#09090b] text-sm font-medium text-emerald-300">
        Loading Unique HRMS...
      </div>
    );
  }

  if (!user) {
    return (
      <LoginPage
        onLoginSuccess={handleLoginSuccess}
        isDark={isDark}
        onToggleTheme={() => setIsDark((p) => !p)}
        lang={lang}
        onToggleLang={() => setLang((p) => (p === 'en' ? 'ta' : 'en'))}
      />
    );
  }

  const isCrossShopBlocked =
    user.role !== 'md' && Boolean(hashShop) && hashShop !== user.assignedShop;

  return (
    <SidebarLayout
      user={user}
      navItems={navItems}
      bottomNavItems={bottomNavItems}
      activeTab={activeTab}
      onTabChange={handleNavigateTab}
      selectedDate={selectedDate}
      onDateChange={setSelectedDate}
      isDark={isDark}
      onToggleTheme={() => setIsDark((p) => !p)}
      lang={lang}
      onToggleLang={() => setLang((p) => (p === 'en' ? 'ta' : 'en'))}
      onLogout={handleLogout}
    >
      {isCrossShopBlocked ? (
        <div className="mx-auto max-w-xl rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-700">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-xl font-bold text-slate-900">Access Denied</h3>
          <p className="mt-2 text-sm text-slate-600">
            Your account is assigned to {user.assignedShop} only.
          </p>
          <button
            type="button"
            onClick={() => {
              window.location.hash = `#/shop/${user.assignedShop}`;
            }}
            className="mt-5 min-h-[48px] rounded-xl bg-emerald-300 px-5 py-2.5 text-sm font-bold text-emerald-950"
          >
            Return to My Shop
          </button>
        </div>
      ) : (
        <>
          {user.role === 'md' && (
            <MdDashboard
              user={user}
              selectedDate={selectedDate}
              onNavigateTab={handleNavigateTab}
              mode={
                activeTab === 'md-admins'
                  ? 'admins'
                  : activeTab === 'md-shops'
                  ? 'shops'
                  : activeTab === 'md-requests'
                  ? 'requests'
                  : activeTab === 'md-payroll'
                  ? 'payroll'
                  : activeTab === 'md-holidays'
                  ? 'holidays'
                  : activeTab === 'md-reports'
                  ? 'reports'
                  : activeTab === 'md-permissions'
                  ? 'permissions'
                  : 'overview'
              }
            />
          )}

          {user.role === 'admin' && (
            <ShopAdminDashboard
              user={user}
              selectedDate={selectedDate}
              lang={lang}
              onNavigateTab={handleNavigateTab}
              mode={
                activeTab === 'adm-employees'
                  ? 'employees'
                  : activeTab === 'adm-departments'
                  ? 'departments'
                  : activeTab === 'adm-attendance'
                  ? 'attendance'
                  : activeTab === 'adm-requests'
                  ? 'requests'
                  : activeTab === 'adm-shifts'
                  ? 'shifts'
                  : activeTab === 'adm-tasks'
                  ? 'tasks'
                  : activeTab === 'adm-recruitment'
                  ? 'recruitment'
                  : activeTab === 'adm-onboarding'
                  ? 'onboarding'
                  : activeTab === 'adm-performance'
                  ? 'performance'
                  : activeTab === 'adm-documents'
                  ? 'documents'
                  : activeTab === 'adm-payroll'
                  ? 'payroll'
                  : activeTab === 'adm-holidays'
                  ? 'holidays'
                  : activeTab === 'adm-reports'
                  ? 'reports'
                  : 'overview'
              }
            />
          )}

          {user.role === 'worker' && (
            <WorkerPortal
              user={user}
              selectedDate={selectedDate}
              lang={lang}
              onNavigateTab={handleNavigateTab}
              mode={
                activeTab === 'wrk-calendar'
                  ? 'calendar'
                  : activeTab === 'wrk-requests'
                  ? 'requests'
                  : activeTab === 'wrk-shifts'
                  ? 'shifts'
                  : activeTab === 'wrk-tasks'
                  ? 'tasks'
                  : activeTab === 'wrk-payroll'
                  ? 'payroll'
                  : activeTab === 'wrk-holidays'
                  ? 'holidays'
                  : activeTab === 'wrk-growth'
                  ? 'growth'
                  : activeTab === 'wrk-onboarding'
                  ? 'onboarding'
                  : activeTab === 'wrk-profile'
                  ? 'profile'
                  : 'overview'
              }
            />
          )}
        </>
      )}
    </SidebarLayout>
  );
}

export default App;
