import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell,
  Building2,
  Check,
  CheckCheck,
  Clock,
  LogIn,
  LogOut,
  X,
} from 'lucide-react';
import { apiRequest, getStoredToken } from '../lib/api';
import type { AnnouncementItem, AttendanceNotificationItem, User } from '../types';
import { PriorityBadge } from './StatusBadge';

interface AttendanceNotificationsBellProps {
  user: User;
  announcements: AnnouncementItem[];
  isTa: boolean;
}

interface NotificationsResponse {
  notifications: AttendanceNotificationItem[];
  unreadCount: number;
  totalCount: number;
}

export const AttendanceNotificationsBell: React.FC<AttendanceNotificationsBellProps> = ({
  user,
  announcements,
  isTa,
}) => {
  const [bellOpen, setBellOpen] = useState(false);
  const [viewAllOpen, setViewAllOpen] = useState(false);
  const [dropdownTab, setDropdownTab] = useState<'attendance' | 'notices'>('attendance');
  const [modalFilter, setModalFilter] = useState<'all' | 'unread' | 'check-in' | 'check-out'>(
    'all'
  );
  const [notifications, setNotifications] = useState<AttendanceNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [liveConnected, setLiveConnected] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await apiRequest<NotificationsResponse>('/notifications?limit=100');
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
      setTotalCount(res.totalCount);
    } catch {
      // Keep current state on transient network errors
    }
  }, []);

  // Initial load + focus/visibility/interval fallback sync
  useEffect(() => {
    fetchNotifications();

    const onFocus = () => fetchNotifications();
    const onVisibility = () => {
      if (!document.hidden) fetchNotifications();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);

    const pollTimer = window.setInterval(() => {
      if (!document.hidden) {
        fetchNotifications();
      }
    }, 15000);

    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(pollTimer);
    };
  }, [fetchNotifications, user.id]);

  // Real-time Server-Sent Events (SSE) stream over authenticated fetch
  useEffect(() => {
    let active = true;
    let controller: AbortController | null = null;
    let retryTimer: number | null = null;
    let retryDelay = 3000;

    const connectStream = async () => {
      if (!active) return;
      const token = getStoredToken();
      if (!token) return;

      controller = new AbortController();
      try {
        const response = await fetch('/api/notifications/stream', {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (!response.ok || !response.body) {
          throw new Error(`Stream status ${response.status}`);
        }
        setLiveConnected(true);
        retryDelay = 3000;

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (active) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let boundary = buffer.indexOf('\n\n');
          while (boundary !== -1) {
            const rawEvent = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            boundary = buffer.indexOf('\n\n');

            const lines = rawEvent.split(/\r?\n/);
            let eventName = 'message';
            const dataLines: string[] = [];
            for (const line of lines) {
              if (line.startsWith(':')) continue;
              if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataLines.push(line.slice(5).trim());
              }
            }

            if (dataLines.length === 0) continue;
            try {
              const payload = JSON.parse(dataLines.join('\n'));
              if (eventName === 'notification' && payload.notification) {
                const incoming = payload.notification as AttendanceNotificationItem;
                setNotifications((prev) => {
                  const exists = prev.some((item) => item.id === incoming.id);
                  if (exists) return prev;
                  return [incoming, ...prev];
                });
                if (typeof payload.unreadCount === 'number') {
                  setUnreadCount(payload.unreadCount);
                } else {
                  setUnreadCount((c) => c + 1);
                }
                setTotalCount((t) => t + 1);
              } else if (eventName === 'ready' || eventName === 'sync') {
                if (typeof payload.unreadCount === 'number') {
                  setUnreadCount(payload.unreadCount);
                }
                if (eventName === 'sync') {
                  fetchNotifications();
                }
              }
            } catch {
              // Ignore malformed SSE payload
            }
          }
        }
      } catch {
        // Fallback reconnect below
      } finally {
        setLiveConnected(false);
        if (active) {
          retryTimer = window.setTimeout(connectStream, retryDelay);
          retryDelay = Math.min(retryDelay * 2, 15000);
        }
      }
    };

    connectStream();

    return () => {
      active = false;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      controller?.abort();
    };
  }, [fetchNotifications, user.id]);

  // Close dropdown on outside click
  useEffect(() => {
    if (!bellOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [bellOpen]);

  const handleMarkAsRead = async (notifId: string) => {
    setMarkingId(notifId);
    try {
      const res = await apiRequest<{ notification: AttendanceNotificationItem; unreadCount: number }>(
        `/notifications/${encodeURIComponent(notifId)}/read`,
        { method: 'PATCH' }
      );
      setNotifications((prev) =>
        prev.map((item) => (item.id === notifId ? res.notification : item))
      );
      setUnreadCount(res.unreadCount);
    } catch {
      // Ignore transient failures
    } finally {
      setMarkingId(null);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    try {
      await apiRequest<{ updatedCount: number; unreadCount: number }>('/notifications/read-all', {
        method: 'PATCH',
      });
      const nowIso = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((item) => (item.isRead ? item : { ...item, isRead: true, readAt: nowIso }))
      );
      setUnreadCount(0);
    } catch {
      // Ignore transient failures
    } finally {
      setMarkingAll(false);
    }
  };

  const latestNotifications = notifications.slice(0, 8);
  const modalFiltered = notifications.filter((item) => {
    if (modalFilter === 'unread') return !item.isRead;
    if (modalFilter === 'check-in') return item.eventType === 'check-in';
    if (modalFilter === 'check-out') return item.eventType === 'check-out';
    return true;
  });

  const renderNotificationCard = (item: AttendanceNotificationItem, compact = false) => {
    const isCheckIn = item.eventType === 'check-in';
    return (
      <div
        key={item.id}
        className={`rounded-xl border p-3 text-xs transition ${
          item.isRead
            ? 'border-slate-200 bg-white'
            : 'border-emerald-200 border-l-4 border-l-emerald-500 bg-emerald-50'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                isCheckIn
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                  : 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
              }`}
            >
              {isCheckIn ? <LogIn className="h-3.5 w-3.5" /> : <LogOut className="h-3.5 w-3.5" />}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="truncate font-bold text-slate-900">{item.employeeName}</span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                  {item.employeeCode}
                </span>
              </div>
              <p className="truncate text-[11px] text-slate-500">
                {item.department}
                {item.shopCode ? ` • ${item.shopCode}` : ''}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {!item.isRead ? (
              <span
                className="h-2 w-2 rounded-full bg-emerald-500"
                title={isTa ? 'படிக்காதது' : 'Unread'}
              />
            ) : (
              <span className="text-[10px] font-medium text-slate-400">
                {isTa ? 'படித்தது' : 'Read'}
              </span>
            )}
          </div>
        </div>

        <p className="mt-2 font-medium text-slate-800">{item.message}</p>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                isCheckIn
                  ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                  : 'bg-blue-50 text-blue-800 ring-1 ring-blue-200'
              }`}
            >
              {isCheckIn ? 'Check-in' : 'Check-out'} • {item.attendanceStatus}
            </span>
            {item.eventType === 'check-out' && item.hoursWorked !== null && item.hoursWorked > 0 && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                {item.hoursWorked} hrs
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-[10px] text-slate-500">
              <Clock className="h-3 w-3" />
              {item.date} • {item.time}
            </span>
          </div>

          {!item.isRead && (
            <button
              type="button"
              disabled={markingId === item.id}
              onClick={() => handleMarkAsRead(item.id)}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2 py-1 text-[10px] font-bold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
            >
              <Check className="h-3 w-3" />
              <span>{compact ? 'Mark read' : 'Mark as read'}</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !bellOpen;
          setBellOpen(next);
          if (next) fetchNotifications();
        }}
        className="relative flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100 sm:min-h-[38px] sm:min-w-[38px]"
        title={isTa ? 'வருகை அறிவிப்புகள்' : 'Attendance Notifications'}
        aria-label={`Notifications (${unreadCount} unread)`}
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span
            data-testid="unread-notification-count"
            className="absolute -top-1 -right-1 flex min-w-[16px] items-center justify-center rounded-full bg-emerald-400 px-1 text-[10px] font-extrabold text-emerald-950 shadow-xs"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {bellOpen && (
        <div
          data-testid="notification-dropdown"
          className="absolute right-0 top-full z-40 mt-2 w-[min(24rem,calc(100vw-24px))] rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-extrabold tracking-wide text-slate-900 uppercase">
                {isTa ? 'அறிவிப்புகள்' : 'Notifications'}
              </h4>
              {unreadCount > 0 && (
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 ring-1 ring-emerald-200">
                  {unreadCount} unread
                </span>
              )}
              {liveConnected && (
                <span
                  className="inline-flex h-2 w-2 rounded-full bg-emerald-400"
                  title="Real-time updates connected"
                />
              )}
            </div>
            <div className="flex items-center gap-2">
              {dropdownTab === 'attendance' && unreadCount > 0 && (
                <button
                  type="button"
                  disabled={markingAll}
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 hover:underline disabled:opacity-50"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span>Mark all read</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setBellOpen(false)}
                className="text-xs font-medium text-slate-500 hover:text-slate-900"
              >
                {isTa ? 'மூடு' : 'Close'}
              </button>
            </div>
          </div>

          <div className="mt-2.5 flex gap-1.5">
            <button
              type="button"
              onClick={() => setDropdownTab('attendance')}
              className={`flex-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                dropdownTab === 'attendance'
                  ? 'bg-emerald-300 text-emerald-950'
                  : 'bg-slate-100 text-slate-600 hover:text-slate-900'
              }`}
            >
              Attendance ({totalCount})
            </button>
            <button
              type="button"
              onClick={() => setDropdownTab('notices')}
              className={`flex-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                dropdownTab === 'notices'
                  ? 'bg-emerald-300 text-emerald-950'
                  : 'bg-slate-100 text-slate-600 hover:text-slate-900'
              }`}
            >
              {isTa ? 'அறிவிப்பு' : 'Notices'} ({announcements.length})
            </button>
          </div>

          <div className="mt-3 max-h-80 space-y-2 overflow-y-auto pr-0.5">
            {dropdownTab === 'attendance' ? (
              latestNotifications.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  No check-in or check-out notifications yet.
                </p>
              ) : (
                latestNotifications.map((item) => renderNotificationCard(item, true))
              )
            ) : announcements.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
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

          {dropdownTab === 'attendance' && (
            <div className="mt-3 border-t border-slate-200 pt-2.5">
              <button
                type="button"
                onClick={() => {
                  setBellOpen(false);
                  setViewAllOpen(true);
                  fetchNotifications();
                }}
                className="flex min-h-[38px] w-full items-center justify-center rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-200"
              >
                View all notifications
              </button>
            </div>
          )}
        </div>
      )}

      {viewAllOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
            <div
              data-testid="all-notifications-modal"
              className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">
                      Employee Attendance Notifications
                    </h3>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800 ring-1 ring-emerald-200">
                      {unreadCount} unread
                    </span>
                  </div>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                    <Building2 className="h-3.5 w-3.5" />
                    <span>
                      {user.role === 'md'
                        ? 'Real-time employee check-in & check-out alerts across all 10 shops'
                        : `Real-time employee check-in & check-out alerts for ${user.assignedShop}`}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      disabled={markingAll}
                      onClick={handleMarkAllRead}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      <span>Mark all read</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setViewAllOpen(false)}
                    className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                    aria-label="Close notifications modal"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 border-b border-slate-200 px-5 py-3">
                {(
                  [
                    { id: 'all', label: `All (${notifications.length})` },
                    { id: 'unread', label: `Unread (${unreadCount})` },
                    {
                      id: 'check-in',
                      label: `Check-in (${notifications.filter((n) => n.eventType === 'check-in').length})`,
                    },
                    {
                      id: 'check-out',
                      label: `Check-out (${notifications.filter((n) => n.eventType === 'check-out').length})`,
                    },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setModalFilter(f.id)}
                    className={`min-h-[34px] rounded-xl px-3 py-1 text-xs font-bold transition ${
                      modalFilter === f.id
                        ? 'bg-emerald-300 text-emerald-950'
                        : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="flex-1 space-y-2.5 overflow-y-auto p-5">
                {modalFiltered.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-500">
                    No attendance notifications match this filter.
                  </p>
                ) : (
                  modalFiltered.map((item) => renderNotificationCard(item, false))
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
