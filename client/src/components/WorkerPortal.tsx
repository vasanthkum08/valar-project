import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  Bell,
  Calendar,
  CalendarDays,
  CalendarHeart,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  IndianRupee,
  KeyRound,
  LayoutGrid,
  LogIn,
  LogOut,
  MapPin,
  Plus,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  apiRequest,
  apiUploadAvatar,
  formatDurationMinutes,
  formatDurationSeconds,
  formatIstTime12,
  getAuthoritativeNow,
  getCurrentMonth,
  getIstParts,
  getTodayLocalDate,
  IST_TIMEZONE,
} from '../lib/api';
import type {
  AnnouncementItem,
  AttendanceRecord,
  GeoLocationData,
  HolidayItem,
  Lang,
  PayrollResponse,
  PortalSummary,
  RequestType,
  ShiftAssignment,
  Shop,
  TaskItem,
  TaskStatus,
  User,
} from '../types';
import { AttendanceCalendarView } from './hr/AttendanceCalendarView';
import { HolidaysPanel } from './hr/HolidaysPanel';
import { PerformanceDocumentsPanel } from './hr/PerformanceDocumentsPanel';
import { RecruitmentOnboardingPanel } from './hr/RecruitmentOnboardingPanel';
import { ShiftsPanel } from './hr/ShiftsPanel';
import { PayrollPanel } from './PayrollPanel';
import { ShopMapCard } from './ShopMapCard';
import {
  PriorityBadge,
  RequestStatusBadge,
  TaskStatusBadge,
} from './StatusBadge';

interface WorkerPortalProps {
  user: User;
  selectedDate: string;
  mode:
    | 'overview'
    | 'calendar'
    | 'requests'
    | 'shifts'
    | 'tasks'
    | 'payroll'
    | 'holidays'
    | 'growth'
    | 'onboarding'
    | 'profile';
  lang: Lang;
  onNavigateTab: (tabId: string) => void;
}

function getGreeting(isTa: boolean): string {
  const hr = Number(getIstParts(getAuthoritativeNow()).hour);
  if (isTa) {
    if (hr < 12) return 'காலை வணக்கம்';
    if (hr < 17) return 'மதிய வணக்கம்';
    return 'மாலை வணக்கம்';
  }
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

function parseShiftTimeMinutes(timeStr?: string, fallbackMinutes = 540): number {
  if (!timeStr) return fallbackMinutes;
  const parts = String(timeStr).split(':').map(Number);
  if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) {
    return fallbackMinutes;
  }
  return parts[0] * 60 + parts[1];
}

export const WorkerPortal: React.FC<WorkerPortalProps> = ({
  user,
  selectedDate,
  mode,
  lang,
  onNavigateTab,
}) => {
  const [profile, setProfile] = useState<User>(user);
  const [shop, setShop] = useState<Shop | null>(null);
  const [todayAttSnapshot, setTodayAttSnapshot] = useState<AttendanceRecord | null>(null);
  const [attendances, setAttendances] = useState<AttendanceRecord[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [myShift, setMyShift] = useState<ShiftAssignment | null>(null);
  const [portalSummary, setPortalSummary] = useState<PortalSummary | null>(null);
  const [allHolidays, setAllHolidays] = useState<HolidayItem[]>([]);
  const [payrollPreview, setPayrollPreview] = useState<PayrollResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [punching, setPunching] = useState(false);
  const [nowClock, setNowClock] = useState<Date>(() => getAuthoritativeNow());

  // Full-screen punch confirmation overlay (shown ONLY after server confirms or fails)
  const [punchOverlay, setPunchOverlay] = useState<{
    type: 'success' | 'error';
    action: 'check-in' | 'check-out';
    time?: string;
    message?: string;
  } | null>(null);

  // Request Composer State
  const [requestType, setRequestType] = useState<RequestType>('Leave');
  const [leaveCategory, setLeaveCategory] = useState('Casual Leave');
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [punchDirection, setPunchDirection] = useState<'IN' | 'OUT'>('OUT');
  const [requestedDate, setRequestedDate] = useState(selectedDate);
  const [endDate, setEndDate] = useState(selectedDate);
  const [proposedCheckIn, setProposedCheckIn] = useState('09:15');
  const [proposedCheckOut, setProposedCheckOut] = useState('18:30');
  const [reason, setReason] = useState('');
  const [submittingReq, setSubmittingReq] = useState(false);

  // Self Profile & Password State
  const [selfPhone, setSelfPhone] = useState(user.phone || '');
  const [selfAddress, setSelfAddress] = useState(user.address || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [savingPwd, setSavingPwd] = useState(false);

  // Task notes
  const [taskNotes, setTaskNotes] = useState<Record<string, string>>({});

  const isTa = lang === 'ta';

  useEffect(() => {
    const t = window.setInterval(() => setNowClock(getAuthoritativeNow()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const month = getCurrentMonth();
      const [
        snapRes,
        attRes,
        reqRes,
        taskRes,
        annRes,
        empRes,
        shiftRes,
        sumRes,
        holRes,
        payRes,
      ] = await Promise.all([
        apiRequest<{ shop: Shop; todayAttendance?: AttendanceRecord | null }>(
          `/dashboard/snapshot?date=${encodeURIComponent(selectedDate)}`
        ),
        apiRequest<{ attendances: AttendanceRecord[] }>('/attendance'),
        apiRequest<{ requests: any[] }>('/requests'),
        apiRequest<{ tasks: TaskItem[] }>('/tasks'),
        apiRequest<{ announcements: AnnouncementItem[] }>('/announcements'),
        apiRequest<{ employee: User }>(`/employees/${user.id}`),
        apiRequest<{ assignments: ShiftAssignment[] }>('/shifts'),
        apiRequest<PortalSummary>(`/portal/summary?month=${encodeURIComponent(month)}`),
        apiRequest<{ holidays: HolidayItem[] }>('/holidays'),
        apiRequest<PayrollResponse>(`/payroll?month=${encodeURIComponent(month)}`),
      ]);
      setShop(snapRes.shop || null);
      setTodayAttSnapshot(snapRes.todayAttendance || null);
      setAttendances(attRes.attendances);
      setNowClock(getAuthoritativeNow());
      setRequests(reqRes.requests);
      setTasks(taskRes.tasks);
      setAnnouncements(annRes.announcements);
      setProfile(empRes.employee);
      setMyShift(shiftRes.assignments[0] || null);
      setPortalSummary(sumRes);
      setAllHolidays(holRes.holidays);
      setPayrollPreview(payRes);
      setSelfPhone(empRes.employee.phone || '');
      setSelfAddress(empRes.employee.address || '');

      const notesInit: Record<string, string> = {};
      taskRes.tasks.forEach((t) => {
        notesInit[t.id] = t.progressNotes || '';
      });
      setTaskNotes(notesInit);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your workspace');
    } finally {
      setLoading(false);
    }
  }, [selectedDate, user.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    setRequestedDate(selectedDate);
    setEndDate(selectedDate);
  }, [selectedDate]);

  const showToast = (msg: string) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(''), 4000);
  };

  const captureBrowserGps = (): Promise<GeoLocationData> =>
    new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve({
          lat: shop?.location?.lat ?? 13.0418,
          lng: shop?.location?.lng ?? 80.2341,
          address: shop?.shopName || user.assignedShop || 'Shop',
        });
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
            address: shop?.shopName || 'Device Location',
          });
        },
        () => {
          resolve({
            lat: shop?.location?.lat ?? 13.0418,
            lng: shop?.location?.lng ?? 80.2341,
            address: shop?.shopName || user.assignedShop || 'Shop',
          });
        },
        { timeout: 3000 }
      );
    });

  const handlePunch = async (action: 'check-in' | 'check-out') => {
    if (punching) return;
    setPunching(true);
    setError('');
    try {
      const loc = await captureBrowserGps();
      const res = await apiRequest<{ attendance: AttendanceRecord; serverTime?: string }>(
        `/attendance/${action}`,
        {
          method: 'POST',
          body: JSON.stringify({ location: loc }),
        }
      );
      setTodayAttSnapshot(res.attendance);
      setNowClock(getAuthoritativeNow());
      const recordedTime =
        action === 'check-in'
          ? res.attendance.checkInDisplay ||
            formatIstTime12(res.attendance.checkInTimestamp || res.attendance.checkIn, true)
          : res.attendance.checkOutDisplay ||
            formatIstTime12(res.attendance.checkOutTimestamp || res.attendance.checkOut, true);
      setPunchOverlay({
        type: 'success',
        action,
        time: recordedTime,
      });
      await loadData();
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : '';
      let friendlyMsg = isTa
        ? 'பதிவு செய்ய முடியவில்லை. மீண்டும் முயற்சிக்கவும்.'
        : 'Unable to record punch. Please try again.';
      if (rawMsg.toLowerCase().includes('already checked in')) {
        friendlyMsg = isTa
          ? 'நீங்கள் ஏற்கனவே இன்று வேலை தொடங்கிவிட்டீர்கள்.'
          : rawMsg;
      } else if (rawMsg.toLowerCase().includes('already checked out')) {
        friendlyMsg = isTa
          ? 'நீங்கள் ஏற்கனவே இன்று வேலை முடித்துவிட்டீர்கள்.'
          : rawMsg;
      } else if (rawMsg.toLowerCase().includes('not checked in')) {
        friendlyMsg = isTa
          ? 'முதலில் வேலை தொடங்கவும் (Punch In).'
          : 'Please Punch In first before punching out.';
      }
      setPunchOverlay({
        type: 'error',
        action,
        message: friendlyMsg,
      });
    } finally {
      setPunching(false);
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmittingReq(true);
    try {
      await apiRequest('/requests', {
        method: 'POST',
        body: JSON.stringify({
          requestType,
          leaveCategory: requestType === 'Leave' ? leaveCategory : undefined,
          isHalfDay: requestType === 'Leave' ? isHalfDay : false,
          punchDirection: requestType === 'Mispunch' ? punchDirection : undefined,
          requestedDate,
          endDate: requestType === 'Leave' && !isHalfDay ? endDate : requestedDate,
          proposedCheckIn:
            requestType === 'Mispunch' || requestType === 'Permission' ? proposedCheckIn : '',
          proposedCheckOut:
            requestType === 'Mispunch' || requestType === 'Permission' ? proposedCheckOut : '',
          reason,
        }),
      });
      setReason('');
      showToast(
        isTa
          ? 'உங்கள் கோரிக்கை HR மேலாளருக்கு அனுப்பப்பட்டது.'
          : 'Request submitted to your HR Manager.'
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send request');
    } finally {
      setSubmittingReq(false);
    }
  };

  const handleCancelRequest = async (reqId: string) => {
    try {
      await apiRequest(`/requests/${reqId}`, { method: 'DELETE' });
      showToast('Pending request cancelled.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel request');
    }
  };

  const handleUpdateTask = async (taskId: string, status: TaskStatus) => {
    setError('');
    try {
      await apiRequest(`/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          progressNotes: taskNotes[taskId] || '',
        }),
      });
      showToast(isTa ? 'வேலை நிலை புதுப்பிக்கப்பட்டது.' : 'Task status updated.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update work');
    }
  };

  const handleSaveSelfProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setError('');
    try {
      await apiRequest('/profile/self', {
        method: 'PATCH',
        body: JSON.stringify({ phone: selfPhone, address: selfAddress }),
      });
      showToast(isTa ? 'தகவல்கள் சேமிக்கப்பட்டன.' : 'Contact details saved.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save details');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setSavingPwd(true);
    setError('');
    try {
      await apiRequest('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: pwdForm.currentPassword,
          newPassword: pwdForm.newPassword,
        }),
      });
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      showToast('Portal password updated successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password update failed');
    } finally {
      setSavingPwd(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      await apiUploadAvatar(file);
      showToast(isTa ? 'புகைப்படம் சேமிக்கப்பட்டது.' : 'Profile photo updated.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo upload failed');
    }
  };

  const todayIst = getTodayLocalDate();
  const todayAtt =
    (todayAttSnapshot && todayAttSnapshot.date === todayIst ? todayAttSnapshot : null) ||
    attendances.find((a) => a.date === todayIst) ||
    null;

  const hasCheckedIn = Boolean(todayAtt?.checkIn || todayAtt?.checkInTimestamp);
  const hasCheckedOut = Boolean(todayAtt?.checkOut || todayAtt?.checkOutTimestamp);
  const workState: 'not_started' | 'working' | 'finished' =
    hasCheckedIn && hasCheckedOut
      ? 'finished'
      : hasCheckedIn
      ? 'working'
      : 'not_started';

  const shiftStartMins = parseShiftTimeMinutes(myShift?.startTime, 9 * 60);
  const shiftEndMinsRaw = parseShiftTimeMinutes(myShift?.endTime, 18 * 60);
  const shiftSpanMinutes =
    shiftEndMinsRaw > shiftStartMins
      ? shiftEndMinsRaw - shiftStartMins
      : shiftEndMinsRaw + 24 * 60 - shiftStartMins;
  const shiftBreakMinutes =
    todayAtt?.shiftBreakMinutes ?? Number(myShift?.breakMinutes ?? 45);
  const requiredWorkingMinutes =
    todayAtt?.requiredWorkingMinutes ?? Math.max(0, shiftSpanMinutes - shiftBreakMinutes);

  const resolveAttIso = (timestamp?: string | null, dateStr?: string, timeStr?: string) => {
    if (timestamp) return timestamp;
    if (dateStr && timeStr) {
      const m = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
      if (m) {
        return `${dateStr}T${String(Number(m[1])).padStart(2, '0')}:${String(Number(m[2])).padStart(2, '0')}:${String(Number(m[3] || 0)).padStart(2, '0')}+05:30`;
      }
    }
    return null;
  };

  const checkInIso = resolveAttIso(todayAtt?.checkInTimestamp, todayAtt?.date, todayAtt?.checkIn);
  const checkOutIso = resolveAttIso(todayAtt?.checkOutTimestamp, todayAtt?.date, todayAtt?.checkOut);

  let grossSeconds = 0;
  let approvedBreakMinutes = 0;
  let workedSeconds = 0;

  if (workState === 'finished') {
    if (typeof todayAtt?.workedSeconds === 'number') {
      workedSeconds = todayAtt.workedSeconds;
      approvedBreakMinutes = todayAtt.approvedBreakMinutes ?? 0;
      grossSeconds = todayAtt.grossSeconds ?? workedSeconds + approvedBreakMinutes * 60;
    } else if (checkInIso && checkOutIso) {
      grossSeconds = Math.max(0, Math.floor((Date.parse(checkOutIso) - Date.parse(checkInIso)) / 1000));
      approvedBreakMinutes =
        typeof todayAtt?.approvedBreakMinutes === 'number'
          ? todayAtt.approvedBreakMinutes
          : grossSeconds >= 4 * 3600
          ? shiftBreakMinutes
          : 0;
      workedSeconds = Math.max(0, grossSeconds - approvedBreakMinutes * 60);
    }
  } else if (workState === 'working' && checkInIso) {
    grossSeconds = Math.max(0, Math.floor((nowClock.getTime() - Date.parse(checkInIso)) / 1000));
    approvedBreakMinutes =
      typeof todayAtt?.approvedBreakMinutes === 'number' && todayAtt.approvedBreakMinutes > 0
        ? todayAtt.approvedBreakMinutes
        : grossSeconds >= 4 * 3600
        ? shiftBreakMinutes
        : 0;
    workedSeconds = Math.max(0, grossSeconds - approvedBreakMinutes * 60);
  }

  const workedMinutes = Math.floor(workedSeconds / 60);
  const remainingSeconds = Math.max(0, requiredWorkingMinutes * 60 - workedSeconds);
  const remainingMinutes = Math.max(0, requiredWorkingMinutes - workedMinutes);
  const shiftProgressPct =
    requiredWorkingMinutes > 0
      ? Math.min(100, Math.round((workedSeconds / (requiredWorkingMinutes * 60)) * 100))
      : 0;

  const workStartDisplay = hasCheckedIn
    ? todayAtt?.checkInDisplay ||
      formatIstTime12(todayAtt?.checkInTimestamp || todayAtt?.checkIn, Boolean(todayAtt?.checkInTimestamp))
    : '—';
  const workEndDisplay = hasCheckedOut
    ? todayAtt?.checkOutDisplay ||
      formatIstTime12(todayAtt?.checkOutTimestamp || todayAtt?.checkOut, Boolean(todayAtt?.checkOutTimestamp))
    : '—';
  const workedDisplay =
    workState === 'working' || (workedSeconds > 0 && workedSeconds < 3600)
      ? formatDurationSeconds(workedSeconds, true)
      : formatDurationSeconds(workedSeconds, false);

  const firstName = (profile.fullName || user.fullName).split(' ')[0];
  const initials = (profile.fullName || user.fullName)
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const formattedToday = nowClock.toLocaleDateString('en-IN', {
    timeZone: IST_TIMEZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const formattedTime = formatIstTime12(nowClock, true);

  const mStats = portalSummary?.monthStats;
  const ringPct = mStats?.attendancePct ?? 0;
  const ringCirc = 2 * Math.PI * 24;
  const ringOffset = ringCirc - (ringPct / 100) * ringCirc;
  const mySlip = payrollPreview?.slips?.[0];
  const openTasksCount = tasks.filter((t) => t.status !== 'Completed').length;

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          {success}
        </div>
      )}

      {mode === 'overview' && (
        <div className="space-y-6">
          {/* Welcome Header Row */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.fullName}
                  className="h-12 w-12 rounded-2xl object-cover ring-2 ring-emerald-400/50"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/20 text-sm font-extrabold text-emerald-400 ring-1 ring-emerald-400/30">
                  {initials}
                </div>
              )}
              <div>
                <p className="text-xs font-medium text-slate-500">{formattedToday}</p>
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
                  {getGreeting(isTa)}, {firstName}
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs">
                <MapPin className="h-3.5 w-3.5 text-emerald-500" />
                <span>
                  {shop?.shopName || user.assignedShop} ({user.employeeId})
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setRequestType('Leave');
                  onNavigateTab('wrk-requests');
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-emerald-300 px-4 py-1.5 text-xs font-bold text-emerald-950 shadow-xs transition hover:bg-emerald-200"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isTa ? 'புதிய கோரிக்கை' : 'New Request'}</span>
              </button>
            </div>
          </div>

          {/* Flagship 2-Column Bento Layout */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* LEFT HERO COLUMN (7 cols) */}
            <div className="space-y-5 lg:col-span-7">
              {/* TODAY'S ATTENDANCE Deep Forest-Emerald Hero Card */}
              <div className="overflow-hidden rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-[#0e3422] via-[#13462f] to-[#1b6745] p-6 text-white shadow-xl">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold tracking-widest text-emerald-200/80 uppercase">
                      {isTa ? 'இன்றைய வருகை · IST' : "Today's Attendance · IST"}
                    </p>
                    <p className="mt-1 font-mono text-2xl font-extrabold tracking-tight tabular-nums sm:text-4xl">
                      {formattedTime}
                    </p>
                    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-emerald-100/85">
                      <Clock className="h-3.5 w-3.5 text-emerald-300" />
                      <span>
                        {myShift
                          ? `${myShift.shiftName} · ${formatIstTime12(myShift.startTime, false)} – ${formatIstTime12(myShift.endTime, false)} · ${shiftBreakMinutes}m break`
                          : `General Shift · 09:00 AM – 06:00 PM · ${shiftBreakMinutes}m break`}
                      </span>
                    </p>
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold backdrop-blur-xs ${
                      workState === 'finished'
                        ? 'bg-emerald-300 text-emerald-950'
                        : workState === 'working'
                        ? 'bg-sky-300/20 text-sky-200 ring-1 ring-sky-300/40'
                        : 'bg-white/10 text-emerald-100 ring-1 ring-white/20'
                    }`}
                  >
                    {workState === 'finished'
                      ? isTa
                        ? 'முடிந்தது'
                        : 'Shift Completed'
                      : workState === 'working'
                      ? isTa
                        ? 'பணியில்'
                        : 'Checked In'
                      : isTa
                      ? 'தொடங்கவில்லை'
                      : 'Not Checked In'}
                  </span>
                </div>

                {/* 3 Glass Metric Tiles */}
                <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
                  <div className="flex flex-col justify-between rounded-2xl border border-white/15 bg-white/10 p-2.5 backdrop-blur-xs sm:p-3">
                    <p className="text-[10px] font-medium text-emerald-100/75 sm:text-[11px]">
                      {isTa ? 'தொடக்கம்' : 'Work Start'}
                    </p>
                    <p
                      data-testid="work-start-time"
                      className="mt-1 font-mono text-[11px] font-extrabold tabular-nums sm:text-base"
                    >
                      {workStartDisplay}
                    </p>
                  </div>
                  <div className="flex flex-col justify-between rounded-2xl border border-white/15 bg-white/10 p-2.5 backdrop-blur-xs sm:p-3">
                    <p className="text-[10px] font-medium text-emerald-100/75 sm:text-[11px]">
                      {isTa ? 'முடிவு' : 'Work End'}
                    </p>
                    <p
                      data-testid="work-end-time"
                      className="mt-1 font-mono text-[11px] font-extrabold tabular-nums sm:text-base"
                    >
                      {workEndDisplay}
                    </p>
                  </div>
                  <div className="flex flex-col justify-between rounded-2xl border border-white/15 bg-white/10 p-2.5 backdrop-blur-xs sm:p-3">
                    <p className="text-[10px] font-medium text-emerald-100/75 sm:text-[11px]">
                      {isTa ? 'பணி நேரம்' : 'Total Duration'}
                    </p>
                    <p
                      data-testid="work-total-duration"
                      className="mt-1 font-mono text-[11px] font-extrabold tabular-nums sm:text-base"
                    >
                      {workedDisplay}
                    </p>
                  </div>
                </div>

                {/* Shift Progress & Remaining Working Hours */}
                <div className="mt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-100/85">
                    <span>
                      {remainingSeconds > 0
                        ? isTa
                          ? `மீதமுள்ள நேரம்: ${formatDurationMinutes(remainingMinutes)}`
                          : `Remaining: ${formatDurationMinutes(remainingMinutes)}`
                        : isTa
                        ? 'பணி இலக்கு நிறைவடைந்தது ✓'
                        : 'Shift hours completed ✓'}
                      {approvedBreakMinutes > 0
                        ? ` · Break deducted: ${approvedBreakMinutes}m`
                        : ''}
                    </span>
                    <span className="font-mono font-bold">
                      {shiftProgressPct}% of {formatDurationMinutes(requiredWorkingMinutes)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-black/25">
                    <div
                      className="h-full rounded-full bg-emerald-300 transition-all duration-500"
                      style={{ width: `${shiftProgressPct}%` }}
                    />
                  </div>
                </div>

                {/* Location / Geofence Indicator */}
                <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/20 px-3.5 py-2 text-xs text-emerald-100">
                  <span className="inline-flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-emerald-300" />
                    <span>
                      Location Ready • {shop?.shopName || user.assignedShop} (
                      {shop?.location?.geofenceRadiusMeters || 150}m radius)
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('wrk-shifts')}
                    className="font-semibold text-emerald-300 hover:underline"
                  >
                    Map
                  </button>
                </div>

                {/* Split Action Buttons */}
                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:gap-3">
                  <button
                    type="button"
                    disabled={punching || workState !== 'not_started'}
                    onClick={() => handlePunch('check-in')}
                    className={`flex min-h-[58px] items-center justify-center gap-2 rounded-2xl px-2.5 py-2.5 text-left text-white shadow-lg transition active:scale-[0.98] disabled:cursor-not-allowed sm:gap-3 sm:px-4 sm:py-3 ${
                      workState === 'not_started'
                        ? 'bg-[#1ea866] hover:bg-[#22b870] disabled:opacity-60'
                        : 'border border-emerald-300/25 bg-[#123d2a]/85 text-emerald-100 opacity-85'
                    }`}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/20 sm:h-9 sm:w-9">
                      <LogIn className="h-4 w-4 sm:h-5 sm:w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold leading-tight sm:text-sm">
                        {isTa ? 'வேலை தொடங்கு' : 'Check In'}
                      </p>
                      <p className="font-mono text-[10px] tabular-nums text-white/90 sm:text-[11px]">
                        {punching && workState === 'not_started'
                          ? isTa
                            ? 'பதிவு செய்கிறது...'
                            : 'Recording...'
                          : workState === 'not_started'
                          ? isTa
                            ? 'Punch In'
                            : 'Tap to check in'
                          : workStartDisplay}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={punching || workState !== 'working'}
                    onClick={() => handlePunch('check-out')}
                    className={`flex min-h-[58px] items-center justify-center gap-2 rounded-2xl px-2.5 py-2.5 text-left transition active:scale-[0.98] disabled:cursor-not-allowed sm:gap-3 sm:px-4 sm:py-3 ${
                      workState === 'working'
                        ? 'bg-[#c9382b] text-white shadow-lg hover:bg-[#dc4436] disabled:opacity-60'
                        : 'border border-rose-300/20 bg-[#2d1715]/85 text-rose-200 opacity-75'
                    }`}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/10 sm:h-9 sm:w-9">
                      <LogOut className="h-4 w-4 sm:h-5 sm:w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold leading-tight sm:text-sm">
                        {isTa ? 'வேலை முடி' : 'Check Out'}
                      </p>
                      <p className="font-mono text-[10px] tabular-nums opacity-90 sm:text-[11px]">
                        {punching && workState === 'working'
                          ? isTa
                            ? 'பதிவு செய்கிறது...'
                            : 'Recording...'
                          : workState === 'finished'
                          ? workEndDisplay
                          : workState === 'working'
                          ? isTa
                            ? 'வெளியேற அழுத்தவும்'
                            : 'Tap to check out'
                          : isTa
                          ? 'முதலில் IN செய்யவும்'
                          : 'Check in first'}
                      </p>
                    </div>
                  </button>
                </div>

                {/* All Services Hub Link Bar */}
                <button
                  type="button"
                  onClick={() => onNavigateTab('wrk-calendar')}
                  className="mt-4 flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl bg-[#dcece2] px-4 py-3 text-left text-emerald-950 transition hover:bg-white"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-950/10">
                      <LayoutGrid className="h-4 w-4 text-emerald-900" />
                    </span>
                    <div>
                      <p className="text-xs font-extrabold uppercase tracking-wide">
                        {isTa ? 'முழு விவரம்' : 'Attendance & Services Hub'}
                      </p>
                      <p className="text-[11px] font-medium text-emerald-900/75">
                        Calendar, daily log, leave, payslips &amp; more
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </button>
              </div>

              {/* Quick Actions 2x3 Sleek Bento Grid */}
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">
                    {isTa ? 'விரைவு சேவைகள்' : 'Quick Actions'}
                  </h2>
                  <span className="text-[11px] text-slate-500">1-Tap Self Service</span>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {[
                    {
                      id: 'leave',
                      title: isTa ? 'விடுப்பு' : 'Ask Leave',
                      sub: 'CL / EL / SL / LOP',
                      icon: Calendar,
                      tint: 'bg-sky-500/15 text-sky-400',
                      action: () => {
                        setRequestType('Leave');
                        onNavigateTab('wrk-requests');
                      },
                    },
                    {
                      id: 'mispunch',
                      title: isTa ? 'பதிவு சரிசெய்' : 'Missed Punch',
                      sub: 'Fix IN / OUT time',
                      icon: Clock,
                      tint: 'bg-violet-500/15 text-violet-400',
                      action: () => {
                        setRequestType('Mispunch');
                        onNavigateTab('wrk-requests');
                      },
                    },
                    {
                      id: 'permission',
                      title: isTa ? 'அனுமதி' : 'Permission',
                      sub: 'Short time off',
                      icon: Sparkles,
                      tint: 'bg-amber-500/15 text-amber-400',
                      action: () => {
                        setRequestType('Permission');
                        onNavigateTab('wrk-requests');
                      },
                    },
                    {
                      id: 'weekoff',
                      title: isTa ? 'வார விடுமுறை' : 'Week Off',
                      sub: 'Swap weekly off',
                      icon: CalendarDays,
                      tint: 'bg-indigo-500/15 text-indigo-400',
                      action: () => {
                        setRequestType('Week Off');
                        onNavigateTab('wrk-requests');
                      },
                    },
                    {
                      id: 'salary',
                      title: isTa ? 'சம்பளம்' : 'Salary & Slip',
                      sub: mySlip
                        ? `Net ₹${mySlip.netPay.toLocaleString('en-IN')}`
                        : 'Download PDF',
                      icon: IndianRupee,
                      tint: 'bg-emerald-500/15 text-emerald-400',
                      action: () => onNavigateTab('wrk-payroll'),
                    },
                    {
                      id: 'tasks',
                      title: isTa ? 'என் வேலைகள்' : 'My Tasks',
                      sub: `${openTasksCount} pending tasks`,
                      icon: ClipboardList,
                      tint: 'bg-orange-500/15 text-orange-400',
                      action: () => onNavigateTab('wrk-tasks'),
                    },
                  ].map((card) => {
                    const Icon = card.icon;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={card.action}
                        className="group flex min-h-[82px] items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-emerald-400/50"
                      >
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${card.tint}`}
                        >
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-slate-900">{card.title}</p>
                          <p className="truncate text-[11px] text-slate-500">{card.sub}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Updates & Notices Feed */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <div className="flex items-center gap-2">
                    <Bell className="h-4 w-4 text-emerald-500" />
                    <h3 className="text-sm font-bold text-slate-900">
                      {isTa ? 'அறிவிப்புகள் & பதிவுகள்' : 'Updates & Notices'}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('wrk-calendar')}
                    className="text-xs font-semibold text-emerald-500 hover:underline"
                  >
                    View all →
                  </button>
                </div>

                <div className="mt-3 space-y-2.5">
                  {announcements.map((ann) => (
                    <div
                      key={ann.id}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <PriorityBadge priority={ann.priority} />
                        <span className="text-[10px] text-slate-500">{ann.createdByName}</span>
                      </div>
                      <p className="mt-1.5 font-bold text-slate-900">{ann.title}</p>
                      <p className="mt-0.5 text-slate-600">{ann.message}</p>
                    </div>
                  ))}

                  {(portalSummary?.updates || []).slice(0, 3).map((u) => (
                    <div
                      key={u.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">{u.description}</p>
                        <p className="text-[10px] text-slate-500">
                          {new Date(u.createdAt).toLocaleString('en-IN')}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        {u.action}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* RIGHT INSIGHTS COLUMN (5 cols) */}
            <div className="space-y-5 lg:col-span-5">
              {/* THIS MONTH Circular Attendance Ring Card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center gap-4">
                  <div className="relative h-16 w-16 shrink-0">
                    <svg viewBox="0 0 60 60" className="h-full w-full -rotate-90">
                      <circle
                        cx="30"
                        cy="30"
                        r="24"
                        fill="transparent"
                        stroke="#27272a"
                        strokeWidth="5"
                        className="opacity-30"
                      />
                      <circle
                        cx="30"
                        cy="30"
                        r="24"
                        fill="transparent"
                        stroke="#10b981"
                        strokeWidth="5"
                        strokeLinecap="round"
                        strokeDasharray={ringCirc}
                        strokeDashoffset={ringOffset}
                      />
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center text-xs font-extrabold text-slate-900 tabular-nums">
                      {ringPct}%
                    </div>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                      {isTa ? 'இந்த மாதம்' : 'This Month'}
                    </p>
                    <h3 className="text-base font-extrabold text-slate-900">
                      {nowClock.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {mStats?.totalHours ?? 0} hrs worked ({mStats?.totalLogs ?? 0} logged days)
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-4 gap-2 text-center text-xs">
                  <div className="rounded-xl bg-emerald-50 p-2.5">
                    <p className="text-base font-extrabold text-emerald-700">
                      {mStats?.present ?? 0}
                    </p>
                    <p className="text-[10px] font-semibold text-emerald-600">Present</p>
                  </div>
                  <div className="rounded-xl bg-rose-50 p-2.5">
                    <p className="text-base font-extrabold text-rose-700">
                      {mStats?.absent ?? 0}
                    </p>
                    <p className="text-[10px] font-semibold text-rose-600">Absent</p>
                  </div>
                  <div className="rounded-xl bg-amber-50 p-2.5">
                    <p className="text-base font-extrabold text-amber-700">
                      {mStats?.late ?? 0}
                    </p>
                    <p className="text-[10px] font-semibold text-amber-600">Late</p>
                  </div>
                  <div className="rounded-xl bg-sky-50 p-2.5">
                    <p className="text-base font-extrabold text-sky-700">
                      {mStats?.leave ?? 0}
                    </p>
                    <p className="text-[10px] font-semibold text-sky-600">Leave</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigateTab('wrk-calendar')}
                  className="mt-4 flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 transition hover:border-emerald-400/50"
                >
                  <span>{isTa ? 'நாட்காட்டியைப் பார்' : 'Open Attendance Calendar'}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Leave Balance Card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    {isTa ? 'விடுப்பு இருப்பு' : 'Leave Balance'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setRequestType('Leave');
                      onNavigateTab('wrk-requests');
                    }}
                    className="text-xs font-bold text-emerald-500 hover:underline"
                  >
                    Apply →
                  </button>
                </div>

                <div className="mt-4 space-y-3.5">
                  {(portalSummary?.leaveBalances || [])
                    .filter((b) => b.code !== 'LOP')
                    .map((b) => {
                      const pct = b.total > 0 ? Math.round((b.available / b.total) * 100) : 0;
                      return (
                        <div key={b.code} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-800">{b.name}</span>
                            <span className="font-mono font-bold text-slate-900">
                              {b.available}{' '}
                              <span className="font-normal text-slate-500">/ {b.total}</span>
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-emerald-400 transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          {b.pending > 0 && (
                            <p className="text-[11px] font-medium text-amber-500">
                              {b.pending} day(s) pending approval
                            </p>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>

              {/* Upcoming Holidays Card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    {isTa ? 'வரவிருக்கும் விடுமுறைகள்' : 'Upcoming Holidays'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('wrk-holidays')}
                    className="text-xs font-bold text-emerald-500 hover:underline"
                  >
                    View all →
                  </button>
                </div>

                <div className="mt-3 space-y-2.5">
                  {(portalSummary?.upcomingHolidays || []).length === 0 ? (
                    <p className="flex items-center gap-2 text-xs text-slate-500">
                      <CalendarHeart className="h-4 w-4 text-slate-400" />
                      No upcoming holidays left this month
                    </p>
                  ) : (
                    (portalSummary?.upcomingHolidays || []).slice(0, 3).map((h) => (
                      <div
                        key={h.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                      >
                        <div>
                          <p className="font-bold text-slate-900">{h.name}</p>
                          <p className="text-[11px] text-slate-500">{h.type}</p>
                        </div>
                        <span className="shrink-0 rounded-lg bg-emerald-100 px-2.5 py-1 font-mono text-[11px] font-bold text-emerald-800">
                          {h.date}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Salary & Growth Snapshot (Beats Reference Portal!) */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    My Compensation &amp; Growth
                  </h3>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    Live
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('wrk-payroll')}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-left transition hover:border-emerald-400/50"
                  >
                    <p className="flex items-center gap-1 text-[11px] text-slate-500">
                      <IndianRupee className="h-3.5 w-3.5 text-emerald-500" /> Est. Net Pay
                    </p>
                    <p className="mt-1 font-mono text-base font-extrabold text-slate-900">
                      ₹{mySlip ? mySlip.netPay.toLocaleString('en-IN') : '—'}
                    </p>
                    <p className="mt-0.5 text-[10px] font-semibold text-emerald-500">
                      Download Payslip →
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigateTab('wrk-growth')}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-left transition hover:border-emerald-400/50"
                  >
                    <p className="flex items-center gap-1 text-[11px] text-slate-500">
                      <Award className="h-3.5 w-3.5 text-amber-400" /> KPIs &amp; Docs
                    </p>
                    <p className="mt-1 text-base font-extrabold text-slate-900">
                      Performance
                    </p>
                    <p className="mt-0.5 text-[10px] font-semibold text-emerald-500">
                      Reviews &amp; KYC Vault →
                    </p>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {mode === 'calendar' && (
        <AttendanceCalendarView
          attendances={attendances}
          holidays={allHolidays}
          lang={lang}
        />
      )}

      {mode === 'shifts' && (
        <div className="space-y-5">
          <ShiftsPanel role="worker" lang={lang} />
          <ShopMapCard
            shopCode={user.assignedShop || 'SHOP-05'}
            shopName={shop?.shopName || ''}
            shopLocation={shop?.location}
            checkInLocation={todayAtt?.checkInLocation}
          />
        </div>
      )}

      {mode === 'holidays' && <HolidaysPanel role="worker" lang={lang} />}

      {mode === 'requests' && (
        <div className="space-y-5">
          {/* Leave Quota Cards */}
          <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
            {(portalSummary?.leaveBalances || []).map((b) => (
              <div
                key={b.code}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">{b.name}</span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                    {b.code}
                  </span>
                </div>
                <p className="mt-2 font-mono text-2xl font-extrabold text-slate-900">
                  {b.available}
                  <span className="text-xs font-normal text-slate-500"> / {b.total}</span>
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {b.used} used • {b.pending} pending
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-base font-bold text-slate-900">
              {isTa ? 'புதிய கோரிக்கை சமர்ப்பிக்கவும்' : 'Submit Employee Request'}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Choose Leave, Missed Punch, Permission, or Week Off — goes directly to your HR Manager.
            </p>

            <form onSubmit={handleSubmitRequest} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    { id: 'Leave', label: isTa ? 'விடுப்பு' : 'Leave' },
                    { id: 'Mispunch', label: isTa ? 'பதிவு சரிசெய்' : 'Missed Punch' },
                    { id: 'Permission', label: isTa ? 'அனுமதி' : 'Permission' },
                    { id: 'Week Off', label: isTa ? 'வார விடுப்பு' : 'Week Off' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setRequestType(t.id)}
                    className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold transition ${
                      requestType === t.id
                        ? 'border-emerald-400 bg-emerald-300 text-emerald-950'
                        : 'border-slate-200 bg-slate-50 text-slate-700'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {requestType === 'Leave' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Leave Type
                    </label>
                    <select
                      value={leaveCategory}
                      onChange={(e) => setLeaveCategory(e.target.value)}
                      className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                    >
                      {(portalSummary?.leaveBalances || []).map((b) => (
                        <option key={b.code} value={b.name}>
                          {b.name} ({b.available} available)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-end">
                    <label className="flex min-h-[46px] w-full cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={isHalfDay}
                        onChange={(e) => setIsHalfDay(e.target.checked)}
                      />
                      <span>Half-Day Leave (0.5 day)</span>
                    </label>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    {requestType === 'Leave' && !isHalfDay ? 'From Date' : 'Date'}
                  </label>
                  <input
                    type="date"
                    required
                    value={requestedDate}
                    onChange={(e) => setRequestedDate(e.target.value)}
                    className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>

                {requestType === 'Leave' && !isHalfDay && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      To Date
                    </label>
                    <input
                      type="date"
                      required
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                    />
                  </div>
                )}
              </div>

              {(requestType === 'Mispunch' || requestType === 'Permission') && (
                <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200 sm:grid-cols-3">
                  {requestType === 'Mispunch' && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Missed Punch Type
                      </label>
                      <select
                        value={punchDirection}
                        onChange={(e) => setPunchDirection(e.target.value as 'IN' | 'OUT')}
                        className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                      >
                        <option value="IN">Missed Check-IN</option>
                        <option value="OUT">Missed Check-OUT</option>
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      From / Check-In
                    </label>
                    <input
                      type="time"
                      value={proposedCheckIn}
                      onChange={(e) => setProposedCheckIn(e.target.value)}
                      className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      To / Check-Out
                    </label>
                    <input
                      type="time"
                      value={proposedCheckOut}
                      onChange={(e) => setProposedCheckOut(e.target.value)}
                      className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  {isTa ? 'காரணம்' : 'Reason'}
                </label>
                <textarea
                  required
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Write a brief reason..."
                  className="w-full rounded-xl border border-slate-300 p-3 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submittingReq}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-300 px-5 py-3 text-sm font-bold text-emerald-950 hover:bg-emerald-200 disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                <span>{submittingReq ? 'Sending...' : 'Submit Request'}</span>
              </button>
            </form>
          </div>

          {/* Requests History */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h3 className="text-base font-bold text-slate-900">
                My Requests History ({requests.length})
              </h3>
            </div>

            <div className="divide-y divide-slate-200 md:hidden">
              {requests.map((r) => (
                <div key={r.id} className="space-y-2 p-4 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">
                      {r.requestType}
                      {r.leaveCategory ? ` (${r.leaveCategory})` : ''}
                    </span>
                    <RequestStatusBadge status={r.status} />
                  </div>
                  <p className="font-mono text-xs text-slate-500">
                    {r.requestedDate}
                    {r.endDate && r.endDate !== r.requestedDate ? ` → ${r.endDate}` : ''}
                  </p>
                  <p className="text-xs text-slate-700">{r.reason}</p>
                  {r.status === 'Pending' && (
                    <button
                      type="button"
                      onClick={() => handleCancelRequest(r.id)}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700"
                    >
                      Cancel Request
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-900 text-xs text-white uppercase">
                  <tr>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Dates</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Action / Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {requests.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-xs font-bold">
                        {r.requestType}
                        {r.leaveCategory ? ` • ${r.leaveCategory}` : ''}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        {r.requestedDate}
                        {r.endDate && r.endDate !== r.requestedDate ? ` → ${r.endDate}` : ''}
                      </td>
                      <td className="max-w-xs px-4 py-3 text-xs text-slate-700">{r.reason}</td>
                      <td className="px-4 py-3">
                        <RequestStatusBadge status={r.status} />
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {r.status === 'Pending' ? (
                          <button
                            type="button"
                            onClick={() => handleCancelRequest(r.id)}
                            className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                          >
                            Cancel
                          </button>
                        ) : (
                          <span className="text-slate-600">{r.adminRemarks || 'Reviewed'}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {mode === 'payroll' && <PayrollPanel role="worker" lang={lang} />}

      {mode === 'growth' && (
        <PerformanceDocumentsPanel role="worker" onNotify={showToast} />
      )}

      {mode === 'onboarding' && (
        <RecruitmentOnboardingPanel role="worker" defaultSubTab="onboarding" />
      )}

      {mode === 'tasks' && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 px-5 py-4">
            <h3 className="text-base font-bold text-slate-900">
              {isTa ? 'என் வேலைகள்' : 'My Tasks & Assignments'} ({tasks.length})
            </h3>
          </div>
          {loading ? (
            <div className="p-6 text-center text-sm text-slate-500">Loading...</div>
          ) : tasks.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">No tasks assigned yet.</div>
          ) : (
            <div className="divide-y divide-slate-200">
              {tasks.map((task) => (
                <div key={task.id} className="space-y-3 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h4 className="text-base font-bold text-slate-900">{task.title}</h4>
                      <p className="mt-0.5 text-xs text-slate-600">{task.description}</p>
                      <p className="mt-1 text-xs font-medium text-slate-500">Due: {task.dueDate}</p>
                    </div>
                    <TaskStatusBadge status={task.status} />
                  </div>

                  <input
                    type="text"
                    value={taskNotes[task.id] ?? ''}
                    onChange={(e) =>
                      setTaskNotes((prev) => ({ ...prev, [task.id]: e.target.value }))
                    }
                    placeholder="Add progress note..."
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />

                  <div className="grid grid-cols-3 gap-2">
                    {(['Pending', 'In Progress', 'Completed'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => handleUpdateTask(task.id, st)}
                        className={`min-h-[44px] rounded-xl px-2 text-xs font-bold transition ${
                          task.status === st
                            ? 'bg-emerald-300 text-emerald-950'
                            : 'border border-slate-200 bg-slate-50 text-slate-700'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {mode === 'profile' && (
        <div className="space-y-6">
          {/* Profile Hero Banner */}
          <div className="rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-[#0e3422] via-[#13462f] to-[#1a5f40] p-6 text-white shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                {profile.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.fullName}
                    className="h-20 w-20 rounded-2xl object-cover ring-2 ring-emerald-300"
                  />
                ) : (
                  <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-white/15 text-2xl font-extrabold">
                    {initials}
                  </div>
                )}
                <div>
                  <span className="rounded-full bg-emerald-300 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-950 uppercase">
                    Employee
                  </span>
                  <h2 className="mt-1.5 text-2xl font-extrabold">{profile.fullName}</h2>
                  <p className="text-xs text-emerald-100/85">
                    {profile.employeeId} • {profile.jobTitle} • {shop?.shopName || profile.assignedShop}
                  </p>
                </div>
              </div>

              <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl bg-white/15 px-4 text-xs font-bold text-white backdrop-blur-xs hover:bg-white/25">
                <Upload className="h-4 w-4" />
                <span>Update Photo</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Personal & Contact Form */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
                <FileText className="h-4 w-4 text-emerald-500" />
                <h3 className="text-sm font-bold text-slate-900">Employment &amp; Contact Details</h3>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-slate-500">Employee Code</p>
                  <p className="mt-0.5 font-mono font-bold text-slate-900">{profile.employeeId}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-slate-500">Department</p>
                  <p className="mt-0.5 font-bold text-slate-900">{profile.department}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-slate-500">Email</p>
                  <p className="mt-0.5 truncate font-semibold text-slate-900">{profile.email}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-slate-500">Joined On</p>
                  <p className="mt-0.5 font-mono font-bold text-slate-900">{profile.joinedAt}</p>
                </div>
              </div>

              <form onSubmit={handleSaveSelfProfile} className="mt-4 space-y-3 text-xs">
                <div>
                  <label className="mb-1 block font-semibold text-slate-600">Mobile Number</label>
                  <input
                    type="text"
                    value={selfPhone}
                    onChange={(e) => setSelfPhone(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-600">Address</label>
                  <input
                    type="text"
                    value={selfAddress}
                    onChange={(e) => setSelfAddress(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="min-h-[44px] w-full rounded-xl bg-emerald-300 px-4 text-sm font-bold text-emerald-950 hover:bg-emerald-200 disabled:opacity-60"
                >
                  {savingProfile ? 'Saving...' : 'Save Contact Details'}
                </button>
              </form>
            </div>

            {/* Password Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
                <KeyRound className="h-4 w-4 text-emerald-500" />
                <h3 className="text-sm font-bold text-slate-900">Change Portal Password</h3>
              </div>
              <form onSubmit={handleChangePassword} className="mt-4 space-y-3 text-xs">
                <div>
                  <label className="mb-1 block font-semibold text-slate-600">
                    Current Password / PIN
                  </label>
                  <input
                    type="password"
                    required
                    value={pwdForm.currentPassword}
                    onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-600">New Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={pwdForm.newPassword}
                    onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-600">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={pwdForm.confirmPassword}
                    onChange={(e) => setPwdForm({ ...pwdForm, confirmPassword: e.target.value })}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingPwd}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm font-bold text-slate-900 hover:border-emerald-400/50 disabled:opacity-60"
                >
                  {savingPwd ? 'Updating...' : 'Save New Password'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Punch Confirmation Overlay (Shown ONLY after server confirms or fails) */}
      {punchOverlay && (
        <div
          className={`fixed inset-0 z-50 flex flex-col items-center justify-center p-6 text-center text-white ${
            punchOverlay.type === 'success' ? 'bg-[#15803d]' : 'bg-[#b91c1c]'
          }`}
        >
          {punchOverlay.type === 'success' ? (
            <>
              <div className="flex h-28 w-28 items-center justify-center rounded-full bg-white/20">
                <CheckCircle2 className="h-20 w-20 text-white" />
              </div>
              <h2 className="mt-6 text-3xl font-extrabold">
                {punchOverlay.action === 'check-in'
                  ? isTa
                    ? 'வேலை தொடங்கியது!'
                    : 'Work Started!'
                  : isTa
                  ? 'வேலை முடிந்தது!'
                  : 'Work Finished!'}
              </h2>
              <p className="mt-1 text-base font-medium text-white/90">
                {punchOverlay.action === 'check-in'
                  ? isTa
                    ? 'Punch In Recorded'
                    : 'Check-In Recorded'
                  : isTa
                  ? 'Punch Out Recorded'
                  : 'Check-Out Recorded'}
              </p>
              <p className="mt-3 rounded-2xl bg-black/20 px-6 py-2 font-mono text-2xl font-extrabold">
                {punchOverlay.time}
              </p>
              <button
                type="button"
                onClick={() => setPunchOverlay(null)}
                className="mt-8 min-h-[54px] w-full max-w-xs rounded-2xl bg-white px-6 py-3 text-lg font-extrabold text-[#15803d] shadow-xl"
              >
                OK
              </button>
            </>
          ) : (
            <>
              <div className="flex h-28 w-28 items-center justify-center rounded-full bg-white/20">
                <ShieldAlert className="h-20 w-20 text-white" />
              </div>
              <h2 className="mt-6 text-2xl font-extrabold leading-snug">
                {punchOverlay.message ||
                  (isTa
                    ? 'பதிவு செய்ய முடியவில்லை. மீண்டும் முயற்சிக்கவும்.'
                    : 'Unable to record punch. Please try again.')}
              </h2>
              <div className="mt-8 flex w-full max-w-xs flex-col gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const retryAction = punchOverlay.action;
                    setPunchOverlay(null);
                    handlePunch(retryAction);
                  }}
                  className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-white px-6 py-3 text-base font-extrabold text-[#b91c1c] shadow-xl"
                >
                  <RotateCcw className="h-5 w-5" />
                  <span>{isTa ? 'மீண்டும் முயற்சி / Retry' : 'Retry'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPunchOverlay(null)}
                  className="min-h-[48px] w-full rounded-2xl border border-white/40 px-6 py-2.5 text-sm font-bold text-white"
                >
                  {isTa ? 'மூடு / Close' : 'Close'}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
