import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Inbox,
  IndianRupee,
  KeyRound,
  Megaphone,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Store,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { apiDownloadExcel, apiRequest, getCurrentMonth } from '../lib/api';
import { exportOrganizationPdf, exportShopPdf } from '../lib/pdfExport';
import type {
  ActivityLogItem,
  AnalyticsOverview,
  AnnouncementItem,
  AnnouncementPriority,
  AttendanceRecord,
  AttendanceStatus,
  EmployeeRequest,
  OrganizationMonthlyReport,
  PayrollResponse,
  Shop,
  ShopMonthlyReport,
  User,
} from '../types';
import {
  AttendanceMixCard,
  AttendanceTrendChart,
  DepartmentBreakdownChart,
  ShopPerformanceChart,
} from './AnalyticsCharts';
import { HolidaysPanel } from './hr/HolidaysPanel';
import { PermissionsPanel } from './hr/PermissionsPanel';
import { OrgHierarchyTree } from './OrgHierarchyTree';
import { PayrollPanel } from './PayrollPanel';
import { ShopMapCard } from './ShopMapCard';
import {
  ActiveBadge,
  PriorityBadge,
  RequestStatusBadge,
} from './StatusBadge';

interface MdDashboardProps {
  user: User;
  selectedDate: string;
  onNavigateTab?: (tabId: string) => void;
  mode:
    | 'overview'
    | 'admins'
    | 'shops'
    | 'requests'
    | 'payroll'
    | 'holidays'
    | 'reports'
    | 'permissions';
}

export const MdDashboard: React.FC<MdDashboardProps> = ({
  user,
  selectedDate,
  onNavigateTab,
  mode,
}) => {
  const [snapshot, setSnapshot] = useState<Record<string, number>>({});
  const [shops, setShops] = useState<Shop[]>([]);
  const [admins, setAdmins] = useState<User[]>([]);
  const [employees, setEmployees] = useState<User[]>([]);
  const [attendances, setAttendances] = useState<AttendanceRecord[]>([]);
  const [requests, setRequests] = useState<EmployeeRequest[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [orgReport, setOrgReport] = useState<OrganizationMonthlyReport | null>(null);
  const [shopReport, setShopReport] = useState<ShopMonthlyReport | null>(null);
  const [reportMonth, setReportMonth] = useState(getCurrentMonth());
  const [reportShopCode, setReportShopCode] = useState('SHOP-05');
  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);
  const [payrollOverview, setPayrollOverview] = useState<PayrollResponse | null>(null);

  const [shopFilter, setShopFilter] = useState<string>('ALL');
  const [reqStatusFilter, setReqStatusFilter] = useState<string>('ALL');
  const [reqTypeFilter, setReqTypeFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Modals
  const [adminModal, setAdminModal] = useState<Partial<User> & { newPassword?: string } | null>(null);
  const [historyUser, setHistoryUser] = useState<User | null>(null);

  const [shopModal, setShopModal] = useState<Partial<Shop> | null>(null);
  const [selectedMapShop, setSelectedMapShop] = useState<string>('SHOP-05');

  const [reqModal, setReqModal] = useState<EmployeeRequest | null>(null);
  const [reqForm, setReqForm] = useState({
    requestedDate: '',
    endDate: '',
    proposedCheckIn: '',
    proposedCheckOut: '',
    proposedStatus: 'Present' as AttendanceStatus,
    adminRemarks: '',
  });

  const [annForm, setAnnForm] = useState({
    title: '',
    message: '',
    audience: 'all' as 'all' | 'admins' | 'workers',
    targetShop: '',
    priority: 'Important' as AnnouncementPriority,
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [
        snapRes,
        admRes,
        empRes,
        attRes,
        reqRes,
        annRes,
        logRes,
        orgRepRes,
        shopRepRes,
        analyticsRes,
        payRes,
      ] = await Promise.all([
        apiRequest<{ snapshot: Record<string, number>; shops: Shop[] }>(
          `/dashboard/snapshot?date=${encodeURIComponent(selectedDate)}`
        ),
        apiRequest<{ admins: User[] }>('/admins'),
        apiRequest<{ employees: User[] }>('/employees'),
        apiRequest<{ attendances: AttendanceRecord[] }>(
          `/attendance?date=${encodeURIComponent(selectedDate)}`
        ),
        apiRequest<{ requests: EmployeeRequest[] }>('/requests'),
        apiRequest<{ announcements: AnnouncementItem[] }>('/announcements'),
        apiRequest<{ logs: ActivityLogItem[] }>('/activity-logs'),
        apiRequest<OrganizationMonthlyReport>(
          `/reports/org?month=${encodeURIComponent(reportMonth)}`
        ),
        apiRequest<ShopMonthlyReport>(
          `/reports/shop/${encodeURIComponent(reportShopCode)}?month=${encodeURIComponent(
            reportMonth
          )}`
        ),
        apiRequest<AnalyticsOverview>('/analytics/overview'),
        apiRequest<PayrollResponse>(`/payroll?month=${encodeURIComponent(reportMonth)}`),
      ]);

      setSnapshot(snapRes.snapshot || {});
      setShops(snapRes.shops || []);
      setAdmins(admRes.admins);
      setEmployees(empRes.employees);
      setAttendances(attRes.attendances);
      setRequests(reqRes.requests);
      setAnnouncements(annRes.announcements);
      setLogs(logRes.logs);
      setOrgReport(orgRepRes);
      setShopReport(shopRepRes);
      setAnalytics(analyticsRes);
      setPayrollOverview(payRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Owner dashboard');
    } finally {
      setLoading(false);
    }
  }, [selectedDate, reportMonth, reportShopCode]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Admin CRUD
  const handleSaveAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminModal) return;
    setError('');
    try {
      if (adminModal.id) {
        await apiRequest(`/admins/${adminModal.id}`, {
          method: 'PATCH',
          body: JSON.stringify(adminModal),
        });
        showToast(`Updated Shop Admin ${adminModal.fullName}.`);
      } else {
        const res = await apiRequest<{
          admin: User;
          temporaryPassword: string;
          temporaryPin: string;
        }>('/admins', {
          method: 'POST',
          body: JSON.stringify(adminModal),
        });
        showToast(
          `Created ${res.admin.employeeId}. Initial Password: ${res.temporaryPassword} | PIN: ${res.temporaryPin}`
        );
      }
      setAdminModal(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Shop Admin');
    }
  };

  // Shop CRUD
  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopModal) return;
    setError('');
    try {
      if (shopModal.id && shopModal.shopCode) {
        await apiRequest(`/shops/${shopModal.shopCode}`, {
          method: 'PATCH',
          body: JSON.stringify(shopModal),
        });
        showToast(`Updated ${shopModal.shopCode}.`);
      } else {
        await apiRequest('/shops', {
          method: 'POST',
          body: JSON.stringify(shopModal),
        });
        showToast(`Created new shop ${shopModal.shopCode}.`);
      }
      setShopModal(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save shop');
    }
  };

  const handleToggleShopStatus = async (s: Shop) => {
    try {
      const next = s.status === 'Active' ? 'Inactive' : 'Active';
      await apiRequest(`/shops/${s.shopCode}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      showToast(`${s.shopCode} marked ${next}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle shop');
    }
  };

  // Request review
  const handleReviewRequest = async (status: 'Approved' | 'Rejected' | 'Edited') => {
    if (!reqModal) return;
    setError('');
    try {
      await apiRequest(`/requests/${reqModal.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ ...reqForm, status }),
      });
      setReqModal(null);
      showToast(`Owner marked ${reqModal.requestCode} as ${status}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update request');
    }
  };

  const handleQuickRequestDecision = async (
    reqItem: EmployeeRequest,
    decision: 'Approved' | 'Rejected'
  ) => {
    setError('');
    try {
      await apiRequest(`/requests/${reqItem.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: decision,
          adminRemarks: `MD ${decision} (${user.fullName})`,
        }),
      });
      showToast(`${reqItem.requestCode} marked as ${decision} & auto-applied.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process request');
    }
  };

  // Executive Broadcast Announcements
  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/announcements', {
        method: 'POST',
        body: JSON.stringify({
          ...annForm,
          targetShop: annForm.targetShop || null,
        }),
      });
      setAnnForm({ title: '', message: '', audience: 'all', targetShop: '', priority: 'Important' });
      showToast('Announcement broadcast published.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish announcement');
    }
  };

  // Reports
  const handleOrgPdf = async () => {
    if (!orgReport) return;
    exportOrganizationPdf(orgReport);
    await apiRequest('/reports/log-pdf', {
      method: 'POST',
      body: JSON.stringify({ scope: 'org', month: reportMonth }),
    }).catch(() => {});
    showToast('Downloaded Complete Organization PDF.');
    loadData();
  };

  const handleOrgExcel = async () => {
    try {
      await apiDownloadExcel(
        `/reports/org/excel?month=${encodeURIComponent(reportMonth)}`,
        `Unique_HRMS_Organization_Report_${reportMonth}.xlsx`
      );
      showToast('Downloaded Complete Organization 4-Sheet Excel (.xlsx).');
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Excel export failed');
    }
  };

  const handleShopPdf = async () => {
    if (!shopReport) return;
    exportShopPdf(shopReport);
    await apiRequest('/reports/log-pdf', {
      method: 'POST',
      body: JSON.stringify({ scope: 'shop', shopCode: reportShopCode, month: reportMonth }),
    }).catch(() => {});
    showToast(`Downloaded ${reportShopCode} PDF.`);
    loadData();
  };

  const handleShopExcel = async () => {
    try {
      await apiDownloadExcel(
        `/reports/shop/${encodeURIComponent(reportShopCode)}/excel?month=${encodeURIComponent(
          reportMonth
        )}`,
        `Unique_HRMS_${reportShopCode}_Report_${reportMonth}.xlsx`
      );
      showToast(`Downloaded ${reportShopCode} 3-Sheet Excel (.xlsx).`);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Shop Excel export failed');
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading Unique HRMS Owner (MD) Command Suite...
      </div>
    );
  }

  const filteredRequests = requests.filter((r) => {
    if (shopFilter !== 'ALL' && r.shop !== shopFilter) return false;
    if (reqStatusFilter !== 'ALL' && r.status !== reqStatusFilter) return false;
    if (reqTypeFilter !== 'ALL' && r.requestType !== reqTypeFilter) return false;
    return true;
  });
  const activeMapShop = shops.find((s) => s.shopCode === selectedMapShop) || shops[0];

  const activeWorkersCount = snapshot.activeEmployees ?? employees.filter((e) => e.status === 'Active').length;
  const presentTodayCount = snapshot.presentToday ?? attendances.filter((a) => a.status === 'Present' || a.status === 'Late').length;
  const lateTodayCount = attendances.filter((a) => a.status === 'Late').length;
  const absentTodayCount = attendances.filter((a) => a.status === 'Absent').length;
  const mispunchesCount = snapshot.mispunchesToday ?? attendances.filter((a) => a.isMispunch).length;
  const pendingReqsCount = snapshot.pendingRequests ?? requests.filter((r) => r.status === 'Pending').length;
  const presentPct =
    activeWorkersCount > 0 ? Math.min(100, Math.round((presentTodayCount / activeWorkersCount) * 100)) : 0;
  const mdRingCirc = 2 * Math.PI * 30;
  const mdRingOffset = mdRingCirc - (presentPct / 100) * mdRingCirc;
  const mdFirstName = user.fullName.split(' ')[0];
  const mdHour = new Date().getHours();
  const mdGreeting =
    mdHour < 12 ? 'Good morning' : mdHour < 17 ? 'Good afternoon' : 'Good evening';

  const kpiCards = [
    {
      tab: 'md-shops',
      label: 'Branches / Shops',
      value: snapshot.totalShops ?? 10,
      subtext: `${snapshot.activeShops ?? 10} active retail hubs`,
      icon: <Store className="h-4 w-4 sm:h-5 sm:w-5" />,
      accentCls: 'bg-zinc-500/10 text-zinc-400 ring-zinc-500/20',
    },
    {
      tab: 'md-admins',
      label: 'HR Managers',
      value: snapshot.totalAdmins ?? 10,
      subtext: '1 active manager per branch',
      icon: <UserCog className="h-4 w-4 sm:h-5 sm:w-5" />,
      accentCls: 'bg-emerald-500/10 text-emerald-400 ring-emerald-500/20',
    },
    {
      tab: 'md-shops',
      label: 'Total Workforce',
      value: snapshot.totalEmployees ?? 64,
      subtext: `${activeWorkersCount} active • ${analytics?.summary?.totalDepartments ?? 6} depts`,
      icon: <Users className="h-4 w-4 sm:h-5 sm:w-5" />,
      accentCls: 'bg-emerald-500/15 text-emerald-400 ring-emerald-500/25',
    },
    {
      tab: 'md-reports',
      label: 'Company Attendance',
      value: `${presentPct}%`,
      subtext: `${presentTodayCount} present • ${lateTodayCount} late • ${absentTodayCount} abs`,
      icon: <CalendarCheck className="h-4 w-4 sm:h-5 sm:w-5" />,
      accentCls: 'bg-teal-500/10 text-teal-400 ring-teal-500/20',
    },
    {
      tab: 'md-requests',
      label: 'Leave Statistics',
      value: requests.filter((r) => r.requestType === 'Leave').length,
      subtext: `${requests.filter((r) => r.status === 'Approved').length} approved • ${pendingReqsCount} pending`,
      icon: <Inbox className="h-4 w-4 sm:h-5 sm:w-5" />,
      accentCls: 'bg-amber-500/10 text-amber-400 ring-amber-500/20',
    },
    {
      tab: 'md-reports',
      label: 'Attendance Logs',
      value: snapshot.totalAttendanceLogs ?? 420,
      subtext: `${mispunchesCount} mispunches reported`,
      icon: <AlertTriangle className="h-4 w-4 sm:h-5 sm:w-5" />,
      accentCls: 'bg-rose-500/10 text-rose-400 ring-rose-500/20',
    },
    {
      tab: 'md-payroll',
      label: 'Company Net Payroll',
      value: payrollOverview
        ? `₹${Math.round((payrollOverview.totals.totalNet / 100000) * 100) / 100}L`
        : '—',
      subtext: payrollOverview
        ? `₹${payrollOverview.totals.totalNet.toLocaleString('en-IN')} (${payrollOverview.count} staff)`
        : reportMonth,
      icon: <IndianRupee className="h-4 w-4 sm:h-5 sm:w-5" />,
      accentCls: 'bg-emerald-500/15 text-emerald-400 ring-emerald-500/25',
    },
    {
      tab: 'md-permissions',
      label: 'System Governance',
      value: 'RBAC',
      subtext: '3 roles • audit & access policies',
      icon: <ShieldCheck className="h-4 w-4 sm:h-5 sm:w-5" />,
      accentCls: 'bg-emerald-500/10 text-emerald-400 ring-emerald-500/20',
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-6">
      {toast && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          {toast}
        </div>
      )}
      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border-2 border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {mode !== 'overview' && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onNavigateTab?.('md-overview')}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-emerald-400/50"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-emerald-500" />
            <span>Back to Overview</span>
          </button>
        </div>
      )}

      {mode === 'overview' && (
        <>
          {/* Executive Command Hero Banner */}
          <div className="overflow-hidden rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-[#0b261b] via-[#103827] to-[#165339] p-4 sm:p-6 text-white shadow-xl">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-1 text-[10px] font-bold tracking-widest text-emerald-200 uppercase">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-300" />
                LIVE EXECUTIVE COMMAND • {selectedDate}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-100">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                Full 10-Shop Governance
              </span>
            </div>

            <div>
              <h3 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                {mdGreeting}, {mdFirstName}
              </h3>
              <p className="mt-1 text-xs text-emerald-100/80">
                {user.fullName} ({user.employeeId}) — Managing {snapshot.totalShops ?? 10} retail
                branches, {snapshot.totalAdmins ?? 10} HR Managers, and {snapshot.totalEmployees ?? 64}{' '}
                employees.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1.5 pt-1 sm:flex sm:flex-wrap sm:items-center sm:gap-2">
              <span className="rounded-full bg-white/10 px-2.5 py-1 text-center text-[11px] font-semibold text-emerald-100 sm:px-3 sm:text-xs">
                {presentTodayCount} checked in
              </span>
              <span className="rounded-full bg-amber-400/20 px-2.5 py-1 text-center text-[11px] font-semibold text-amber-200 sm:px-3 sm:text-xs">
                {lateTodayCount} late
              </span>
              <span className="rounded-full bg-rose-400/20 px-2.5 py-1 text-center text-[11px] font-semibold text-rose-200 sm:px-3 sm:text-xs">
                {absentTodayCount} abs • {mispunchesCount} misp.
              </span>
              <span className="rounded-full bg-sky-400/20 px-2.5 py-1 text-center text-[11px] font-semibold text-sky-200 sm:px-3 sm:text-xs">
                {pendingReqsCount} pending
              </span>
            </div>
          </div>

          {/* Right Live Attendance Ring + Direct Exports */}
          <div className="flex w-full flex-col items-stretch gap-3 lg:w-auto lg:shrink-0 lg:items-end">
            <div className="flex w-full items-center gap-3.5 rounded-2xl border border-white/15 bg-black/20 px-3.5 py-3 backdrop-blur-xs sm:w-auto sm:gap-4 sm:px-4">
              <div className="relative h-14 w-14 shrink-0 sm:h-16 sm:w-16">
                <svg viewBox="0 0 72 72" className="h-full w-full -rotate-90">
                  <circle
                    cx="36"
                    cy="36"
                    r="30"
                    fill="transparent"
                    stroke="rgba(255,255,255,0.18)"
                    strokeWidth="6"
                  />
                  <circle
                    cx="36"
                    cy="36"
                    r="30"
                    fill="transparent"
                    stroke="#6ee7b7"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={mdRingCirc}
                    strokeDashoffset={mdRingOffset}
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center text-xs font-extrabold tabular-nums sm:text-sm">
                  {presentPct}%
                </div>
              </div>
              <div className="min-w-0 text-xs">
                <p className="text-[10px] font-bold tracking-wider text-emerald-200/80 uppercase">
                  Org Attendance
                </p>
                <p className="mt-0.5 text-base font-extrabold">
                  {presentTodayCount} / {activeWorkersCount}
                </p>
                <p className="text-[11px] text-emerald-100/75">Active present today</p>
              </div>
            </div>

            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={handleOrgPdf}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-300 px-3 py-2 text-xs font-bold text-emerald-950 transition hover:bg-emerald-200 sm:min-h-[38px] sm:w-auto sm:px-3.5"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span>Org PDF</span>
              </button>
              <button
                type="button"
                onClick={handleOrgExcel}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white backdrop-blur-xs transition hover:bg-white/20 sm:min-h-[38px] sm:w-auto sm:px-3.5"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                <span className="truncate">Org Excel (.xlsx)</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Executive Quick Action Bar */}
      <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-2">
        <button
          type="button"
          onClick={() => onNavigateTab?.('md-admins')}
          className="inline-flex min-h-[44px] w-full items-center justify-start gap-1.5 rounded-xl bg-emerald-300 px-2.5 py-1.5 text-left text-[11px] leading-tight font-bold text-emerald-950 shadow-xs transition hover:bg-emerald-200 sm:min-h-[38px] sm:w-auto sm:gap-2 sm:px-3.5 sm:text-xs"
        >
          <UserCog className="h-3.5 w-3.5 shrink-0" />
          <span>HR Managers ({snapshot.totalAdmins ?? 10})</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab?.('md-shops')}
          className="inline-flex min-h-[44px] w-full items-center justify-start gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-left text-[11px] leading-tight font-semibold text-slate-800 transition hover:border-emerald-400/50 sm:min-h-[38px] sm:w-auto sm:gap-2 sm:px-3.5 sm:text-xs"
        >
          <Store className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
          <span>Branches &amp; Depts</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab?.('md-requests')}
          className="inline-flex min-h-[44px] w-full items-center justify-start gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-left text-[11px] leading-tight font-semibold text-slate-800 transition hover:border-emerald-400/50 sm:min-h-[38px] sm:w-auto sm:gap-2 sm:px-3.5 sm:text-xs"
        >
          <Clock className="h-3.5 w-3.5 shrink-0 text-amber-500" />
          <span>Pending Approvals ({pendingReqsCount})</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab?.('md-payroll')}
          className="inline-flex min-h-[44px] w-full items-center justify-start gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-left text-[11px] leading-tight font-semibold text-slate-800 transition hover:border-emerald-400/50 sm:min-h-[38px] sm:w-auto sm:gap-2 sm:px-3.5 sm:text-xs"
        >
          <IndianRupee className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
          <span>Payroll Summary</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab?.('md-reports')}
          className="inline-flex min-h-[44px] w-full items-center justify-start gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-left text-[11px] leading-tight font-semibold text-slate-800 transition hover:border-emerald-400/50 sm:min-h-[38px] sm:w-auto sm:gap-2 sm:px-3.5 sm:text-xs"
        >
          <Activity className="h-3.5 w-3.5 shrink-0 text-sky-500" />
          <span>Reports &amp; Analytics</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab?.('md-permissions')}
          className="inline-flex min-h-[44px] w-full items-center justify-start gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-left text-[11px] leading-tight font-semibold text-slate-800 transition hover:border-emerald-400/50 sm:min-h-[38px] sm:w-auto sm:gap-2 sm:px-3.5 sm:text-xs"
        >
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-violet-500" />
          <span>Roles &amp; Settings</span>
        </button>
      </div>

      {/* Executive Alert Strip when approvals or mispunches need attention */}
      {(pendingReqsCount > 0 || mispunchesCount > 0) && mode === 'overview' && (
        <div className="flex flex-col gap-2.5 rounded-2xl border border-amber-300/60 bg-amber-50 px-3.5 py-3 text-xs font-semibold text-amber-800 sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <div className="flex items-start gap-2 sm:items-center">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500 sm:mt-0" />
            <span className="leading-relaxed">
              <strong>{pendingReqsCount}</strong> pending leave/punch approvals and{' '}
              <strong>{mispunchesCount}</strong> open mispunches logged across branches.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab?.('md-requests')}
            className="inline-flex min-h-[38px] w-full shrink-0 items-center justify-center gap-1.5 rounded-xl bg-amber-400/30 px-3.5 py-1.5 font-bold hover:bg-amber-400/45 sm:min-h-0 sm:w-auto sm:rounded-lg sm:py-1"
          >
            <span>Review Approvals</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Executive 8-Card Bento KPI Grid (2x4 mobile, 4x2 desktop) */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        {kpiCards.map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => onNavigateTab?.(card.tab)}
            className="group flex h-full w-full flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3 text-left shadow-xs transition-all hover:border-emerald-400/40 hover:shadow-md sm:p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase leading-tight sm:text-[11px]">
                {card.label}
              </p>
              <div
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-1 transition-transform group-hover:scale-105 sm:h-10 sm:w-10 sm:rounded-xl ${card.accentCls}`}
              >
                {card.icon}
              </div>
            </div>
            <div className="mt-2 sm:mt-1.5">
              <p className="text-xl font-bold tracking-tight tabular-nums text-slate-900 sm:text-2xl">
                {card.value}
              </p>
              <p className="mt-0.5 text-[11px] leading-snug text-slate-500 sm:mt-1 sm:text-xs">
                {card.subtext}
              </p>
            </div>
          </button>
        ))}
      </div>
        </>
      )}

      {/* Shop Filter Bar for sub-views */}
      {['requests', 'payroll'].includes(mode) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-2xs">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <span>Filter by Branch:</span>
            <select
              value={shopFilter}
              onChange={(e) => setShopFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold"
            >
              <option value="ALL">All 10 Branches</option>
              {shops.map((s) => (
                <option key={s.shopCode} value={s.shopCode}>
                  {s.shopCode} — {s.shopName}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {mode === 'overview' && (
        <>
          {/* Executive Visual Analytics */}
          <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
            <ShopPerformanceChart shops={shops} />
            <AttendanceMixCard
              attendances={attendances}
              title={`Organization Attendance Mix (${selectedDate})`}
            />
          </div>

          {analytics && (
            <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
              <AttendanceTrendChart trend={analytics.trend} />
              <DepartmentBreakdownChart departments={analytics.departmentBreakdown} />
            </div>
          )}

          {/* Section 04: All 10 Shops Access Isolation Directory */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-bold text-slate-900">
                All 10 Shops Access Isolation Directory (Live Snapshot)
              </h3>
              <p className="text-xs text-slate-500">
                Every shop has max 1 active Admin enforced by unique constraint. Counts are
                computed dynamically from the database.
              </p>
            </div>
            {/* Mobile Cards (< 768px) */}
            <div className="divide-y divide-slate-200 md:hidden">
              {shops.map((s) => {
                const ag = s.aggregates;
                return (
                  <div key={s.id} className="space-y-1.5 p-4 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-slate-900">{s.shopCode}</span>
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                        ONLY {s.shopCode}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-slate-900">
                      {s.shopName} ({s.city})
                    </p>
                    <p className="text-slate-600">
                      Admin: <strong>{ag?.admin?.fullName || 'Unassigned'}</strong>
                    </p>
                    <p className="text-slate-600">
                      Workers: <strong>{ag?.totalWorkers ?? 0}</strong> ({ag?.activeWorkers ?? 0} act) •
                      Tasks: <strong>{ag?.tasksDone ?? 0}/{ag?.tasksTotal ?? 0}</strong>
                    </p>
                  </div>
                );
              })}
            </div>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-900 text-xs text-white uppercase">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Shop Name</th>
                    <th className="px-4 py-3">Assigned Admin</th>
                    <th className="px-4 py-3">Admin Login Email</th>
                    <th className="px-4 py-3">Allowed Scope</th>
                    <th className="px-4 py-3">Workers</th>
                    <th className="px-4 py-3">Tasks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {shops.map((s) => {
                    const ag = s.aggregates;
                    return (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-bold text-slate-900">
                          {s.shopCode}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-slate-900">
                          {s.shopName}
                          <span className="block text-[11px] font-normal text-slate-500">
                            {s.city}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-slate-800">
                          {ag?.admin?.fullName || 'Unassigned'}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">
                          {ag?.admin?.email || '—'}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span className="inline-block whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                            ONLY {s.shopCode}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-slate-800">
                          {ag?.totalWorkers ?? 0} ({ag?.activeWorkers ?? 0} act)
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-slate-800">
                          {ag?.tasksDone ?? 0}/{ag?.tasksTotal ?? 0} done
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Interactive 3-Tier Org Chart */}
          <OrgHierarchyTree selectedDate={selectedDate} />

          {/* Pending Requests & Mispunches Quick Action */}
          <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
              <h4 className="text-sm font-bold text-slate-900">
                Recent Employee Requests ({requests.filter((r) => r.status === 'Pending').length} Pending)
              </h4>
              <div className="mt-3 space-y-2.5">
                {requests.slice(0, 5).map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-col gap-2.5 rounded-xl bg-slate-50 p-3 text-xs ring-1 ring-slate-200 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900">
                        {r.requestCode} • {r.shop} • {r.employeeName} ({r.requestType})
                      </p>
                      <p className="mt-0.5 text-slate-600">{r.reason}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setReqModal(r);
                        setReqForm({
                          requestedDate: r.requestedDate,
                          endDate: r.endDate || r.requestedDate,
                          proposedCheckIn: r.proposedCheckIn || '',
                          proposedCheckOut: r.proposedCheckOut || '',
                          proposedStatus:
                            r.proposedStatus || (r.requestType === 'Leave' ? 'Leave' : 'Present'),
                          adminRemarks: r.adminRemarks || '',
                        });
                      }}
                      className="min-h-[38px] w-full shrink-0 rounded-lg bg-blue-700 px-3 py-1.5 font-semibold text-white hover:bg-blue-800 sm:min-h-0 sm:w-auto"
                    >
                      Review
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
              <h4 className="text-sm font-bold text-slate-900">
                Recent Organization Audit Trail (ActivityLog)
              </h4>
              <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
                {logs.slice(0, 8).map((l) => (
                  <div
                    key={l.id}
                    className="flex flex-col gap-1 rounded-lg bg-slate-50 px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-2"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-[10px] font-bold text-blue-800">
                        {l.action}
                      </span>{' '}
                      <span className="text-slate-800">{l.description}</span>
                    </div>
                    <span className="shrink-0 text-[10px] font-semibold text-slate-400">
                      {l.shop || 'ORG'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {mode === 'admins' && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Shop Admins Management ({admins.length}) — Owner (MD) Only
              </h3>
              <p className="text-xs text-slate-500">
                Edit Admin details, reset passwords (revokes JWT), reassign shops (auto-syncs
                workers&apos; reportingAdmin), or add Admins.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setAdminModal({
                  fullName: '',
                  email: '',
                  phone: '',
                  assignedShop: 'SHOP-01',
                  salary: 78000,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Plus className="h-4 w-4" />
              <span>Add Shop Admin</span>
            </button>
          </div>
          {/* Mobile Admin Cards (< 768px) */}
          <div className="divide-y divide-slate-200 md:hidden">
            {admins.map((adm) => (
              <div key={adm.id} className="space-y-2.5 p-4 text-xs">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{adm.fullName}</p>
                    <p className="font-mono text-slate-500">
                      {adm.employeeId} • {adm.assignedShop}
                    </p>
                    <p className="text-slate-600">{adm.email}</p>
                  </div>
                  <ActiveBadge status={adm.status} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAdminModal({ ...adm, newPassword: '' })}
                    className="min-h-[48px] rounded-xl border border-slate-300 bg-slate-50 font-bold text-slate-800"
                  >
                    Edit / Reassign
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryUser(adm)}
                    className="min-h-[48px] rounded-xl border border-blue-200 bg-blue-50 font-bold text-blue-800"
                  >
                    History
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-900 text-xs text-white uppercase">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Admin Name</th>
                  <th className="px-4 py-3">Email &amp; Phone</th>
                  <th className="px-4 py-3">Assigned Shop</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {admins.map((adm) => (
                  <tr key={adm.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-bold">{adm.employeeId}</td>
                    <td className="px-4 py-3 text-xs font-bold text-slate-900">{adm.fullName}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {adm.email}
                      <span className="block text-[11px] text-slate-400">{adm.phone}</span>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-blue-800">
                      {adm.assignedShop} ({adm.shopName})
                    </td>
                    <td className="px-4 py-3">
                      <ActiveBadge status={adm.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setAdminModal({ ...adm, newPassword: '' })}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          <span>Edit / Reset Pwd / Reassign</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setHistoryUser(adm)}
                          className="rounded-lg border border-blue-200 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                        >
                          History
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {mode === 'shops' && (
        <div className="space-y-6">
          {analytics?.departmentBreakdown && analytics.departmentBreakdown.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Company-Wide Department Overview ({analytics.departmentBreakdown.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Executive headcount &amp; monthly payroll distribution across departments.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {analytics.departmentBreakdown.map((dept) => (
                  <div
                    key={dept.name}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs"
                  >
                    <p className="font-bold text-slate-900">{dept.name}</p>
                    <div className="mt-1.5 flex items-center justify-between text-slate-600">
                      <span>{dept.count} staff</span>
                      <span className="font-mono font-bold text-emerald-700">
                        {Math.round((dept.count / Math.max(1, employees.length)) * 100)}% share
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <span>Preview GPS Pin:</span>
              <select
                value={selectedMapShop}
                onChange={(e) => setSelectedMapShop(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold"
              >
                {shops.map((s) => (
                  <option key={s.shopCode} value={s.shopCode}>
                    {s.shopCode} — {s.shopName}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() =>
                setShopModal({
                  shopCode: `SHOP-${String(shops.length + 1).padStart(2, '0')}`,
                  shopName: '',
                  city: '',
                  address: '',
                  contactNumber: '',
                  location: { lat: 13.0827, lng: 80.2707, geofenceRadiusMeters: 150 },
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Plus className="h-4 w-4" />
              <span>Create Shop</span>
            </button>
          </div>

          {activeMapShop && (
            <ShopMapCard
              shopCode={activeMapShop.shopCode}
              shopName={activeMapShop.shopName}
              shopLocation={activeMapShop.location}
            />
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {shops.map((s) => (
              <div
                key={s.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-blue-800">
                        {s.shopCode}
                      </span>
                      <ActiveBadge status={s.status} />
                    </div>
                    <h4 className="mt-1 text-sm font-bold text-slate-900">{s.shopName}</h4>
                    <p className="text-xs text-slate-600">
                      {s.address} ({s.city})
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      GPS: {s.location?.lat}, {s.location?.lng} • Geofence:{' '}
                      {s.location?.geofenceRadiusMeters || 150}m
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:flex-col sm:gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShopModal({ ...s })}
                      className="min-h-[38px] rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold hover:bg-slate-100 sm:min-h-0"
                    >
                      Edit / GPS
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleShopStatus(s)}
                      className="min-h-[38px] rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100 sm:min-h-0"
                    >
                      Toggle Status
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {mode === 'requests' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <p className="text-[11px] font-bold uppercase text-slate-500">Total Requests</p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900">{requests.length}</p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-2xs">
              <p className="text-[11px] font-bold uppercase text-amber-800">Pending Review</p>
              <p className="mt-1 text-2xl font-extrabold text-amber-900">{pendingReqsCount}</p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 shadow-2xs">
              <p className="text-[11px] font-bold uppercase text-emerald-800">Approved</p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-900">
                {requests.filter((r) => r.status === 'Approved').length}
              </p>
            </div>
            <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 shadow-2xs">
              <p className="text-[11px] font-bold uppercase text-sky-800">Leave Requests</p>
              <p className="mt-1 text-2xl font-extrabold text-sky-900">
                {requests.filter((r) => r.requestType === 'Leave').length}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Leave &amp; Executive Approvals Across 10 Branches ({filteredRequests.length})
                </h3>
                <p className="text-xs text-slate-500">
                  MD can review leave statistics, 1-click approve/reject, or override requests
                  organization-wide.
                </p>
              </div>
            <div className="flex flex-wrap gap-1.5">
              {['ALL', 'Pending', 'Approved', 'Rejected'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setReqStatusFilter(st)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                    reqStatusFilter === st
                      ? 'bg-emerald-300 font-bold text-emerald-950'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {st}
                </button>
              ))}
              {['ALL', 'Leave', 'Mispunch', 'Permission', 'Week Off'].map((tp) => (
                <button
                  key={tp}
                  type="button"
                  onClick={() => setReqTypeFilter(tp)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                    reqTypeFilter === tp
                      ? 'bg-slate-900 font-bold text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {tp === 'ALL' ? 'All Types' : tp}
                </button>
              ))}
            </div>
          </div>
          <div className="divide-y divide-slate-200">
            {filteredRequests.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-blue-800">
                      {r.requestCode}
                    </span>
                    <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {r.shop}
                    </span>
                    <span className="text-sm font-bold text-slate-900">{r.employeeName}</span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold">
                      {r.requestType}
                    </span>
                    <RequestStatusBadge status={r.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    Date: {r.requestedDate}
                    {r.endDate && r.endDate !== r.requestedDate ? ` → ${r.endDate}` : ''}
                    {(r.proposedCheckIn || r.proposedCheckOut) &&
                      ` • Proposed: ${r.proposedCheckIn || '--'} to ${r.proposedCheckOut || '--'}`}
                  </p>
                  <p className="mt-1 text-xs text-slate-800">{r.reason}</p>
                </div>
                <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
                  {r.status === 'Pending' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleQuickRequestDecision(r, 'Approved')}
                        className="min-h-[42px] rounded-xl bg-[#15803d] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#166534] sm:min-h-0"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickRequestDecision(r, 'Rejected')}
                        className="min-h-[42px] rounded-xl bg-[#b91c1c] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#991b1b] sm:min-h-0"
                      >
                        Reject
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setReqModal(r);
                      setReqForm({
                        requestedDate: r.requestedDate,
                        endDate: r.endDate || r.requestedDate,
                        proposedCheckIn: r.proposedCheckIn || '',
                        proposedCheckOut: r.proposedCheckOut || '',
                        proposedStatus:
                          r.proposedStatus || (r.requestType === 'Leave' ? 'Leave' : 'Present'),
                        adminRemarks: r.adminRemarks || '',
                      });
                    }}
                    className={`min-h-[42px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 sm:min-h-0 ${
                      r.status === 'Pending' ? 'col-span-2 sm:col-span-1' : 'col-span-2 sm:w-auto'
                    }`}
                  >
                    Edit / Override
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
        </div>
      )}

      {mode === 'payroll' && <PayrollPanel role="md" shopFilter={shopFilter} />}

      {mode === 'holidays' && (
        <div className="space-y-6">
          <HolidaysPanel role="md" onNotify={showToast} />

          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-blue-700" />
              <h3 className="text-base font-bold text-slate-900">
                Executive Broadcast Announcements ({announcements.length})
              </h3>
            </div>
            <form onSubmit={handleCreateAnnouncement} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Announcement title"
                value={annForm.title}
                onChange={(e) => setAnnForm((p) => ({ ...p, title: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <textarea
                required
                rows={2}
                placeholder="Announcement message"
                value={annForm.message}
                onChange={(e) => setAnnForm((p) => ({ ...p, message: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 p-3 text-sm"
              />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <select
                  value={annForm.audience}
                  onChange={(e) =>
                    setAnnForm((p) => ({
                      ...p,
                      audience: e.target.value as 'all' | 'admins' | 'workers',
                    }))
                  }
                  className="rounded-xl border border-slate-300 px-2 py-2 text-xs"
                >
                  <option value="all">All Roles</option>
                  <option value="admins">HR Managers Only</option>
                  <option value="workers">Workers Only</option>
                </select>
                <select
                  value={annForm.targetShop}
                  onChange={(e) => setAnnForm((p) => ({ ...p, targetShop: e.target.value }))}
                  className="rounded-xl border border-slate-300 px-2 py-2 text-xs"
                >
                  <option value="">All 10 Branches</option>
                  {shops.map((s) => (
                    <option key={s.shopCode} value={s.shopCode}>
                      {s.shopCode}
                    </option>
                  ))}
                </select>
                <select
                  value={annForm.priority}
                  onChange={(e) =>
                    setAnnForm((p) => ({
                      ...p,
                      priority: e.target.value as AnnouncementPriority,
                    }))
                  }
                  className="rounded-xl border border-slate-300 px-2 py-2 text-xs"
                >
                  <option value="Normal">Normal</option>
                  <option value="Important">Important</option>
                  <option value="Urgent">Urgent</option>
                </select>
              </div>
              <button
                type="submit"
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Broadcast Announcement
              </button>
            </form>

            <div className="space-y-2 border-t border-slate-200 pt-3">
              {announcements.map((a) => (
                <div key={a.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <PriorityBadge priority={a.priority} />
                    <span className="text-[11px] font-semibold text-slate-500">
                      {a.targetShop || 'Org-Wide'} • {a.audience}
                    </span>
                  </div>
                  <p className="mt-1 font-bold text-slate-900">{a.title}</p>
                  <p className="text-slate-600">{a.message}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {mode === 'permissions' && <PermissionsPanel role="md" onNotify={showToast} />}

      {mode === 'reports' && (
        <div className="space-y-6">
          {/* Organization + Individual Shop Export Controls */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-base font-bold text-slate-900">
                Complete Organization Reports (Owner Only)
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Cover banner, KPIs, 10-shop distribution, dept breakdown, hierarchy PDF + 4-sheet
                styled Excel (.xlsx).
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <input
                  type="month"
                  value={reportMonth}
                  onChange={(e) => setReportMonth(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
                />
                <button
                  type="button"
                  onClick={handleOrgPdf}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  <Download className="h-4 w-4" />
                  <span>Org PDF (.pdf)</span>
                </button>
                <button
                  type="button"
                  onClick={handleOrgExcel}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>Org Excel (.xlsx)</span>
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-base font-bold text-slate-900">
                Individual Shop Reports (Any Shop)
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Shop &amp; Admin profile, employee roster with monthly P/L/A counts PDF + 3-sheet
                styled Excel (.xlsx).
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <select
                  value={reportShopCode}
                  onChange={(e) => setReportShopCode(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold"
                >
                  {shops.map((s) => (
                    <option key={s.shopCode} value={s.shopCode}>
                      {s.shopCode} — {s.shopName}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleShopPdf}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Download className="h-4 w-4" />
                  <span>Shop PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleShopExcel}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>Shop Excel</span>
                </button>
              </div>
            </div>
          </div>

          {/* Live Organization Audit Log */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
              <Activity className="h-4 w-4 text-blue-700" />
              <h4 className="text-sm font-bold text-slate-900">
                Organization-Wide Audit Trail (ActivityLog — {logs.length} records)
              </h4>
            </div>
            <div className="mt-3 max-h-80 space-y-2 overflow-y-auto">
              {logs.map((l) => (
                <div
                  key={l.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono text-[10px] font-bold text-blue-800">
                      {l.action}
                    </span>{' '}
                    <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-slate-200">
                      {l.shop || 'ORG'}
                    </span>{' '}
                    <span className="text-slate-800">{l.description}</span>
                  </div>
                  <span className="text-[10px] text-slate-400">
                    {new Date(l.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Admin Edit / Password Reset / Reassign Modal */}
      {adminModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h4 className="text-base font-bold text-slate-900">
                {adminModal.id ? `Edit Admin (${adminModal.employeeId})` : 'Create Shop Admin'}
              </h4>
              <button type="button" onClick={() => setAdminModal(null)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSaveAdmin} className="mt-4 space-y-3">
              <input
                type="text"
                required
                placeholder="Full Name"
                value={adminModal.fullName || ''}
                onChange={(e) => setAdminModal((p) => ({ ...p, fullName: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="email"
                required
                placeholder="Email"
                value={adminModal.email || ''}
                onChange={(e) => setAdminModal((p) => ({ ...p, email: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Phone"
                value={adminModal.phone || ''}
                onChange={(e) => setAdminModal((p) => ({ ...p, phone: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={adminModal.assignedShop || 'SHOP-01'}
                onChange={(e) => setAdminModal((p) => ({ ...p, assignedShop: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                {shops.map((s) => (
                  <option key={s.shopCode} value={s.shopCode}>
                    {s.shopCode} — {s.shopName}
                  </option>
                ))}
              </select>
              {adminModal.id && (
                <>
                  <select
                    value={adminModal.status || 'Active'}
                    onChange={(e) =>
                      setAdminModal((p) => ({
                        ...p,
                        status: e.target.value as 'Active' | 'Inactive',
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                  <input
                    type="password"
                    placeholder="Reset Password (optional, min 6 chars)"
                    value={adminModal.newPassword || ''}
                    onChange={(e) => setAdminModal((p) => ({ ...p, newPassword: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdminModal(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Save Shop Admin
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* History Modal (HR Managers) */}
      {historyUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h4 className="text-base font-bold text-slate-900">
                {historyUser.fullName} — Career History
              </h4>
              <button type="button" onClick={() => setHistoryUser(null)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <div className="mt-4 max-h-72 space-y-2.5 overflow-y-auto">
              {(historyUser.employmentHistory || []).map((h, i) => (
                <div key={i} className="rounded-xl bg-slate-50 p-3 text-xs ring-1 ring-slate-200">
                  <div className="flex justify-between font-bold">
                    <span>{h.event}</span>
                    <span className="font-mono text-slate-500">{h.date}</span>
                  </div>
                  <p className="mt-1 text-slate-700">{h.details}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Shop Edit / GPS Modal */}
      {shopModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h4 className="text-base font-bold text-slate-900">
                {shopModal.id ? `Edit ${shopModal.shopCode}` : 'Create New Shop'}
              </h4>
              <button type="button" onClick={() => setShopModal(null)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSaveShop} className="mt-4 space-y-3">
              {!shopModal.id && (
                <input
                  type="text"
                  required
                  placeholder="Shop Code (e.g. SHOP-11)"
                  value={shopModal.shopCode || ''}
                  onChange={(e) => setShopModal((p) => ({ ...p, shopCode: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              )}
              <input
                type="text"
                required
                placeholder="Shop Name"
                value={shopModal.shopName || ''}
                onChange={(e) => setShopModal((p) => ({ ...p, shopName: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Address"
                value={shopModal.address || ''}
                onChange={(e) => setShopModal((p) => ({ ...p, address: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  step="any"
                  placeholder="Lat"
                  value={shopModal.location?.lat ?? 13.0418}
                  onChange={(e) =>
                    setShopModal((p) => ({
                      ...p,
                      location: { ...(p?.location || { lat: 0, lng: 0 }), lat: Number(e.target.value) },
                    }))
                  }
                  className="rounded-xl border border-slate-300 px-2 py-2 text-xs"
                />
                <input
                  type="number"
                  step="any"
                  placeholder="Lng"
                  value={shopModal.location?.lng ?? 80.2341}
                  onChange={(e) =>
                    setShopModal((p) => ({
                      ...p,
                      location: { ...(p?.location || { lat: 0, lng: 0 }), lng: Number(e.target.value) },
                    }))
                  }
                  className="rounded-xl border border-slate-300 px-2 py-2 text-xs"
                />
                <input
                  type="number"
                  placeholder="Radius (m)"
                  value={shopModal.location?.geofenceRadiusMeters ?? 150}
                  onChange={(e) =>
                    setShopModal((p) => ({
                      ...p,
                      location: {
                        ...(p?.location || { lat: 0, lng: 0 }),
                        geofenceRadiusMeters: Number(e.target.value),
                      },
                    }))
                  }
                  className="rounded-xl border border-slate-300 px-2 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShopModal(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Save Shop
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Request Override Modal */}
      {reqModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h4 className="text-base font-bold text-slate-900">
                Owner Override — {reqModal.requestCode} ({reqModal.shop})
              </h4>
              <button type="button" onClick={() => setReqModal(null)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <div className="mt-3 space-y-3 text-xs">
              <p className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
                <strong>{reqModal.employeeName}:</strong> {reqModal.reason}
              </p>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="date"
                  value={reqForm.requestedDate}
                  onChange={(e) => setReqForm((p) => ({ ...p, requestedDate: e.target.value }))}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                {reqModal.requestType === 'Leave' && (
                  <input
                    type="date"
                    value={reqForm.endDate}
                    onChange={(e) => setReqForm((p) => ({ ...p, endDate: e.target.value }))}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                )}
              </div>
              {(reqModal.requestType === 'Mispunch' || reqModal.requestType === 'Shift Change') && (
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="time"
                    value={reqForm.proposedCheckIn}
                    onChange={(e) => setReqForm((p) => ({ ...p, proposedCheckIn: e.target.value }))}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="time"
                    value={reqForm.proposedCheckOut}
                    onChange={(e) =>
                      setReqForm((p) => ({ ...p, proposedCheckOut: e.target.value }))
                    }
                    className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              )}
              <input
                type="text"
                value={reqForm.adminRemarks}
                onChange={(e) => setReqForm((p) => ({ ...p, adminRemarks: e.target.value }))}
                placeholder="Owner / MD remarks..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleReviewRequest('Edited')}
                  className="rounded-xl border border-sky-300 bg-sky-50 px-3.5 py-2 font-semibold text-sky-800"
                >
                  Save Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleReviewRequest('Rejected')}
                  className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 font-semibold text-rose-700"
                >
                  Reject
                </button>
                <button
                  type="button"
                  onClick={() => handleReviewRequest('Approved')}
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Approve &amp; Apply</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
