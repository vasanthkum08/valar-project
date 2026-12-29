import React, { useCallback, useEffect, useState } from 'react';
import { Lock, Save, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { Role, RolePermissionMatrix } from '../../types';

interface PermissionsPanelProps {
  role: Role;
  onNotify?: (msg: string) => void;
}

const MODULE_LABELS: Array<{ key: string; label: string; actions: string[] }> = [
  { key: 'employees', label: 'Employee Management', actions: ['view', 'create', 'edit'] },
  { key: 'departments', label: 'Department Management', actions: ['view', 'create', 'edit'] },
  { key: 'attendance', label: 'Attendance & Geofence', actions: ['view', 'mark', 'fix'] },
  { key: 'leaveRequests', label: 'Leave & Punch Requests', actions: ['view', 'submit', 'approve'] },
  { key: 'payroll', label: 'Payroll & Payslips', actions: ['view', 'manage', 'export'] },
  { key: 'recruitment', label: 'Recruitment ATS', actions: ['view', 'create', 'hire'] },
  { key: 'onboarding', label: 'Employee Onboarding', actions: ['view', 'create', 'update'] },
  { key: 'shifts', label: 'Shift Management', actions: ['view', 'create', 'assign'] },
  { key: 'performance', label: 'Performance Reviews', actions: ['view', 'create', 'review'] },
  { key: 'announcements', label: 'Announcements', actions: ['view', 'create', 'deactivate'] },
  { key: 'reports', label: 'Reports & Analytics', actions: ['view', 'exportShop', 'exportOrg'] },
  { key: 'documents', label: 'Document Vault', actions: ['view', 'upload', 'verify'] },
];

export const PermissionsPanel: React.FC<PermissionsPanelProps> = ({ role, onNotify }) => {
  const [matrix, setMatrix] = useState<RolePermissionMatrix | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadPermissions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ permissions: RolePermissionMatrix }>('/permissions');
      setMatrix(res.permissions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load permissions');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPermissions();
  }, [loadPermissions]);

  const toggleFlag = (targetRole: 'admin' | 'worker', modKey: string, actionKey: string) => {
    if (role !== 'md' || !matrix) return;
    setMatrix((prev) => {
      if (!prev) return prev;
      const currentVal = Boolean(prev[targetRole]?.[modKey]?.[actionKey]);
      return {
        ...prev,
        [targetRole]: {
          ...prev[targetRole],
          [modKey]: {
            ...prev[targetRole]?.[modKey],
            [actionKey]: !currentVal,
          },
        },
      };
    });
  };

  const handleSave = async () => {
    if (!matrix || role !== 'md') return;
    setSaving(true);
    setError('');
    try {
      const res = await apiRequest<{ permissions: RolePermissionMatrix }>('/permissions', {
        method: 'PATCH',
        body: JSON.stringify({ permissions: matrix }),
      });
      setMatrix(res.permissions);
      onNotify?.('Enterprise RBAC permission matrix saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update permissions');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !matrix) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading Role &amp; Permission Matrix...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-300/20 text-emerald-500">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Role &amp; Permission Governance
            </h3>
            <p className="text-xs text-slate-500">
              Live database-backed RBAC across MD / Super Admin, HR Manager (Shop Admin), and Employee.
            </p>
          </div>
        </div>
        {role === 'md' ? (
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-300 px-4 text-xs font-bold text-emerald-950 hover:bg-emerald-200 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving...' : 'Save Permissions'}</span>
          </button>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
            <Lock className="h-3.5 w-3.5" /> Read-only (MD manages RBAC)
          </span>
        )}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-900 text-white uppercase">
            <tr>
              <th className="px-4 py-3">HR Module</th>
              <th className="px-4 py-3">MD / Super Admin</th>
              <th className="px-4 py-3">HR Manager (Own Shop)</th>
              <th className="px-4 py-3">Employee (Self)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {MODULE_LABELS.map((mod) => (
              <tr key={mod.key} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-bold text-slate-900">{mod.label}</td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                    Full Access (All 10 Shops)
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1.5">
                    {mod.actions.map((act) => {
                      const on = Boolean(matrix.admin?.[mod.key]?.[act]);
                      const locked =
                        (mod.key === 'reports' && act === 'exportOrg') ||
                        (mod.key === 'employees' && act === 'transfer');
                      return (
                        <button
                          key={act}
                          type="button"
                          disabled={role !== 'md' || locked}
                          onClick={() => toggleFlag('admin', mod.key, act)}
                          className={`rounded-lg px-2 py-1 text-[10px] font-bold uppercase transition ${
                            on
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-500'
                          } disabled:opacity-60`}
                        >
                          {act}: {on ? 'ON' : 'OFF'}
                        </button>
                      );
                    })}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1.5">
                    {mod.actions.map((act) => {
                      const on = Boolean(matrix.worker?.[mod.key]?.[act]);
                      const locked =
                        mod.key === 'employees' ||
                        (mod.key === 'attendance' && act === 'fix') ||
                        (mod.key === 'leaveRequests' && act === 'approve') ||
                        (mod.key === 'payroll' && act === 'manage');
                      return (
                        <button
                          key={act}
                          type="button"
                          disabled={role !== 'md' || locked}
                          onClick={() => toggleFlag('worker', mod.key, act)}
                          className={`rounded-lg px-2 py-1 text-[10px] font-bold uppercase transition ${
                            on
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-slate-100 text-slate-500'
                          } disabled:opacity-60`}
                        >
                          {act}: {on ? 'ON' : 'OFF'}
                        </button>
                      );
                    })}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
