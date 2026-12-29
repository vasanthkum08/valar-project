import React, { useEffect, useState } from 'react';
import { ClipboardCheck, Inbox, Search, Store, Users, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { EmployeeRequest, Shop, TaskItem, User } from '../types';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  user: User;
  onNavigateTab: (tabId: string) => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  onClose,
  user,
  onNavigateTab,
}) => {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [shops, setShops] = useState<Shop[]>([]);
  const [employees, setEmployees] = useState<User[]>([]);
  const [requests, setRequests] = useState<EmployeeRequest[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    const load = async () => {
      try {
        const promises: Promise<void>[] = [
          apiRequest<{ requests: EmployeeRequest[] }>('/requests').then((r) =>
            setRequests(r.requests)
          ),
        ];
        if (user.role !== 'md') {
          promises.push(apiRequest<{ tasks: TaskItem[] }>('/tasks').then((r) => setTasks(r.tasks)));
        }
        if (user.role === 'md') {
          promises.push(apiRequest<{ shops: Shop[] }>('/shops').then((r) => setShops(r.shops)));
        } else if (user.role === 'admin') {
          promises.push(
            apiRequest<{ shops: Shop[] }>('/shops').then((r) => setShops(r.shops)),
            apiRequest<{ employees: User[] }>('/employees').then((r) => setEmployees(r.employees))
          );
        }
        await Promise.all(promises);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [open, user.role]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const matchedShops = shops
    .filter(
      (s) =>
        !q ||
        s.shopCode.toLowerCase().includes(q) ||
        s.shopName.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q)
    )
    .slice(0, 4);

  const matchedEmps = employees
    .filter(
      (e) =>
        !q ||
        e.fullName.toLowerCase().includes(q) ||
        e.employeeId.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        (e.assignedShop || '').toLowerCase().includes(q)
    )
    .slice(0, 5);

  const matchedReqs = requests
    .filter(
      (r) =>
        !q ||
        r.requestCode.toLowerCase().includes(q) ||
        (r.employeeName || '').toLowerCase().includes(q) ||
        r.requestType.toLowerCase().includes(q) ||
        r.reason.toLowerCase().includes(q)
    )
    .slice(0, 4);

  const matchedTasks = tasks
    .filter(
      (t) =>
        !q ||
        t.taskCode.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        (t.assigneeName || '').toLowerCase().includes(q)
    )
    .slice(0, 4);

  const go = (tab: string) => {
    onNavigateTab(tab);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 p-4 pt-16 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200">
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${
              user.role === 'md'
                ? 'branches, cities, leave & approval REQ-XXXX...'
                : user.role === 'admin'
                ? `${user.assignedShop} employees, requests, tasks...`
                : 'my requests, assigned tasks...'
            }`}
            className="flex-1 text-sm text-slate-900 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close global search"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[65vh] space-y-4 overflow-y-auto p-4 text-xs">
          {loading ? (
            <p className="py-6 text-center text-slate-500">Searching authorized scope...</p>
          ) : (
            <>
              {matchedShops.length > 0 && (
                <div>
                  <p className="mb-1.5 flex items-center gap-1.5 font-bold text-slate-500 uppercase">
                    <Store className="h-3.5 w-3.5" /> Shops
                  </p>
                  <div className="space-y-1">
                    {matchedShops.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => go(user.role === 'md' ? 'md-shops' : 'adm-overview')}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left hover:bg-blue-50"
                      >
                        <span className="font-semibold text-slate-900">
                          {s.shopCode} — {s.shopName}
                        </span>
                        <span className="text-slate-500">{s.city}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchedEmps.length > 0 && (
                <div>
                  <p className="mb-1.5 flex items-center gap-1.5 font-bold text-slate-500 uppercase">
                    <Users className="h-3.5 w-3.5" /> Employees
                  </p>
                  <div className="space-y-1">
                    {matchedEmps.map((e) => (
                      <button
                        key={e.id}
                        type="button"
                        onClick={() => go(user.role === 'md' ? 'md-employees' : 'adm-employees')}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left hover:bg-blue-50"
                      >
                        <span className="font-semibold text-slate-900">
                          {e.employeeId} • {e.fullName}
                        </span>
                        <span className="text-slate-500">
                          {e.assignedShop} • {e.jobTitle}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchedReqs.length > 0 && (
                <div>
                  <p className="mb-1.5 flex items-center gap-1.5 font-bold text-slate-500 uppercase">
                    <Inbox className="h-3.5 w-3.5" /> EmployeeRequests*
                  </p>
                  <div className="space-y-1">
                    {matchedReqs.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() =>
                          go(
                            user.role === 'md'
                              ? 'md-requests'
                              : user.role === 'admin'
                              ? 'adm-requests'
                              : 'wrk-requests'
                          )
                        }
                        className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left hover:bg-blue-50"
                      >
                        <span className="font-semibold text-slate-900">
                          {r.requestCode} • {r.requestType} ({r.employeeName})
                        </span>
                        <span className="text-slate-500">{r.status}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchedTasks.length > 0 && (
                <div>
                  <p className="mb-1.5 flex items-center gap-1.5 font-bold text-slate-500 uppercase">
                    <ClipboardCheck className="h-3.5 w-3.5" /> Tasks
                  </p>
                  <div className="space-y-1">
                    {matchedTasks.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() =>
                          go(
                            user.role === 'md'
                              ? 'md-tasks'
                              : user.role === 'admin'
                              ? 'adm-tasks'
                              : 'wrk-tasks'
                          )
                        }
                        className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left hover:bg-blue-50"
                      >
                        <span className="font-semibold text-slate-900">
                          {t.taskCode} • {t.title}
                        </span>
                        <span className="text-slate-500">{t.status}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
