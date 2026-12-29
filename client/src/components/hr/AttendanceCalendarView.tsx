import React, { useMemo, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Clock, ListChecks, MapPin } from 'lucide-react';
import { formatDurationSeconds, formatIstTime12, getAuthoritativeNow, IST_TIMEZONE } from '../../lib/api';
import type { AttendanceRecord, HolidayItem, Lang } from '../../types';
import { AttendanceBadge } from '../StatusBadge';

interface AttendanceCalendarViewProps {
  attendances: AttendanceRecord[];
  holidays: HolidayItem[];
  lang?: Lang;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const AttendanceCalendarView: React.FC<AttendanceCalendarViewProps> = ({
  attendances,
  holidays,
  lang = 'en',
}) => {
  const isTa = lang === 'ta';
  const [subTab, setSubTab] = useState<'calendar' | 'log'>('calendar');
  const [monthDate, setMonthDate] = useState<Date>(() => {
    const now = getAuthoritativeNow();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDayStr, setSelectedDayStr] = useState<string>('');
  const [expandedRow, setExpandedRow] = useState<string | null>(null);

  const year = monthDate.getFullYear();
  const monthIdx = monthDate.getMonth();
  const monthKey = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
  const monthLabel = monthDate.toLocaleDateString('en-IN', {
    timeZone: IST_TIMEZONE,
    month: 'long',
    year: 'numeric',
  });

  const attMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    attendances.forEach((a) => map.set(a.date, a));
    return map;
  }, [attendances]);

  const holidayMap = useMemo(() => {
    const map = new Map<string, HolidayItem>();
    holidays.forEach((h) => map.set(h.date, h));
    return map;
  }, [holidays]);

  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(year, monthIdx, 1);
    const totalDays = new Date(year, monthIdx + 1, 0).getDate();
    // Monday-indexed offset (0 = Mon .. 6 = Sun)
    const startOffset = (firstDayOfMonth.getDay() + 6) % 7;
    const cells: Array<{ day: number | null; dateStr: string }> = [];
    for (let i = 0; i < startOffset; i += 1) {
      cells.push({ day: null, dateStr: '' });
    }
    for (let d = 1; d <= totalDays; d += 1) {
      const dateStr = `${monthKey}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, dateStr });
    }
    return cells;
  }, [year, monthIdx, monthKey]);

  const monthLogs = attendances.filter((a) => a.date.startsWith(monthKey));
  const summary = {
    Present: monthLogs.filter((a) => a.status === 'Present').length,
    Absent: monthLogs.filter((a) => a.status === 'Absent').length,
    Late: monthLogs.filter((a) => a.status === 'Late').length,
    Leave: monthLogs.filter((a) => a.status === 'Leave').length,
    Incomplete: monthLogs.filter((a) => a.isMispunch).length,
    Holidays: holidays.filter((h) => h.date.startsWith(monthKey)).length,
  };
  const totalWorkedHours = monthLogs
    .reduce((acc, a) => acc + Number(a.hoursWorked || 0), 0)
    .toFixed(1);

  const selectedRecord = selectedDayStr ? attMap.get(selectedDayStr) : null;
  const selectedHoliday = selectedDayStr ? holidayMap.get(selectedDayStr) : null;

  const getDotColor = (dateStr: string) => {
    const rec = attMap.get(dateStr);
    const hol = holidayMap.get(dateStr);
    if (hol) return 'bg-sky-400';
    if (!rec) return '';
    if (rec.isMispunch) return 'bg-amber-400';
    if (rec.status === 'Present') return 'bg-emerald-400';
    if (rec.status === 'Late') return 'bg-amber-400';
    if (rec.status === 'Leave' || rec.status === 'Half Day') return 'bg-indigo-400';
    if (rec.status === 'Absent') return 'bg-rose-400';
    return 'bg-slate-400';
  };

  return (
    <div className="space-y-5">
      {/* Segmented Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('calendar')}
            className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 text-xs font-bold transition ${
              subTab === 'calendar'
                ? 'bg-emerald-300 text-emerald-950'
                : 'border border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            <CalendarDays className="h-4 w-4" />
            <span>{isTa ? 'மாத நாட்காட்டி' : 'Attendance Calendar'}</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('log')}
            className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 text-xs font-bold transition ${
              subTab === 'log'
                ? 'bg-emerald-300 text-emerald-950'
                : 'border border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            <ListChecks className="h-4 w-4" />
            <span>{isTa ? 'தினசரி பதிவு' : 'Daily Log'} ({attendances.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMonthDate(new Date(year, monthIdx - 1, 1))}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[130px] text-center text-xs font-bold text-slate-900">
            {monthLabel}
          </span>
          <button
            type="button"
            onClick={() => setMonthDate(new Date(year, monthIdx + 1, 1))}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {subTab === 'calendar' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Calendar Grid */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-8">
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-slate-500 uppercase">
              {WEEKDAYS.map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {calendarCells.map((cell, idx) => {
                if (!cell.day) {
                  return <div key={`empty-${idx}`} className="h-12 sm:h-14" />;
                }
                const dot = getDotColor(cell.dateStr);
                const isSelected = selectedDayStr === cell.dateStr;
                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => setSelectedDayStr(cell.dateStr)}
                    className={`flex h-12 flex-col items-center justify-center gap-1 rounded-xl border text-xs font-bold transition sm:h-14 ${
                      isSelected
                        ? 'border-emerald-400 bg-emerald-500/15 text-emerald-500 ring-1 ring-emerald-400/50'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-emerald-400/40'
                    }`}
                  >
                    <span className="tabular-nums">{cell.day}</span>
                    {dot ? (
                      <span className={`h-2 w-2 rounded-full ${dot}`} />
                    ) : (
                      <span className="h-2 w-2" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Day Inspector Box */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
              {!selectedDayStr ? (
                <p className="text-slate-500">
                  {isTa
                    ? 'விவரங்களைப் பார்க்க ஒரு தேதியைத் தேர்ந்தெடுக்கவும்.'
                    : 'Tap any day on the calendar to inspect punch timings and hours.'}
                </p>
              ) : selectedHoliday ? (
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-mono text-[11px] text-sky-500">{selectedDayStr}</p>
                    <p className="text-sm font-bold text-slate-900">{selectedHoliday.name}</p>
                    <p className="text-slate-500">{selectedHoliday.description}</p>
                  </div>
                  <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[10px] font-bold text-sky-800">
                    {selectedHoliday.type}
                  </span>
                </div>
              ) : selectedRecord ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-mono text-[11px] text-slate-500">{selectedRecord.date}</p>
                    <p className="mt-0.5 text-sm font-bold text-slate-900">
                      {selectedRecord.checkInDisplay || formatIstTime12(selectedRecord.checkInTimestamp || selectedRecord.checkIn, false) || '—'} →{' '}
                      {selectedRecord.checkOutDisplay || formatIstTime12(selectedRecord.checkOutTimestamp || selectedRecord.checkOut, false) || 'Missed'} •{' '}
                      <span className="text-emerald-500">
                        {selectedRecord.workedSeconds
                          ? formatDurationSeconds(selectedRecord.workedSeconds, false)
                          : selectedRecord.hoursWorked
                          ? `${selectedRecord.hoursWorked}h`
                          : '0h'}
                      </span>
                    </p>
                    {selectedRecord.notes && (
                      <p className="mt-0.5 text-slate-500">{selectedRecord.notes}</p>
                    )}
                  </div>
                  <AttendanceBadge status={selectedRecord.status} />
                </div>
              ) : (
                <p className="text-slate-500">
                  {selectedDayStr}: No attendance log recorded for this date.
                </p>
              )}
            </div>
          </div>

          {/* Right Summary Cards */}
          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h4 className="text-sm font-bold text-slate-900">Monthly Summary</h4>
              <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-emerald-50 p-3">
                  <p className="text-emerald-700 font-semibold">Present</p>
                  <p className="mt-0.5 text-xl font-extrabold text-emerald-800">{summary.Present}</p>
                </div>
                <div className="rounded-xl bg-rose-50 p-3">
                  <p className="text-rose-700 font-semibold">Absent</p>
                  <p className="mt-0.5 text-xl font-extrabold text-rose-800">{summary.Absent}</p>
                </div>
                <div className="rounded-xl bg-amber-50 p-3">
                  <p className="text-amber-700 font-semibold">Late</p>
                  <p className="mt-0.5 text-xl font-extrabold text-amber-800">{summary.Late}</p>
                </div>
                <div className="rounded-xl bg-indigo-50 p-3">
                  <p className="text-indigo-700 font-semibold">Leave</p>
                  <p className="mt-0.5 text-xl font-extrabold text-indigo-800">{summary.Leave}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-slate-600 font-semibold">Incomplete</p>
                  <p className="mt-0.5 text-xl font-extrabold text-slate-900">{summary.Incomplete}</p>
                </div>
                <div className="rounded-xl bg-sky-50 p-3">
                  <p className="text-sky-700 font-semibold">Holidays</p>
                  <p className="mt-0.5 text-xl font-extrabold text-sky-800">{summary.Holidays}</p>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3 text-xs">
                <span className="font-semibold text-slate-600">Total Hours Worked</span>
                <span className="font-mono text-base font-extrabold text-emerald-500">
                  {totalWorkedHours} hrs
                </span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Expandable Daily Log */
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="divide-y divide-slate-200">
            {attendances.map((a) => {
              const isOpen = expandedRow === a.id;
              return (
                <div key={a.id} className="p-4 transition hover:bg-slate-50">
                  <button
                    type="button"
                    onClick={() => setExpandedRow(isOpen ? null : a.id)}
                    className="flex w-full items-center justify-between gap-3 text-left text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="font-mono text-sm font-bold text-slate-900">{a.date}</span>
                      <AttendanceBadge status={a.status} />
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="hidden font-mono text-slate-600 sm:inline">
                        {a.checkInDisplay || formatIstTime12(a.checkInTimestamp || a.checkIn, false) || '—'} →{' '}
                        {a.checkOutDisplay || formatIstTime12(a.checkOutTimestamp || a.checkOut, false) || (a.isMispunch ? 'Missed' : '—')}
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        {a.workedSeconds
                          ? formatDurationSeconds(a.workedSeconds, false)
                          : a.hoursWorked
                          ? `${a.hoursWorked}h`
                          : '—'}
                      </span>
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-slate-400" />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="mt-3 grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-2">
                      <div className="flex items-center gap-2 text-slate-700">
                        <Clock className="h-4 w-4 text-emerald-500" />
                        <span>
                          In: <strong>{a.checkInDisplay || formatIstTime12(a.checkInTimestamp || a.checkIn, true) || '—'}</strong> • Out:{' '}
                          <strong>{a.checkOutDisplay || formatIstTime12(a.checkOutTimestamp || a.checkOut, true) || '—'}</strong>
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-slate-700">
                        <MapPin className="h-4 w-4 text-emerald-500" />
                        <span className="truncate">
                          {a.checkInLocation?.address || a.notes || 'Portal attendance log'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
