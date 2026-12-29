import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, ShieldCheck, Store, UserCog } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { OrgHierarchyTreeResponse } from '../types';

interface OrgHierarchyTreeProps {
  selectedDate: string;
}

export const OrgHierarchyTree: React.FC<OrgHierarchyTreeProps> = ({ selectedDate }) => {
  const [tree, setTree] = useState<OrgHierarchyTreeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    'SHOP-01': true,
    'SHOP-05': true,
  });
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Present' | 'Late' | 'Absent'>('ALL');

  useEffect(() => {
    setLoading(true);
    apiRequest<OrgHierarchyTreeResponse>(
      `/org/hierarchy?date=${encodeURIComponent(selectedDate)}`
    )
      .then(setTree)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [selectedDate]);

  if (loading || !tree) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
        Loading 3-tier Organization Hierarchy Tree...
      </div>
    );
  }

  const toggleAll = (open: boolean) => {
    const next: Record<string, boolean> = {};
    tree.shops.forEach((s) => {
      next[s.shopCode] = open;
    });
    setExpanded(next);
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-5">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-900 sm:text-base">
            Interactive 3-Tier Organization Hierarchy Tree ({tree.date})
          </h3>
          <p className="text-xs text-slate-500">
            Owner (MD) → 10 Shop Admins → 64 Employees with live attendance status
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="grid grid-cols-4 rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs sm:inline-flex">
            {(['ALL', 'Present', 'Late', 'Absent'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setStatusFilter(f)}
                className={`min-h-[32px] rounded-md px-2.5 py-1 font-semibold ${
                  statusFilter === f
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <button
              type="button"
              onClick={() => toggleAll(true)}
              className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Expand All 10
            </button>
            <button
              type="button"
              onClick={() => toggleAll(false)}
              className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Collapse All
            </button>
          </div>
        </div>
      </div>

      {/* Level 1: Owner (MD) */}
      <div className="mt-5 flex flex-col items-center">
        <div className="w-full max-w-md rounded-xl border border-emerald-400/50 bg-gradient-to-br from-[#0d0d11] via-[#11181c] to-[#0c231c] p-4 text-white shadow-md">
          <div className="flex items-center justify-between text-[11px] font-bold text-emerald-300">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5" /> LEVEL 1 • OWNER / MD
            </span>
            <span>{tree.md?.employeeId}</span>
          </div>
          <p className="mt-1 text-base font-bold">{tree.md?.fullName}</p>
          <p className="text-xs text-zinc-400">{tree.md?.email}</p>
        </div>
        <div className="h-5 w-0.5 bg-emerald-400/40" />
      </div>

      {/* Level 2: Shop Admins & Level 3: Employees */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {tree.shops.map((shop) => {
          const isOpen = Boolean(expanded[shop.shopCode]);
          const filteredWorkers = shop.workers.filter((w) =>
            statusFilter === 'ALL' ? true : w.todayStatus === statusFilter
          );
          return (
            <div
              key={shop.shopCode}
              className="rounded-xl border border-slate-200 bg-slate-50/70 transition hover:border-blue-400"
            >
              <button
                type="button"
                onClick={() =>
                  setExpanded((p) => ({ ...p, [shop.shopCode]: !p[shop.shopCode] }))
                }
                className="flex w-full items-start justify-between gap-2 p-3 text-left sm:p-4"
              >
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <span className="mt-0.5 shrink-0 rounded-md bg-white p-1 text-slate-600 ring-1 ring-slate-200">
                    {isOpen ? (
                      <ChevronDown className="h-4 w-4" />
                    ) : (
                      <ChevronRight className="h-4 w-4" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <span className="inline-flex shrink-0 items-center gap-1 rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        <Store className="h-2.5 w-2.5" /> {shop.shopCode}
                      </span>
                      <span className="truncate text-sm font-bold text-slate-900">{shop.shopName}</span>
                    </div>
                    <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-slate-700">
                      <UserCog className="h-3.5 w-3.5 shrink-0 text-teal-600" />
                      <strong className="truncate">{shop.admin?.fullName || 'Unassigned'}</strong>
                      <span className="shrink-0 text-slate-500">
                        ({shop.admin?.employeeId || '-'})
                      </span>
                    </p>
                  </div>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-800">
                  {shop.workers.length} Staff
                </span>
              </button>

              {isOpen && (
                <div className="border-t border-slate-200 bg-white p-3">
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {filteredWorkers.map((w) => (
                      <div
                        key={w.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">{w.fullName}</p>
                          <p className="truncate text-[10px] text-slate-500">
                            {w.employeeId}
                            {w.checkIn ? ` • In ${w.checkIn}` : ''}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            w.todayStatus === 'Present'
                              ? 'bg-emerald-100 text-emerald-800'
                              : w.todayStatus === 'Late'
                              ? 'bg-amber-100 text-amber-800'
                              : w.todayStatus === 'Absent'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {w.todayStatus}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
