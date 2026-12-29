import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Edit3,
  FileSpreadsheet,
  Inbox,
  IndianRupee,
  Lock,
  Megaphone,
  Plus,
  ShieldAlert,
  Store,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import {
  apiDownloadExcel,
  apiRequest,
  getCurrentMonth,
} from '../lib/api';
import { exportShopPdf } from '../lib/pdfExport';
import type {
  ActivityLogItem,
  AnalyticsOverview,
  AnnouncementItem,
  AnnouncementPriority,
  AttendanceRecord,
  AttendanceStatus,
  EmployeeRequest,
  PayrollResponse,
  Shop,
  ShopMonthlyReport,
  TaskItem,
  TaskPriority,
  User,
} from '../types';
import { KpiCard } from './KpiCard';
import {
  AttendanceMixCard,
  AttendanceTrendChart,
  DepartmentBreakdownChart,
  TaskHealthBar,
} from './AnalyticsCharts';
import { DepartmentsPanel } from './hr/DepartmentsPanel';
import { HolidaysPanel } from './hr/HolidaysPanel';
import { PerformanceDocumentsPanel } from './hr/PerformanceDocumentsPanel';
import { RecruitmentOnboardingPanel } from './hr/RecruitmentOnboardingPanel';
import { ShiftsPanel } from './hr/ShiftsPanel';
import { PayrollPanel } from './PayrollPanel';
import { ShopMapCard } from './ShopMapCard';
import {
  ActiveBadge,
  AttendanceBadge,
  PriorityBadge,
  RequestStatusBadge,
  TaskStatusBadge,
} from './StatusBadge';

interface ShopAdminDashboardProps {
  user: User;
  selectedDate: string;
  onNavigateTab?: (tabId: string) => void;
  mode:
    | 'overview'
    | 'employees'
    | 'departments'
    | 'attendance'
    | 'requests'
    | 'shifts'
    | 'tasks'
    | 'recruitment'
    | 'onboarding'
    | 'performance'
    | 'documents'
    | 'payroll'
    | 'holidays'
    | 'reports';
  lang?: 'en' | 'ta';
}

export const ShopAdminDashboard: React.FC<ShopAdminDashboardProps> = ({
  user,
  selectedDate,
  onNavigateTab,
  mode,
  lang = 'en',
}) => {
  const isTa = lang === 'ta';
  const shopCode = user.assignedShop || 'SHOP-05';
  const [shop, setShop] = useState<Shop | null>(null);
  const [employees, setEmployees] = useState<User[]>([]);
  const [attendances, setAttendances] = useState<AttendanceRecord[]>([]);
  const [requests, setRequests] = useState<EmployeeRequest[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [report, setReport] = useState<ShopMonthlyReport | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);
  const [payrollOverview, setPayrollOverview] = useState<PayrollResponse | null>(null);
  const [empSearch, setEmpSearch] = useState('');
  const [empDeptFilter, setEmpDeptFilter] = useState('ALL');
  const [attStatusFilter, setAttStatusFilter] = useState<string>('ALL');
  const [reqStatusFilter, setReqStatusFilter] = useState<string>('ALL');
  const [reqTypeFilter, setReqTypeFilter] = useState<string>('ALL');
  const [reportMonth, setReportMonth] = useState(getCurrentMonth());
  const [snapshot, setSnapshot] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Employee modal
  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState<Partial<User> | null>(null);
  const [historyEmp, setHistoryEmp] = useState<User | null>(null);

  // Mispunch edit modal
  const [attModal, setAttModal] = useState<AttendanceRecord | null>(null);
  const [attForm, setAttForm] = useState({
    status: 'Present' as AttendanceStatus,
    checkIn: '',
    checkOut: '',
    notes: '',
  });
  const [mispunchOnly, setMispunchOnly] = useState(false);

  // Request edit & review modal
  const [reqModal, setReqModal] = useState<EmployeeRequest | null>(null);
  const [reqForm, setReqForm] = useState({
    requestedDate: '',
    endDate: '',
    proposedCheckIn: '',
    proposedCheckOut: '',
    proposedStatus: 'Present' as AttendanceStatus,
    adminRemarks: '',
  });

  // New Task & Announcement forms
  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    assignedTo: '',
    priority: 'Medium' as TaskPriority,
    dueDate: selectedDate,
  });
  const [annForm, setAnnForm] = useState({
    title: '',
    message: '',
    priority: 'Normal' as AnnouncementPriority,
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [snapRes, empRes, attRes, reqRes, taskRes, annRes, logRes, repRes, analyticsRes, payRes] =
        await Promise.all([
          apiRequest<{ shop: Shop; snapshot: Record<string, number> }>(
            `/dashboard/snapshot?date=${encodeURIComponent(selectedDate)}`
          ),
          apiRequest<{ employees: User[] }>('/employees'),
          apiRequest<{ attendances: AttendanceRecord[] }>(
            `/attendance?date=${encodeURIComponent(selectedDate)}`
          ),
          apiRequest<{ requests: EmployeeRequest[] }>('/requests'),
          apiRequest<{ tasks: TaskItem[] }>('/tasks'),
          apiRequest<{ announcements: AnnouncementItem[] }>('/announcements'),
          apiRequest<{ logs: ActivityLogItem[] }>('/activity-logs'),
          apiRequest<ShopMonthlyReport>(
            `/reports/shop/${encodeURIComponent(shopCode)}?month=${encodeURIComponent(reportMonth)}`
          ),
          apiRequest<AnalyticsOverview>('/analytics/overview'),
          apiRequest<PayrollResponse>(`/payroll?month=${encodeURIComponent(reportMonth)}`),
        ]);

      setShop(snapRes.shop || null);
      setSnapshot(snapRes.snapshot || {});
      setEmployees(empRes.employees);
      setAttendances(attRes.attendances);
      setRequests(reqRes.requests);
      setTasks(taskRes.tasks);
      setAnnouncements(annRes.announcements);
      setLogs(logRes.logs);
      setReport(repRes);
      setAnalytics(analyticsRes);
      setPayrollOverview(payRes);

      if (!taskForm.assignedTo && empRes.employees[0]) {
        setTaskForm((prev) => ({
          ...prev,
          assignedTo: empRes.employees.find((e) => e.status === 'Active')?.id || empRes.employees[0].id,
        }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Shop Admin dashboard');
    } finally {
      setLoading(false);
    }
  }, [selectedDate, shopCode, reportMonth]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // 403 Security Tests for live client demo
  const runSecurityTest = async (testType: 'cross-shop' | 'admin-edit' | 'org-excel') => {
    setError('');
    try {
      if (testType === 'cross-shop') {
        const otherShop = shopCode === 'SHOP-02' ? 'SHOP-05' : 'SHOP-02';
        await apiRequest(`/employees?shop=${otherShop}`);
      } else if (testType === 'admin-edit') {
        await apiRequest('/admins');
      } else {
        await apiDownloadExcel(`/reports/org/excel?month=${reportMonth}`, 'blocked.xlsx');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '403 Forbidden');
    }
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEmp) return;
    setError('');
    try {
      if (editingEmp.id) {
        await apiRequest(`/employees/${editingEmp.id}`, {
          method: 'PATCH',
          body: JSON.stringify(editingEmp),
        });
        showToast(`Updated ${editingEmp.fullName} inside ${shopCode}.`);
      } else {
        const res = await apiRequest<{
          employee: User;
          temporaryPassword: string;
          temporaryPin: string;
        }>('/employees', {
          method: 'POST',
          body: JSON.stringify({ ...editingEmp, assignedShop: shopCode }),
        });
        showToast(
          `Added ${res.employee.employeeId}. Initial Password: ${res.temporaryPassword} | PIN: ${res.temporaryPin}`
        );
      }
      setEmpModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save employee');
    }
  };

  const handleToggleEmpStatus = async (emp: User) => {
    try {
      const next = emp.status === 'Active' ? 'Inactive' : 'Active';
      await apiRequest(`/employees/${emp.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      showToast(`${emp.fullName} marked ${next}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const handleQuickRequestDecision = async (
    requestId: string,
    status: 'Approved' | 'Rejected'
  ) => {
    setError('');
    try {
      await apiRequest(`/requests/${requestId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showToast(`Request ${status}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update request');
    }
  };

  const openMispunchModal = (att: AttendanceRecord) => {
    setAttModal(att);
    setAttForm({
      status: att.status,
      checkIn: att.checkIn || '09:30',
      checkOut: att.checkOut || '18:30',
      notes: att.notes || '',
    });
  };

  const handleSaveMispunch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!attModal) return;
    setError('');
    try {
      await apiRequest(`/attendance/${attModal.id}`, {
        method: 'PATCH',
        body: JSON.stringify(attForm),
      });
      setAttModal(null);
      showToast(`Attendance / Mispunch updated for ${attModal.employeeName}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fix mispunch');
    }
  };

  const handleBulkMarkPresent = async () => {
    setError('');
    try {
      const activeEmps = employees.filter((e) => e.status === 'Active');
      await apiRequest('/attendance/bulk', {
        method: 'POST',
        body: JSON.stringify({
          date: selectedDate,
          entries: activeEmps.map((e) => ({
            employee: e.id,
            status: 'Present',
            checkIn: '09:30',
            checkOut: '18:30',
          })),
        }),
      });
      showToast(`Bulk-marked ${activeEmps.length} active employees for ${selectedDate}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk mark failed');
    }
  };

  const openRequestModal = (r: EmployeeRequest) => {
    setReqModal(r);
    setReqForm({
      requestedDate: r.requestedDate,
      endDate: r.endDate || r.requestedDate,
      proposedCheckIn: r.proposedCheckIn || '',
      proposedCheckOut: r.proposedCheckOut || '',
      proposedStatus: r.proposedStatus || (r.requestType === 'Leave' ? 'Leave' : 'Present'),
      adminRemarks: r.adminRemarks || '',
    });
  };

  const handleReviewRequest = async (status: 'Approved' | 'Rejected' | 'Edited') => {
    if (!reqModal) return;
    setError('');
    try {
      await apiRequest(`/requests/${reqModal.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...reqForm,
          status,
        }),
      });
      setReqModal(null);
      showToast(`Request ${reqModal.requestCode} marked ${status} & auto-applied.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update request');
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/tasks', {
        method: 'POST',
        body: JSON.stringify(taskForm),
      });
      setTaskForm((prev) => ({ ...prev, title: '', description: '' }));
      showToast('Task assigned inside working shop.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create task');
    }
  };

  const handleDeleteTask = async (id: string) => {
    try {
      await apiRequest(`/tasks/${id}`, { method: 'DELETE' });
      showToast('Task deleted.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete task');
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/announcements', {
        method: 'POST',
        body: JSON.stringify({ ...annForm, targetShop: shopCode }),
      });
      setAnnForm({ title: '', message: '', priority: 'Normal' });
      showToast(`Announcement posted to ${shopCode} employees.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to post announcement');
    }
  };

  const handleExportPdf = async () => {
    if (!report) return;
    exportShopPdf(report);
    await apiRequest('/reports/log-pdf', {
      method: 'POST',
      body: JSON.stringify({ scope: 'shop', shopCode, month: reportMonth }),
    }).catch(() => {});
    showToast(`Downloaded ${shopCode} PDF report.`);
    loadData();
  };

  const handleExportExcel = async () => {
    try {
      await apiDownloadExcel(
        `/reports/shop/${encodeURIComponent(shopCode)}/excel?month=${encodeURIComponent(reportMonth)}`,
        `Unique_HRMS_${shopCode}_Report_${reportMonth}.xlsx`
      );
      showToast(`Downloaded ${shopCode} 3-sheet Excel (.xlsx).`);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Excel export failed');
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading {shopCode} isolated workspace...
      </div>
    );
  }

  const visibleAttendances = attendances.filter((a) => {
    if (mispunchOnly && !a.isMispunch) return false;
    if (attStatusFilter !== 'ALL' && a.status !== attStatusFilter) return false;
    return true;
  });

  const visibleRequests = requests.filter((r) => {
    if (reqStatusFilter !== 'ALL' && r.status !== reqStatusFilter) return false;
    if (reqTypeFilter !== 'ALL' && r.requestType !== reqTypeFilter) return false;
    return true;
  });

  const activeStaffCount = snapshot.activeEmployees ?? employees.filter((e) => e.status === 'Active').length;
  const presentCnt = snapshot.presentToday ?? attendances.filter((a) => a.status === 'Present' || a.status === 'Late').length;
  const lateCnt = attendances.filter((a) => a.status === 'Late').length;
  const absentCnt = snapshot.absentToday ?? attendances.filter((a) => a.status === 'Absent').length;
  const leaveCnt = shop?.aggregates?.leaveToday ?? attendances.filter((a) => a.status === 'Leave').length;
  const mispunchCnt = snapshot.mispunchesToday ?? attendances.filter((a) => a.isMispunch).length;
  const pendingReqsCnt = snapshot.pendingRequests ?? requests.filter((r) => r.status === 'Pending').length;
  const presentRate =
    activeStaffCount > 0 ? Math.min(100, Math.round((presentCnt / activeStaffCount) * 100)) : 0;
  const hrRingCirc = 2 * Math.PI * 30;
  const hrRingOffset = hrRingCirc - (presentRate / 100) * hrRingCirc;
  const hrFirstName = user.fullName.split(' ')[0];
  const hrHour = new Date().getHours();
  const hrGreeting = hrHour < 12 ? 'Good morning' : hrHour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="space-y-6">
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
            onClick={() => onNavigateTab?.('adm-overview')}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-emerald-400/50"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-emerald-500" />
            <span>{isTa ? 'முகப்புக்குத் திரும்பு' : 'Back to HR Home'}</span>
          </button>
        </div>
      )}

      {mode === 'overview' && (
        <>
          {/* HR Manager Branch Hero Banner */}
          <div className="overflow-hidden rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-[#0b261b] via-[#103827] to-[#165339] p-4 sm:p-6 text-white shadow-xl">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-1 text-[10px] font-bold tracking-widest text-emerald-200 uppercase">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-300" />
                LIVE • {shopCode} • {shop?.city || 'BRANCH'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-100">
                <Lock className="h-3 w-3 text-emerald-300" /> Strict Single-Shop Lock
              </span>
            </div>

            <div>
              <h3 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                {hrGreeting}, {hrFirstName}
              </h3>
              <p className="mt-1 text-xs text-emerald-100/80">
                <Store className="mr-1 inline h-3.5 w-3.5 text-emerald-300" />
                <strong>{shop?.shopName || user.shopName}</strong> — {user.email} • {shop?.address}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-emerald-100">
                {presentCnt} present
              </span>
              <span className="rounded-full bg-amber-400/20 px-3 py-1 text-xs font-semibold text-amber-200">
                {lateCnt} late
              </span>
              <span className="rounded-full bg-rose-400/20 px-3 py-1 text-xs font-semibold text-rose-200">
                {absentCnt} absent • {leaveCnt} leave
              </span>
              <span className="rounded-full bg-sky-400/20 px-3 py-1 text-xs font-semibold text-sky-200">
                {pendingReqsCnt} pending approvals
              </span>
            </div>
          </div>

          {/* Right Live Ring + Exports & 403 Proof Buttons */}
          <div className="flex w-full flex-col items-start gap-3 lg:w-auto lg:shrink-0 lg:items-end">
            <div className="flex w-full items-center gap-4 rounded-2xl border border-white/15 bg-black/20 px-4 py-3 backdrop-blur-xs sm:w-auto">
              <div className="relative h-16 w-16 shrink-0">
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
                    strokeDasharray={hrRingCirc}
                    strokeDashoffset={hrRingOffset}
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center text-sm font-extrabold tabular-nums">
                  {presentRate}%
                </div>
              </div>
              <div className="text-xs">
                <p className="text-[10px] font-bold tracking-wider text-emerald-200/80 uppercase">
                  {shopCode} Attendance
                </p>
                <p className="mt-0.5 text-base font-extrabold">
                  {presentCnt} / {activeStaffCount}
                </p>
                <p className="text-[11px] text-emerald-100/75">Active branch staff</p>
              </div>
            </div>

            <div className="flex w-full flex-wrap gap-2 lg:justify-end">
              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-emerald-300 px-3 py-1.5 text-xs font-bold text-emerald-950 hover:bg-emerald-200"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Shop PDF</span>
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-300" />
                <span>Shop Excel</span>
              </button>
              <button
                type="button"
                onClick={() => runSecurityTest('cross-shop')}
                className="min-h-[36px] rounded-xl border border-rose-300/30 bg-rose-500/20 px-3 py-1.5 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/30"
              >
                Test 403: Other Shop
              </button>
              <button
                type="button"
                onClick={() => runSecurityTest('admin-edit')}
                className="min-h-[36px] rounded-xl border border-rose-300/30 bg-rose-500/20 px-3 py-1.5 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/30"
              >
                Test 403: Admins
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* HR Manager Quick Actions Strip */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setEditingEmp({
              fullName: '',
              email: '',
              phone: '',
              address: '',
              dob: '1995-01-01',
              emergencyContact: '',
              jobTitle: 'Retail Associate',
              department: 'Sales & Floor',
              salary: 30000,
            });
            setEmpModalOpen(true);
          }}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-300 px-3.5 text-xs font-bold text-emerald-950 shadow-xs hover:bg-emerald-200"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Staff</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab?.('adm-attendance')}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:border-emerald-400/50"
        >
          <Clock className="h-3.5 w-3.5 text-emerald-500" />
          <span>Attendance Register</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab?.('adm-requests')}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:border-emerald-400/50"
        >
          <Inbox className="h-3.5 w-3.5 text-amber-500" />
          <span>Approvals ({pendingReqsCnt})</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab?.('adm-shifts')}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:border-emerald-400/50"
        >
          <CalendarClock className="h-3.5 w-3.5 text-sky-500" />
          <span>Shift Roster</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab?.('adm-payroll')}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:border-emerald-400/50"
        >
          <IndianRupee className="h-3.5 w-3.5 text-emerald-500" />
          <span>Shop Payroll</span>
        </button>
      </div>

      {/* Actionable HR Alert Bar */}
      {(pendingReqsCnt > 0 || mispunchCnt > 0) && mode === 'overview' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
            <span>
              <strong>{pendingReqsCnt}</strong> pending request(s) and{' '}
              <strong>{mispunchCnt}</strong> mispunch(es) inside {shopCode} need HR action.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab?.('adm-requests')}
            className="inline-flex items-center gap-1 rounded-lg bg-amber-400/25 px-3 py-1 font-bold hover:bg-amber-400/40"
          >
            <span>Open Approvals Queue</span>
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* 8-Card HR Operations Bento KPI Grid (clickable) */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div onClick={() => onNavigateTab?.('adm-employees')} className="cursor-pointer">
          <KpiCard
            label={isTa ? 'ஊழியர்கள்' : 'Branch Staff'}
            value={employees.length}
            subtext={`${activeStaffCount} active in ${shopCode}`}
            icon={<Users className="h-5 w-5" />}
            accent="navy"
          />
        </div>
        <div onClick={() => onNavigateTab?.('adm-attendance')} className="cursor-pointer">
          <KpiCard
            label={isTa ? 'இன்று வந்தவர்கள்' : 'Present Today'}
            value={presentCnt}
            subtext={`${presentRate}% attendance rate`}
            icon={<UserCheck className="h-5 w-5" />}
            accent="emerald"
          />
        </div>
        <div onClick={() => onNavigateTab?.('adm-attendance')} className="cursor-pointer">
          <KpiCard
            label={isTa ? 'இன்று வராதவர்கள்' : 'Absent & On Leave'}
            value={`${absentCnt} / ${leaveCnt}`}
            subtext={`${lateCnt} late arrivals on ${selectedDate}`}
            icon={<UserX className="h-5 w-5" />}
            accent="rose"
          />
        </div>
        <div onClick={() => onNavigateTab?.('adm-requests')} className="cursor-pointer">
          <KpiCard
            label={isTa ? 'நிலுவை கோரிக்கை' : 'Pending Approvals'}
            value={pendingReqsCnt}
            subtext={`${requests.length} total shop requests`}
            icon={<Inbox className="h-5 w-5" />}
            accent="amber"
          />
        </div>
        <div onClick={() => onNavigateTab?.('adm-attendance')} className="cursor-pointer">
          <KpiCard
            label={isTa ? 'தவறிய பதிவு' : 'Open Mispunches'}
            value={mispunchCnt}
            subtext="Needs check-out verification"
            icon={<AlertTriangle className="h-5 w-5" />}
            accent="teal"
          />
        </div>
        <div onClick={() => onNavigateTab?.('adm-tasks')} className="cursor-pointer">
          <KpiCard
            label={isTa ? 'வேலைகள்' : 'Tasks Progress'}
            value={`${snapshot.tasksDone ?? 0}/${snapshot.totalTasks ?? tasks.length}`}
            subtext="Branch task completions"
            icon={<ClipboardCheck className="h-5 w-5" />}
            accent="blue"
          />
        </div>
        <div onClick={() => onNavigateTab?.('adm-payroll')} className="cursor-pointer">
          <KpiCard
            label="Shop Net Payroll"
            value={
              payrollOverview
                ? `₹${payrollOverview.totals.totalNet.toLocaleString('en-IN')}`
                : '—'
            }
            subtext={payrollOverview ? `${payrollOverview.count} slips (${reportMonth})` : reportMonth}
            icon={<IndianRupee className="h-5 w-5" />}
            accent="emerald"
          />
        </div>
        <div onClick={() => onNavigateTab?.('adm-recruitment')} className="cursor-pointer">
          <KpiCard
            label="Hiring & Onboarding"
            value={`${analytics?.summary?.openJobs ?? 0} Open`}
            subtext={`${analytics?.summary?.avgOnboardingPct ?? 0}% avg onboarding`}
            icon={<Briefcase className="h-5 w-5" />}
            accent="blue"
          />
        </div>
      </div>
        </>
      )}

      {mode === 'overview' && (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <AttendanceMixCard
              attendances={attendances}
              title={`${shopCode} Attendance Mix (${selectedDate})`}
            />
            <TaskHealthBar tasks={tasks} />
          </div>

          {analytics && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <AttendanceTrendChart trend={analytics.trend} />
              <DepartmentBreakdownChart departments={analytics.departmentBreakdown} />
            </div>
          )}

          <ShopMapCard
            shopCode={shopCode}
            shopName={shop?.shopName || ''}
            shopLocation={shop?.location}
            checkInLocation={attendances.find((a) => a.checkInLocation)?.checkInLocation}
          />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Pending Requests Preview with large Approve / Reject buttons */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h4 className="text-sm font-bold text-slate-900">
                {isTa ? 'நிலுவை கோரிக்கைகள்' : 'Pending Leave & Mispunch Requests'} (
                {requests.filter((r) => r.status === 'Pending').length})
              </h4>
              <div className="mt-3 space-y-3">
                {requests.slice(0, 4).map((r) => (
                  <div
                    key={r.id}
                    className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {r.employeeName} ({r.requestType})
                        </p>
                        <p className="text-slate-600">{r.reason}</p>
                      </div>
                      <RequestStatusBadge status={r.status} />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => handleQuickRequestDecision(r.id, 'Approved')}
                        className="min-h-[48px] rounded-xl bg-[#15803d] px-3 text-xs font-bold text-white"
                      >
                        {isTa ? 'ஏற்பு' : 'Approve'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickRequestDecision(r.id, 'Rejected')}
                        className="min-h-[48px] rounded-xl bg-[#b91c1c] px-3 text-xs font-bold text-white"
                      >
                        {isTa ? 'நிராகரி' : 'Reject'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openRequestModal(r)}
                        className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800"
                      >
                        {isTa ? 'திருத்து' : 'Edit'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Mispunch Alerts Preview */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h4 className="text-sm font-bold text-slate-900">
                Today&apos;s Mispunch &amp; Attendance Exceptions
              </h4>
              <div className="mt-3 space-y-2.5">
                {attendances.filter((a) => a.isMispunch || a.status === 'Late').slice(0, 4).map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-900">
                        {a.employeeId} • {a.employeeName}
                      </p>
                      <p className="text-slate-600">
                        In: {a.checkIn || 'Missing'} • Out: {a.checkOut || 'Missing'} ({a.status})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openMispunchModal(a)}
                      className="shrink-0 rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800"
                    >
                      Fix Mispunch
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {(mode === 'employees' || mode === 'overview') && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {shopCode} Employees ({employees.length}) — Full Detail Edit
              </h3>
              <p className="text-xs text-slate-500">
                HR Manager can search, filter, and edit every detail (contact, job, salary, emergency contact, status) strictly inside {shopCode}.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={empSearch}
                onChange={(e) => setEmpSearch(e.target.value)}
                placeholder="Search staff name / ID..."
                className="min-h-[38px] rounded-xl border border-slate-300 px-3 text-xs"
              />
              <select
                value={empDeptFilter}
                onChange={(e) => setEmpDeptFilter(e.target.value)}
                className="min-h-[38px] rounded-xl border border-slate-300 px-2.5 text-xs font-semibold"
              >
                <option value="ALL">All Departments</option>
                {Array.from(new Set(employees.map((e) => e.department).filter(Boolean))).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  setEditingEmp({
                    fullName: '',
                    email: '',
                    phone: '',
                    address: '',
                    dob: '1995-01-01',
                    emergencyContact: '',
                    jobTitle: 'Retail Associate',
                    department: 'Operations',
                    salary: 30000,
                  });
                  setEmpModalOpen(true);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-300 px-3.5 py-2 text-xs font-bold text-emerald-950 hover:bg-emerald-200"
              >
                <Plus className="h-4 w-4" />
                <span>Add Employee</span>
              </button>
            </div>
          </div>
          {/* Mobile Staff Cards (< 768px) */}
          <div className="divide-y divide-slate-200 md:hidden">
            {employees
              .filter((emp) => {
                if (empDeptFilter !== 'ALL' && emp.department !== empDeptFilter) return false;
                if (!empSearch.trim()) return true;
                const q = empSearch.toLowerCase();
                return (
                  emp.fullName.toLowerCase().includes(q) ||
                  emp.employeeId.toLowerCase().includes(q) ||
                  emp.jobTitle.toLowerCase().includes(q)
                );
              })
              .map((emp) => (
              <div key={emp.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{emp.fullName}</p>
                    <p className="font-mono text-xs text-slate-500">
                      {emp.employeeId} • {emp.jobTitle}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">{emp.phone}</p>
                  </div>
                  <ActiveBadge status={emp.status} />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingEmp({ ...emp });
                      setEmpModalOpen(true);
                    }}
                    className="min-h-[48px] rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-slate-800"
                  >
                    {isTa ? 'திருத்து' : 'Edit'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryEmp(emp)}
                    className="min-h-[48px] rounded-xl border border-blue-200 bg-blue-50 text-xs font-bold text-blue-800"
                  >
                    {isTa ? 'வரலாறு' : 'History'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleEmpStatus(emp)}
                    className="min-h-[48px] rounded-xl border border-amber-200 bg-amber-50 text-xs font-bold text-amber-800"
                  >
                    {emp.status === 'Active' ? (isTa ? 'நிறுத்து' : 'Pause') : isTa ? 'இயக்கு' : 'Activate'}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-900 text-xs text-white uppercase">
                <tr>
                  <th className="px-4 py-3">Emp ID</th>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Role / Dept</th>
                  <th className="px-4 py-3">Salary</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {employees
                  .filter((emp) => {
                    if (empDeptFilter !== 'ALL' && emp.department !== empDeptFilter) return false;
                    if (!empSearch.trim()) return true;
                    const q = empSearch.toLowerCase();
                    return (
                      emp.fullName.toLowerCase().includes(q) ||
                      emp.employeeId.toLowerCase().includes(q) ||
                      emp.jobTitle.toLowerCase().includes(q)
                    );
                  })
                  .map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-slate-700">
                      {emp.employeeId}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-bold text-slate-900">{emp.fullName}</p>
                      <p className="text-[11px] text-slate-500">
                        {emp.email} • {emp.phone}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-semibold text-slate-800">{emp.jobTitle}</p>
                      <p className="text-[11px] text-slate-500">{emp.department}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-800">
                      ₹{emp.salary?.toLocaleString('en-IN') || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <ActiveBadge status={emp.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingEmp({ ...emp });
                            setEmpModalOpen(true);
                          }}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100"
                          title="Edit all details"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setHistoryEmp(emp)}
                          className="rounded-lg border border-blue-200 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-50"
                        >
                          History
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleEmpStatus(emp)}
                          className="rounded-lg border border-amber-200 p-1.5 text-amber-700 hover:bg-amber-50"
                          title="Toggle Active/Inactive"
                        >
                          {emp.status === 'Active' ? (
                            <UserX className="h-3.5 w-3.5" />
                          ) : (
                            <UserCheck className="h-3.5 w-3.5" />
                          )}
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

      {mode === 'attendance' && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {shopCode} Attendance &amp; Mispunch Editor — {selectedDate}
              </h3>
              <p className="text-xs text-slate-500">
                Alter check-in/check-out mispunches, status &amp; notes (auto-updates{' '}
                <code>markedBy</code> and ActivityLog).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {['ALL', 'Present', 'Late', 'Leave', 'Absent'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setAttStatusFilter(st)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                    attStatusFilter === st
                      ? 'bg-emerald-300 font-bold text-emerald-950'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {st}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setMispunchOnly((p) => !p)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  mispunchOnly
                    ? 'bg-rose-600 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                {mispunchOnly ? 'Mispunches Only' : 'Filter Mispunches'}
              </button>
              <button
                type="button"
                onClick={handleBulkMarkPresent}
                className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Bulk Daily Mark (All Active Present)
              </button>
            </div>
          </div>

          {/* Mobile Attendance Cards (< 768px) */}
          <div className="divide-y divide-slate-200 md:hidden">
            {visibleAttendances.map((a) => (
              <div key={a.id} className="space-y-2.5 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{a.employeeName}</p>
                    <p className="font-mono text-xs text-slate-500">{a.employeeId}</p>
                  </div>
                  <AttendanceBadge status={a.status} />
                </div>
                <p className="text-xs text-slate-600">
                  In: <strong>{a.checkIn || '—'}</strong> • Out:{' '}
                  <strong>{a.checkOut || (a.isMispunch ? 'MISPUNCH' : '—')}</strong>
                </p>
                <button
                  type="button"
                  onClick={() => openMispunchModal(a)}
                  className="min-h-[48px] w-full rounded-xl bg-slate-900 text-xs font-bold text-white"
                >
                  {isTa ? 'நேரம் திருத்து' : 'Edit / Fix Punch'}
                </button>
              </div>
            ))}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-900 text-xs text-white uppercase">
                <tr>
                  <th className="px-4 py-3">Emp ID</th>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Check In</th>
                  <th className="px-4 py-3">Check Out</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">GPS / Notes</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {visibleAttendances.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-bold">{a.employeeId}</td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-900">
                      {a.employeeName}
                    </td>
                    <td className="px-4 py-3 text-xs">{a.checkIn || '—'}</td>
                    <td className="px-4 py-3 text-xs">
                      {a.checkOut || (a.isMispunch ? <span className="font-bold text-rose-600">MISPUNCH</span> : '—')}
                    </td>
                    <td className="px-4 py-3">
                      <AttendanceBadge status={a.status} />
                    </td>
                    <td className="max-w-xs px-4 py-3 text-xs text-slate-600">
                      <p>{a.notes}</p>
                      <p className="text-[10px] text-slate-400">
                        Marked by: {a.markedByName}
                        {a.checkInLocation
                          ? ` • GPS: ${a.checkInLocation.verifiedWithinShop ? 'Inside Geofence' : `${a.checkInLocation.distanceMeters}m away`}`
                          : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openMispunchModal(a)}
                        className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        Edit / Fix
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {mode === 'requests' && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {shopCode} Employee Requests ({visibleRequests.length}) — Edit, Approve &amp; Reject
              </h3>
              <p className="text-xs text-slate-500">
                Open any Leave, Mispunch, Permission, Week Off, or Detail-Change request to alter
                fields/times and approve or reject. Approved changes auto-apply to Attendance / User.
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
            {visibleRequests.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-blue-800">
                      {r.requestCode}
                    </span>
                    <span className="text-sm font-bold text-slate-900">{r.employeeName}</span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      {r.requestType}
                    </span>
                    <RequestStatusBadge status={r.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    Date: <strong>{r.requestedDate}</strong>
                    {r.endDate && r.endDate !== r.requestedDate ? ` → ${r.endDate}` : ''}
                    {(r.proposedCheckIn || r.proposedCheckOut) &&
                      ` • Proposed Time: ${r.proposedCheckIn || '--'} to ${r.proposedCheckOut || '--'}`}
                  </p>
                  <p className="mt-1 text-xs text-slate-800">
                    <strong>Reason:</strong> {r.reason}
                  </p>
                  {r.adminRemarks && (
                    <p className="mt-1 text-xs text-teal-800">
                      <strong>Admin Remarks:</strong> {r.adminRemarks}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2 sm:flex sm:items-center">
                  <div className="grid grid-cols-2 gap-2 sm:flex">
                    <button
                      type="button"
                      onClick={() => handleQuickRequestDecision(r.id, 'Approved')}
                      className="min-h-[48px] rounded-xl bg-[#15803d] px-4 text-xs font-bold text-white"
                    >
                      {isTa ? 'ஏற்பு / Approve' : 'Approve'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickRequestDecision(r.id, 'Rejected')}
                      className="min-h-[48px] rounded-xl bg-[#b91c1c] px-4 text-xs font-bold text-white"
                    >
                      {isTa ? 'நிராகரி / Reject' : 'Reject'}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => openRequestModal(r)}
                    className="min-h-[48px] rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    {isTa ? 'திருத்து' : 'Open & Edit'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {mode === 'tasks' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-base font-bold text-slate-900">
              Assign New Task ({shopCode})
            </h3>
            <form onSubmit={handleCreateTask} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Task title"
                value={taskForm.title}
                onChange={(e) => setTaskForm((p) => ({ ...p, title: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <textarea
                rows={2}
                placeholder="Description"
                value={taskForm.description}
                onChange={(e) => setTaskForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 p-3 text-sm"
              />
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={taskForm.assignedTo}
                  onChange={(e) => setTaskForm((p) => ({ ...p, assignedTo: e.target.value }))}
                  className="rounded-xl border border-slate-300 px-2 py-2 text-xs"
                >
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName}
                    </option>
                  ))}
                </select>
                <select
                  value={taskForm.priority}
                  onChange={(e) =>
                    setTaskForm((p) => ({ ...p, priority: e.target.value as TaskPriority }))
                  }
                  className="rounded-xl border border-slate-300 px-2 py-2 text-xs"
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Urgent">Urgent</option>
                </select>
                <input
                  type="date"
                  value={taskForm.dueDate}
                  onChange={(e) => setTaskForm((p) => ({ ...p, dueDate: e.target.value }))}
                  className="rounded-xl border border-slate-300 px-2 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                Assign Task
              </button>
            </form>

            <div className="divide-y divide-slate-200 border-t border-slate-200 pt-3">
              {tasks.map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-blue-800">{t.taskCode}</span>
                      <PriorityBadge priority={t.priority} />
                      <TaskStatusBadge status={t.status} />
                    </div>
                    <p className="mt-0.5 font-semibold text-slate-900">{t.title}</p>
                    <p className="text-[11px] text-slate-500">
                      Assigned to {t.assigneeName} • Due {t.dueDate}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteTask(t.id)}
                    className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-blue-700" />
              <h3 className="text-base font-bold text-slate-900">
                Post {shopCode} Announcement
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
                placeholder="Message to own-shop employees"
                value={annForm.message}
                onChange={(e) => setAnnForm((p) => ({ ...p, message: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 p-3 text-sm"
              />
              <div className="flex items-center gap-3">
                <select
                  value={annForm.priority}
                  onChange={(e) =>
                    setAnnForm((p) => ({
                      ...p,
                      priority: e.target.value as AnnouncementPriority,
                    }))
                  }
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="Normal">Normal</option>
                  <option value="Important">Important</option>
                  <option value="Urgent">Urgent</option>
                </select>
                <button
                  type="submit"
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Publish to {shopCode}
                </button>
              </div>
            </form>

            <div className="space-y-2 border-t border-slate-200 pt-3">
              {announcements.map((a) => (
                <div key={a.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <PriorityBadge priority={a.priority} />
                    <span className="text-[11px] font-semibold text-slate-500">
                      {a.targetShop || 'Org-Wide'}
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

      {mode === 'payroll' && <PayrollPanel role="admin" lang={lang} />}

      {mode === 'holidays' && <HolidaysPanel role="admin" lang={lang} onNotify={showToast} />}

      {mode === 'departments' && (
        <DepartmentsPanel
          role="admin"
          staffList={employees}
          lang={lang}
          onNotify={showToast}
        />
      )}

      {mode === 'shifts' && (
        <ShiftsPanel
          role="admin"
          staffList={employees}
          lang={lang}
          onNotify={showToast}
        />
      )}

      {(mode === 'recruitment' || mode === 'onboarding') && (
        <RecruitmentOnboardingPanel
          role="admin"
          defaultSubTab={mode === 'onboarding' ? 'onboarding' : 'recruitment'}
          onNotify={(msg) => {
            showToast(msg);
            loadData();
          }}
        />
      )}

      {(mode === 'performance' || mode === 'documents') && (
        <PerformanceDocumentsPanel
          role="admin"
          staffList={employees}
          defaultSubTab={mode === 'documents' ? 'documents' : 'performance'}
          onNotify={showToast}
        />
      )}

      {mode === 'reports' && report && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Individual Shop Reports ({shopCode}) — Live Preview &amp; Export
              </h3>
              <p className="text-xs text-slate-500">
                Export formatted PDF (.pdf) or 3-sheet Excel (.xlsx) strictly for {shopCode}.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="month"
                value={reportMonth}
                onChange={(e) => setReportMonth(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
              />
              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                <Download className="h-4 w-4" />
                <span>Download Shop PDF</span>
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span>Download Shop Excel (.xlsx)</span>
              </button>
            </div>
          </div>

          {/* Roster Preview */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-5 py-3">
              <h4 className="text-sm font-bold text-slate-900">
                Monthly Employee P/L/A Snapshot ({report.month})
              </h4>
            </div>
            {/* Mobile Roster Cards (< 768px) */}
            <div className="divide-y divide-slate-200 md:hidden">
              {report.roster.map((r) => (
                <div key={r.id} className="space-y-1.5 p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{r.fullName}</span>
                    <span className="font-mono font-bold text-slate-500">{r.employeeId}</span>
                  </div>
                  <div className="flex flex-wrap gap-3 text-slate-600">
                    <span className="font-bold text-emerald-700">{r.present}P</span>
                    <span className="font-bold text-amber-700">{r.late}L</span>
                    <span className="font-bold text-indigo-700">{r.leave}Lv</span>
                    <span className="font-bold text-rose-700">{r.absent}A</span>
                    <span className="font-semibold text-slate-900">{r.hoursWorked}h</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900 text-white uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Emp ID</th>
                    <th className="px-4 py-2.5">Name</th>
                    <th className="px-4 py-2.5">Present</th>
                    <th className="px-4 py-2.5">Late</th>
                    <th className="px-4 py-2.5">Leave</th>
                    <th className="px-4 py-2.5">Absent</th>
                    <th className="px-4 py-2.5">Hours</th>
                    <th className="px-4 py-2.5">Tasks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {report.roster.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-2.5 font-mono font-bold">{r.employeeId}</td>
                      <td className="px-4 py-2.5 font-semibold">{r.fullName}</td>
                      <td className="px-4 py-2.5 text-emerald-700 font-bold">{r.present}</td>
                      <td className="px-4 py-2.5 text-amber-700">{r.late}</td>
                      <td className="px-4 py-2.5 text-indigo-700">{r.leave}</td>
                      <td className="px-4 py-2.5 text-rose-700">{r.absent}</td>
                      <td className="px-4 py-2.5 font-semibold">{r.hoursWorked}h</td>
                      <td className="px-4 py-2.5">{r.tasksDone}/{r.tasksAssigned}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Shop Audit Activity Logs */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
              <Activity className="h-4 w-4 text-blue-700" />
              <h4 className="text-sm font-bold text-slate-900">
                {shopCode} Audit ActivityLog ({logs.length})
              </h4>
            </div>
            <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">
              {logs.map((l) => (
                <div
                  key={l.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono text-[10px] font-bold text-blue-800">
                      {l.action}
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

      {/* Employee Add/Edit Modal */}
      {empModalOpen && editingEmp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h4 className="text-base font-bold text-slate-900">
                {editingEmp.id ? `Edit Employee (${editingEmp.employeeId})` : `Add Employee to ${shopCode}`}
              </h4>
              <button type="button" onClick={() => setEmpModalOpen(false)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSaveEmployee} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                placeholder="Full Name"
                value={editingEmp.fullName || ''}
                onChange={(e) => setEditingEmp((p) => ({ ...p, fullName: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="email"
                required
                placeholder="Email"
                value={editingEmp.email || ''}
                onChange={(e) => setEditingEmp((p) => ({ ...p, email: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Phone"
                value={editingEmp.phone || ''}
                onChange={(e) => setEditingEmp((p) => ({ ...p, phone: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Job Title"
                value={editingEmp.jobTitle || ''}
                onChange={(e) => setEditingEmp((p) => ({ ...p, jobTitle: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Department"
                value={editingEmp.department || ''}
                onChange={(e) => setEditingEmp((p) => ({ ...p, department: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                placeholder="Monthly Salary"
                value={editingEmp.salary ?? 30000}
                onChange={(e) => setEditingEmp((p) => ({ ...p, salary: Number(e.target.value) }))}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Emergency Contact"
                value={editingEmp.emergencyContact || ''}
                onChange={(e) =>
                  setEditingEmp((p) => ({ ...p, emergencyContact: e.target.value }))
                }
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
              />
              <input
                type="text"
                placeholder="Address"
                value={editingEmp.address || ''}
                onChange={(e) => setEditingEmp((p) => ({ ...p, address: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
              />
              <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setEmpModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Save Employee
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Employment History Modal */}
      {historyEmp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h4 className="text-base font-bold text-slate-900">
                {historyEmp.fullName} ({historyEmp.employeeId}) History
              </h4>
              <button type="button" onClick={() => setHistoryEmp(null)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <div className="mt-4 max-h-72 space-y-2.5 overflow-y-auto">
              {(historyEmp.employmentHistory || []).map((h, i) => (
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

      {/* Mispunch Fix Modal */}
      {attModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h4 className="text-base font-bold text-slate-900">
                Fix Mispunch / Attendance — {attModal.employeeName}
              </h4>
              <button type="button" onClick={() => setAttModal(null)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSaveMispunch} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase">Status</label>
                <select
                  value={attForm.status}
                  onChange={(e) =>
                    setAttForm((p) => ({ ...p, status: e.target.value as AttendanceStatus }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="Present">Present</option>
                  <option value="Late">Late</option>
                  <option value="Half Day">Half Day</option>
                  <option value="Leave">Leave</option>
                  <option value="Absent">Absent</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase">Check In</label>
                  <input
                    type="time"
                    value={attForm.checkIn}
                    onChange={(e) => setAttForm((p) => ({ ...p, checkIn: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase">Check Out</label>
                  <input
                    type="time"
                    value={attForm.checkOut}
                    onChange={(e) => setAttForm((p) => ({ ...p, checkOut: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase">Notes</label>
                <input
                  type="text"
                  value={attForm.notes}
                  onChange={(e) => setAttForm((p) => ({ ...p, notes: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAttModal(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Save Mispunch Fix
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EmployeeRequest Edit & Review Modal */}
      {reqModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h4 className="text-base font-bold text-slate-900">
                Edit &amp; Decide Request — {reqModal.requestCode} ({reqModal.requestType})
              </h4>
              <button type="button" onClick={() => setReqModal(null)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <div className="mt-3 space-y-3 text-xs">
              <p className="rounded-xl bg-slate-50 p-3 text-slate-700 ring-1 ring-slate-200">
                <strong>{reqModal.employeeName}:</strong> {reqModal.reason}
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold uppercase">Requested Date</label>
                  <input
                    type="date"
                    value={reqForm.requestedDate}
                    onChange={(e) => setReqForm((p) => ({ ...p, requestedDate: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                {reqModal.requestType === 'Leave' && (
                  <div>
                    <label className="mb-1 block font-semibold uppercase">End Date</label>
                    <input
                      type="date"
                      value={reqForm.endDate}
                      onChange={(e) => setReqForm((p) => ({ ...p, endDate: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                )}
              </div>

              {(reqModal.requestType === 'Mispunch' || reqModal.requestType === 'Shift Change') && (
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="mb-1 block font-semibold uppercase">Check In</label>
                    <input
                      type="time"
                      value={reqForm.proposedCheckIn}
                      onChange={(e) =>
                        setReqForm((p) => ({ ...p, proposedCheckIn: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold uppercase">Check Out</label>
                    <input
                      type="time"
                      value={reqForm.proposedCheckOut}
                      onChange={(e) =>
                        setReqForm((p) => ({ ...p, proposedCheckOut: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold uppercase">Status</label>
                    <select
                      value={reqForm.proposedStatus}
                      onChange={(e) =>
                        setReqForm((p) => ({
                          ...p,
                          proposedStatus: e.target.value as AttendanceStatus,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-2 py-2 text-sm"
                    >
                      <option value="Present">Present</option>
                      <option value="Late">Late</option>
                      <option value="Half Day">Half Day</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block font-semibold uppercase">Admin Remarks</label>
                <input
                  type="text"
                  value={reqForm.adminRemarks}
                  onChange={(e) => setReqForm((p) => ({ ...p, adminRemarks: e.target.value }))}
                  placeholder="Optional remarks..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleReviewRequest('Edited')}
                  className="rounded-xl border border-sky-300 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                >
                  Save Edit Only
                </button>
                <button
                  type="button"
                  onClick={() => handleReviewRequest('Rejected')}
                  className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  Reject
                </button>
                <button
                  type="button"
                  onClick={() => handleReviewRequest('Approved')}
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Approve &amp; Auto-Apply</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
