import React, { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Clock, Plus, UserCheck, X } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { Lang, Role, ShiftAssignment, ShiftTemplate, User } from '../../types';

interface ShiftsPanelProps {
  role: Role;
  shopFilter?: string;
  staffList?: User[];
  lang?: Lang;
  onNotify?: (msg: string) => void;
}

export const ShiftsPanel: React.FC<ShiftsPanelProps> = ({
  role,
  shopFilter,
  staffList = [],
  lang = 'en',
  onNotify,
}) => {
  const isTa = lang === 'ta';
  const [shifts, setShifts] = useState<ShiftTemplate[]>([]);
  const [assignments, setAssignments] = useState<ShiftAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  // New shift modal
  const [shiftModal, setShiftModal] = useState(false);
  const [shiftForm, setShiftForm] = useState({
    name: '',
    startTime: '09:00',
    endTime: '18:00',
    graceMinutes: 15,
    breakMinutes: 45,
    color: '#10b981',
  });

  // Assign modal
  const [assignModal, setAssignModal] = useState(false);
  const [assignForm, setAssignForm] = useState({
    employeeId: '',
    shiftId: '',
    days: 'Mon–Sat',
  });

  const loadShifts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs =
        role === 'md' && shopFilter && shopFilter !== 'ALL'
          ? `?shop=${encodeURIComponent(shopFilter)}`
          : '';
      const res = await apiRequest<{ shifts: ShiftTemplate[]; assignments: ShiftAssignment[] }>(
        `/shifts${qs}`
      );
      setShifts(res.shifts);
      setAssignments(res.assignments);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load shifts');
    } finally {
      setLoading(false);
    }
  }, [role, shopFilter]);

  useEffect(() => {
    loadShifts();
  }, [loadShifts]);

  const handleCreateShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/shifts', {
        method: 'POST',
        body: JSON.stringify(shiftForm),
      });
      setShiftModal(false);
      setShiftForm({
        name: '',
        startTime: '09:00',
        endTime: '18:00',
        graceMinutes: 15,
        breakMinutes: 45,
        color: '#10b981',
      });
      onNotify?.('Shift template created.');
      await loadShifts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create shift');
    }
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignForm.employeeId || !assignForm.shiftId) return;
    setError('');
    try {
      await apiRequest('/shifts/assign', {
        method: 'POST',
        body: JSON.stringify(assignForm),
      });
      setAssignModal(false);
      onNotify?.('Employee shift updated.');
      await loadShifts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign shift');
    }
  };

  const filteredAssignments = assignments.filter((a) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      a.employeeName.toLowerCase().includes(q) ||
      a.employeeCode.toLowerCase().includes(q) ||
      a.shopCode.toLowerCase().includes(q) ||
      String(a.shiftName || '').toLowerCase().includes(q)
    );
  });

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
            <CalendarClock className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {isTa ? 'ஷிப்ட் & பணி நேரம்' : 'Shift Management & Roster'}
            </h3>
            <p className="text-xs text-slate-500">
              {shifts.length} active templates • {assignments.length} scheduled assignments
            </p>
          </div>
        </div>

        {role !== 'worker' && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setAssignForm({
                  employeeId: staffList[0]?.id || '',
                  shiftId: shifts[0]?.id || '',
                  days: 'Mon–Sat',
                });
                setAssignModal(true);
              }}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
            >
              <UserCheck className="h-4 w-4 text-emerald-500" />
              <span>Assign Shift</span>
            </button>
            <button
              type="button"
              onClick={() => setShiftModal(true)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-300 px-4 py-2 text-xs font-bold text-emerald-950 hover:bg-emerald-200"
            >
              <Plus className="h-4 w-4" />
              <span>New Shift</span>
            </button>
          </div>
        )}
      </div>

      {/* Shift Templates */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {shifts.map((s) => {
          const assignedCount = assignments.filter((a) => a.shiftId === s.id).length;
          return (
            <div
              key={s.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-bold text-emerald-600">{s.code}</span>
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: s.color || '#10b981' }}
                />
              </div>
              <h4 className="mt-1 text-sm font-bold text-slate-900">{s.name}</h4>
              <div className="mt-2 flex items-center gap-1.5 font-mono text-sm font-extrabold text-slate-900">
                <Clock className="h-4 w-4 text-slate-400" />
                <span>
                  {s.startTime} – {s.endTime}
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-2.5 text-[11px] text-slate-500">
                <span>Grace: {s.graceMinutes}m • Break: {s.breakMinutes}m</span>
                <strong className="text-slate-900">{assignedCount} staff</strong>
              </div>
            </div>
          );
        })}
      </div>

      {/* Roster Table / Mobile Cards */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <h4 className="text-sm font-bold text-slate-900">
            {role === 'worker' ? 'My Assigned Shift Schedule' : `Staff Shift Roster (${filteredAssignments.length})`}
          </h4>
          {role !== 'worker' && (
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter employee, shop, shift..."
              className="min-h-[38px] w-full rounded-xl border border-slate-300 px-3 text-xs sm:w-64"
            />
          )}
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading shift schedule...</div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="divide-y divide-slate-200 md:hidden">
              {filteredAssignments.map((a) => (
                <div key={a.id} className="space-y-1.5 p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{a.employeeName}</span>
                    <span className="font-mono text-[11px] text-slate-500">{a.shopCode}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>
                      {a.shiftName} ({a.startTime}–{a.endTime})
                    </span>
                    <span className="font-semibold text-emerald-600">{a.days}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900 text-white uppercase">
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Shop</th>
                    <th className="px-4 py-3">Shift</th>
                    <th className="px-4 py-3">Timing</th>
                    <th className="px-4 py-3">Working Days</th>
                    <th className="px-4 py-3">Effective From</th>
                    {role !== 'worker' && <th className="px-4 py-3">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredAssignments.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{a.employeeName}</p>
                        <p className="font-mono text-[10px] text-slate-500">{a.employeeCode}</p>
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-slate-700">{a.shopCode}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{a.shiftName}</td>
                      <td className="px-4 py-3 font-mono font-bold text-emerald-600">
                        {a.startTime} – {a.endTime}
                      </td>
                      <td className="px-4 py-3">{a.days}</td>
                      <td className="px-4 py-3 font-mono text-slate-500">{a.effectiveFrom}</td>
                      {role !== 'worker' && (
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => {
                              setAssignForm({
                                employeeId: a.employeeId,
                                shiftId: a.shiftId,
                                days: a.days,
                              });
                              setAssignModal(true);
                            }}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            Change
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {shiftModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h4 className="text-base font-bold text-slate-900">Create Shift Template</h4>
              <button type="button" onClick={() => setShiftModal(false)} className="text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateShift} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-600">Shift Name</label>
                <input
                  type="text"
                  required
                  value={shiftForm.name}
                  onChange={(e) => setShiftForm({ ...shiftForm, name: e.target.value })}
                  placeholder="e.g. Festival Late Shift"
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-600">Start Time</label>
                  <input
                    type="time"
                    value={shiftForm.startTime}
                    onChange={(e) => setShiftForm({ ...shiftForm, startTime: e.target.value })}
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-600">End Time</label>
                  <input
                    type="time"
                    value={shiftForm.endTime}
                    onChange={(e) => setShiftForm({ ...shiftForm, endTime: e.target.value })}
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-600">Grace (mins)</label>
                  <input
                    type="number"
                    value={shiftForm.graceMinutes}
                    onChange={(e) => setShiftForm({ ...shiftForm, graceMinutes: Number(e.target.value) })}
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-600">Break (mins)</label>
                  <input
                    type="number"
                    value={shiftForm.breakMinutes}
                    onChange={(e) => setShiftForm({ ...shiftForm, breakMinutes: Number(e.target.value) })}
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShiftModal(false)}
                  className="min-h-[42px] rounded-xl border border-slate-200 px-4 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-xl bg-emerald-300 px-5 font-bold text-emerald-950"
                >
                  Create Shift
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {assignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h4 className="text-base font-bold text-slate-900">Assign Employee Shift</h4>
              <button type="button" onClick={() => setAssignModal(false)} className="text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAssign} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-600">Employee</label>
                <select
                  value={assignForm.employeeId}
                  onChange={(e) => setAssignForm({ ...assignForm, employeeId: e.target.value })}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                >
                  {staffList
                    .filter((u) => u.role === 'worker')
                    .map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.fullName} ({w.employeeId} • {w.assignedShop})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-600">Shift Template</label>
                <select
                  value={assignForm.shiftId}
                  onChange={(e) => setAssignForm({ ...assignForm, shiftId: e.target.value })}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                >
                  {shifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.startTime}–{s.endTime})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-600">Working Days</label>
                <select
                  value={assignForm.days}
                  onChange={(e) => setAssignForm({ ...assignForm, days: e.target.value })}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                >
                  <option value="Mon–Sat">Mon–Sat</option>
                  <option value="Tue–Sun">Tue–Sun</option>
                  <option value="Mon–Fri">Mon–Fri</option>
                  <option value="Fri–Sun (Peak)">Fri–Sun (Peak)</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAssignModal(false)}
                  className="min-h-[42px] rounded-xl border border-slate-200 px-4 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-xl bg-emerald-300 px-5 font-bold text-emerald-950"
                >
                  Save Assignment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
