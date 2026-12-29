import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Edit3, Layers, Plus, Trash2, Users, Wallet, X } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { DepartmentItem, Lang, Role, Shop, User } from '../../types';

interface DepartmentsPanelProps {
  role: Role;
  shopFilter?: string;
  shops?: Shop[];
  staffList?: User[];
  lang?: Lang;
  onNotify?: (msg: string) => void;
}

export const DepartmentsPanel: React.FC<DepartmentsPanelProps> = ({
  role,
  shopFilter,
  shops = [],
  staffList = [],
  lang = 'en',
  onNotify,
}) => {
  const isTa = lang === 'ta';
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<DepartmentItem> | null>(null);
  const [saving, setSaving] = useState(false);

  const loadDepartments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs =
        role === 'md' && shopFilter && shopFilter !== 'ALL'
          ? `?shop=${encodeURIComponent(shopFilter)}`
          : '';
      const res = await apiRequest<{ departments: DepartmentItem[] }>(`/departments${qs}`);
      setDepartments(res.departments);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load departments');
    } finally {
      setLoading(false);
    }
  }, [role, shopFilter]);

  useEffect(() => {
    loadDepartments();
  }, [loadDepartments]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name) return;
    setSaving(true);
    setError('');
    try {
      if (editing.id) {
        await apiRequest(`/departments/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(editing),
        });
        onNotify?.('Department updated.');
      } else {
        await apiRequest('/departments', {
          method: 'POST',
          body: JSON.stringify(editing),
        });
        onNotify?.('Department created.');
      }
      setModalOpen(false);
      setEditing(null);
      await loadDepartments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save department');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (dept: DepartmentItem) => {
    try {
      await apiRequest(`/departments/${dept.id}`, { method: 'DELETE' });
      onNotify?.(`Department ${dept.name} deleted.`);
      await loadDepartments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const totalHeadcount = departments.reduce((a, d) => a + Number(d.employeeCount || 0), 0);
  const totalBudget = departments.reduce((a, d) => a + Number(d.budget || 0), 0);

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
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {isTa ? 'துறை மேலாண்மை' : 'Department Management'}
            </h3>
            <p className="text-xs text-slate-500">
              {departments.length} departments • {totalHeadcount} assigned staff • ₹
              {totalBudget.toLocaleString('en-IN')} monthly budget
            </p>
          </div>
        </div>

        {role !== 'worker' && (
          <button
            type="button"
            onClick={() => {
              setEditing({
                name: '',
                shopCode: role === 'md' && shopFilter && shopFilter !== 'ALL' ? shopFilter : null,
                budget: 300000,
                description: '',
              });
              setModalOpen(true);
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-300 px-4 py-2 text-xs font-bold text-emerald-950 hover:bg-emerald-200"
          >
            <Plus className="h-4 w-4" />
            <span>New Department</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading departments...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {departments.map((d) => {
            const canEdit = role === 'md' || (role === 'admin' && d.shopCode !== null);
            return (
              <div
                key={d.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-emerald-400/50"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[11px] font-bold text-emerald-600">
                        {d.code} • {d.shopCode || 'All Shops'}
                      </span>
                      <h4 className="mt-0.5 text-base font-bold text-slate-900">{d.name}</h4>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        d.status === 'Active'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {d.status}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">
                    {d.description || 'Core branch department operations.'}
                  </p>
                </div>

                <div className="mt-4 space-y-3 border-t border-slate-200 pt-3">
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-xl bg-slate-50 p-2.5">
                      <span className="flex items-center gap-1 text-[10px] text-slate-500">
                        <Users className="h-3 w-3" /> Staff
                      </span>
                      <p className="mt-0.5 font-extrabold text-slate-900">
                        {d.employeeCount ?? 0}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-2.5">
                      <span className="flex items-center gap-1 text-[10px] text-slate-500">
                        <Wallet className="h-3 w-3" /> Budget
                      </span>
                      <p className="mt-0.5 font-extrabold text-slate-900">
                        ₹{Math.round(Number(d.budget || 0) / 1000)}k
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-2.5">
                      <span className="flex items-center gap-1 text-[10px] text-slate-500">
                        <Building2 className="h-3 w-3" /> Head
                      </span>
                      <p className="mt-0.5 truncate font-bold text-slate-900">{d.headName}</p>
                    </div>
                  </div>

                  {canEdit && (
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(d);
                          setModalOpen(true);
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </button>
                      {role === 'md' && (
                        <button
                          type="button"
                          onClick={() => handleDelete(d)}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h4 className="text-base font-bold text-slate-900">
                {editing.id ? 'Edit Department' : 'Create Department'}
              </h4>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:text-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-600">Department Name</label>
                <input
                  type="text"
                  required
                  value={editing.name || ''}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              {role === 'md' && !editing.id && (
                <div>
                  <label className="mb-1 block font-semibold text-slate-600">Scope</label>
                  <select
                    value={editing.shopCode || ''}
                    onChange={(e) =>
                      setEditing({ ...editing, shopCode: e.target.value || null })
                    }
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                  >
                    <option value="">Organization-Wide (All 10 Shops)</option>
                    {shops.map((s) => (
                      <option key={s.shopCode} value={s.shopCode}>
                        {s.shopCode} — {s.shopName}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {staffList.length > 0 && (
                <div>
                  <label className="mb-1 block font-semibold text-slate-600">Department Lead</label>
                  <select
                    value={editing.headId || ''}
                    onChange={(e) => setEditing({ ...editing, headId: e.target.value })}
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                  >
                    <option value="">Current Manager</option>
                    {staffList.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName} ({u.employeeId})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="mb-1 block font-semibold text-slate-600">Monthly Budget (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={editing.budget ?? 250000}
                  onChange={(e) => setEditing({ ...editing, budget: Number(e.target.value) })}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-600">Description</label>
                <textarea
                  rows={2}
                  value={editing.description || ''}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 p-3 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[42px] rounded-xl border border-slate-200 px-4 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[42px] rounded-xl bg-emerald-300 px-5 font-bold text-emerald-950"
                >
                  {saving ? 'Saving...' : 'Save Department'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
