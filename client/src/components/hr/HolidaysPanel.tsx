import React, { useCallback, useEffect, useState } from 'react';
import { CalendarHeart, Plus, Trash2, X } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { HolidayItem, Lang, Role } from '../../types';

interface HolidaysPanelProps {
  role: Role;
  lang?: Lang;
  onNotify?: (msg: string) => void;
}

export const HolidaysPanel: React.FC<HolidaysPanelProps> = ({
  role,
  lang = 'en',
  onNotify,
}) => {
  const isTa = lang === 'ta';
  const [holidays, setHolidays] = useState<HolidayItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    date: `${new Date().getFullYear()}-12-31`,
    name: '',
    type: 'Company Holiday',
    description: '',
  });

  const loadHolidays = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ holidays: HolidayItem[] }>('/holidays');
      setHolidays(res.holidays);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load holidays');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHolidays();
  }, [loadHolidays]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/holidays', { method: 'POST', body: JSON.stringify(form) });
      setModalOpen(false);
      setForm({
        date: `${new Date().getFullYear()}-12-31`,
        name: '',
        type: 'Company Holiday',
        description: '',
      });
      onNotify?.('Holiday published.');
      await loadHolidays();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create holiday');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/holidays/${id}`, { method: 'DELETE' });
      onNotify?.('Holiday removed.');
      await loadHolidays();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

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
            <CalendarHeart className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {isTa ? 'விடுமுறை நாட்கள்' : 'Company Holiday Calendar'}
            </h3>
            <p className="text-xs text-slate-500">
              {holidays.length} scheduled holidays across Unique Group branches
            </p>
          </div>
        </div>

        {role !== 'worker' && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-300 px-4 text-xs font-bold text-emerald-950"
          >
            <Plus className="h-4 w-4" />
            <span>Add Holiday</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading holidays...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {holidays.map((h) => {
            const d = new Date(`${h.date}T00:00:00`);
            const monthStr = Number.isNaN(d.getTime())
              ? ''
              : d.toLocaleDateString('en-IN', { month: 'short' });
            const dayNum = Number.isNaN(d.getTime()) ? h.date.slice(-2) : d.getDate();
            return (
              <div
                key={h.id}
                className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
                    <span className="text-[10px] font-bold uppercase">{monthStr}</span>
                    <span className="font-mono text-base font-extrabold leading-none">{dayNum}</span>
                  </div>
                  <div>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                      {h.type}
                    </span>
                    <h4 className="mt-1 text-sm font-bold text-slate-900">{h.name}</h4>
                    <p className="mt-0.5 text-xs text-slate-500">{h.description}</p>
                    <p className="mt-1 font-mono text-[10px] text-slate-400">
                      {h.date} • {h.shopCode || 'All Shops'}
                    </p>
                  </div>
                </div>
                {(role === 'md' || (role === 'admin' && h.shopCode !== null)) && (
                  <button
                    type="button"
                    onClick={() => handleDelete(h.id)}
                    className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                    title="Delete holiday"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h4 className="text-base font-bold text-slate-900">Publish Holiday</h4>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAdd} className="mt-4 space-y-3 text-xs">
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Holiday Name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
                className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
              >
                <option value="Company Holiday">Company Holiday</option>
                <option value="National Holiday">National Holiday</option>
                <option value="Regional Holiday">Regional Holiday</option>
                <option value="Public Holiday">Public Holiday</option>
              </select>
              <textarea
                rows={2}
                placeholder="Description..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full rounded-xl border border-slate-300 p-3 text-sm"
              />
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
                  className="min-h-[42px] rounded-xl bg-emerald-300 px-5 font-bold text-emerald-950"
                >
                  Publish Holiday
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
