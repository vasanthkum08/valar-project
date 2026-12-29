import React, { useEffect, useState } from 'react';
import { Play, ShieldCheck, X } from 'lucide-react';
import { getStoredToken } from '../lib/api';
import type { User } from '../types';

interface PermissionMatrixModalProps {
  open: boolean;
  onClose: () => void;
  user: User;
}

interface ProbeResult {
  label: string;
  endpoint: string;
  status: number;
  message: string;
}

const MATRIX_ROWS = [
  ['Edit Admin Accounts & Passwords', 'Full Access', 'Denied (403)', 'Denied (403)'],
  ['Edit ALL Employee Details (Salary/DOB)', 'All 10 Shops', 'Own Shop Only', 'Denied (403)'],
  ['Transfer Employees Between Shops', 'Full Access', 'Denied (403)', 'Denied (403)'],
  ['Alter / Fix Mispunch & Attendance', 'All 10 Shops', 'Own Shop Only', 'Denied (403)'],
  ['Edit / Approve EmployeeRequests*', 'All 10 Shops', 'Own Shop Only*', 'View Own Only*'],
  ['Submit Leave / Mispunch / Detail Req*', 'Full Access', 'Own / Behalf', 'Submit Own*'],
  ['Assign / Delete Tasks (TSK-XXXX)', 'All 10 Shops', 'Own Shop Only', 'Update Status Only'],
  ['Complete Org PDF & 4-Sheet Excel', 'Full Access', 'Denied (403)', 'Denied (403)'],
  ['Individual Shop PDF & 3-Sheet Excel', 'All 10 Shops', 'Own Shop Only', 'Denied (403)'],
  ['Audit Trail (ActivityLog)', 'All 10 Shops', 'Own Shop Only', 'Denied (403)'],
];

export const PermissionMatrixModal: React.FC<PermissionMatrixModalProps> = ({
  open,
  onClose,
  user,
}) => {
  const [probing, setProbing] = useState(false);
  const [probes, setProbes] = useState<ProbeResult[]>([]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const runLiveProbe = async () => {
    setProbing(true);
    const token = getStoredToken();
    const otherShop = user.assignedShop === 'SHOP-02' ? 'SHOP-05' : 'SHOP-02';
    const targets = [
      { label: 'Own Dashboard Snapshot', endpoint: '/api/dashboard/snapshot' },
      { label: 'Manage Shop Admins (MD Only)', endpoint: '/api/admins' },
      { label: `Cross-Shop Staff (${otherShop})`, endpoint: `/api/employees?shop=${otherShop}` },
      { label: 'Organization Report (MD Only)', endpoint: '/api/reports/org' },
      { label: 'Audit ActivityLog', endpoint: '/api/activity-logs' },
      { label: 'EmployeeRequests* Queue', endpoint: '/api/requests' },
    ];

    const results: ProbeResult[] = [];
    for (const t of targets) {
      try {
        const res = await fetch(t.endpoint, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const body = await res.json().catch(() => ({}));
        results.push({
          label: t.label,
          endpoint: t.endpoint,
          status: res.status,
          message: res.ok ? 'Authorized' : body.error || `HTTP ${res.status}`,
        });
      } catch {
        results.push({
          label: t.label,
          endpoint: t.endpoint,
          status: 500,
          message: 'Network error',
        });
      }
    }
    setProbes(results);
    setProbing(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-blue-400" />
            <div>
              <h3 className="text-base font-bold">
                Unique HRMS Role Permission Matrix &amp; Live RBAC Verifier
              </h3>
              <p className="text-xs text-slate-300">
                Active Session: <strong>{user.fullName}</strong> ({user.role.toUpperCase()}
                {user.assignedShop ? ` • ${user.assignedShop}` : ' • All 10 Shops'})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close permission matrix"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Live RBAC Probe */}
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Live Backend Security Probe (Real HTTP 200 vs 403)
                </h4>
                <p className="text-xs text-slate-600">
                  Tests real Express JWT + <code>authorize()</code> + <code>ensureShopScope()</code>{' '}
                  routes using your current login token.
                </p>
              </div>
              <button
                type="button"
                disabled={probing}
                onClick={runLiveProbe}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                <Play className="h-3.5 w-3.5" />
                <span>{probing ? 'Running Probe...' : 'Run Live Security Probe'}</span>
              </button>
            </div>

            {probes.length > 0 && (
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {probes.map((p) => (
                  <div
                    key={p.endpoint}
                    className="flex items-start justify-between gap-2 rounded-lg bg-white p-2.5 text-xs ring-1 ring-slate-200"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900">{p.label}</p>
                      <p className="truncate font-mono text-[10px] text-slate-500">{p.endpoint}</p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        p.status === 200
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {p.status === 200 ? 'ALLOWED (200)' : `DENIED (${p.status})`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Static Reference Matrix */}
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 text-white uppercase">
                <tr>
                  <th className="px-4 py-2.5">Module / Action</th>
                  <th className="px-4 py-2.5">Owner (MD)</th>
                  <th className="px-4 py-2.5">Shop Admin</th>
                  <th className="px-4 py-2.5">Employee</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {MATRIX_ROWS.map(([mod, md, adm, emp]) => (
                  <tr key={mod} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{mod}</td>
                    <td className="px-4 py-2.5 font-medium text-emerald-700">{md}</td>
                    <td
                      className={`px-4 py-2.5 font-medium ${
                        adm.includes('403') ? 'text-rose-700' : 'text-blue-700'
                      }`}
                    >
                      {adm}
                    </td>
                    <td
                      className={`px-4 py-2.5 font-medium ${
                        emp.includes('403') ? 'text-rose-700' : 'text-slate-700'
                      }`}
                    >
                      {emp}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
