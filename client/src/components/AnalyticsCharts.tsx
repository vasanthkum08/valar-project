import React from 'react';
import { BarChart3, Briefcase, Layers, PieChart, TrendingUp } from 'lucide-react';
import type { AnalyticsOverview, AttendanceRecord, Shop, TaskItem } from '../types';

interface AttendanceMixCardProps {
  attendances: AttendanceRecord[];
  title?: string;
}

export const AttendanceMixCard: React.FC<AttendanceMixCardProps> = ({
  attendances,
  title = 'Daily Attendance Breakdown',
}) => {
  const counts = {
    Present: attendances.filter((a) => a.status === 'Present').length,
    Late: attendances.filter((a) => a.status === 'Late').length,
    'Half Day': attendances.filter((a) => a.status === 'Half Day').length,
    Leave: attendances.filter((a) => a.status === 'Leave').length,
    Absent: attendances.filter((a) => a.status === 'Absent').length,
  };
  const mispunches = attendances.filter((a) => a.isMispunch).length;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  const segments = [
    { label: 'Present', count: counts.Present, color: '#10b981', dot: 'bg-emerald-500' },
    { label: 'Late', count: counts.Late, color: '#f59e0b', dot: 'bg-amber-500' },
    { label: 'Half Day', count: counts['Half Day'], color: '#0ea5e9', dot: 'bg-sky-500' },
    { label: 'Leave', count: counts.Leave, color: '#6366f1', dot: 'bg-indigo-500' },
    { label: 'Absent', count: counts.Absent, color: '#f43f5e', dot: 'bg-rose-500' },
  ];

  // Build SVG stroke-dasharray rings
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  let accumulated = 0;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <PieChart className="h-4 w-4 text-blue-700" />
          <h4 className="text-sm font-bold text-slate-900">{title}</h4>
        </div>
        {mispunches > 0 && (
          <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 ring-1 ring-rose-200">
            {mispunches} Mispunch{mispunches > 1 ? 'es' : ''}
          </span>
        )}
      </div>

      <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row">
        <div className="relative h-36 w-36 shrink-0">
          <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90">
            <circle
              cx="64"
              cy="64"
              r={radius}
              fill="transparent"
              stroke="#e2e8f0"
              strokeWidth="16"
            />
            {total > 0 &&
              segments.map((seg) => {
                if (seg.count === 0) return null;
                const segLength = (seg.count / total) * circumference;
                const dashArray = `${segLength} ${circumference - segLength}`;
                const dashOffset = -accumulated;
                accumulated += segLength;
                return (
                  <circle
                    key={seg.label}
                    cx="64"
                    cy="64"
                    r={radius}
                    fill="transparent"
                    stroke={seg.color}
                    strokeWidth="16"
                    strokeDasharray={dashArray}
                    strokeDashoffset={dashOffset}
                  />
                );
              })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-xl font-extrabold text-slate-900">{total}</span>
            <span className="text-[10px] font-semibold text-slate-500 uppercase">Logs</span>
          </div>
        </div>

        <div className="grid flex-1 grid-cols-2 gap-2.5 text-xs">
          {segments.map((seg) => {
            const pct = total > 0 ? Math.round((seg.count / total) * 100) : 0;
            return (
              <div
                key={seg.label}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-slate-200/70"
              >
                <div className="flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${seg.dot}`} />
                  <span className="font-medium text-slate-700">{seg.label}</span>
                </div>
                <span className="font-bold text-slate-900">
                  {seg.count} <span className="text-[10px] font-normal text-slate-500">({pct}%)</span>
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface ShopPerformanceChartProps {
  shops: Shop[];
}

export const ShopPerformanceChart: React.FC<ShopPerformanceChartProps> = ({ shops }) => {
  const maxWorkers = Math.max(1, ...shops.map((s) => s.aggregates?.totalWorkers ?? 1));

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-blue-700" />
          <h4 className="text-sm font-bold text-slate-900">
            10-Shop Workforce &amp; Attendance Pulse
          </h4>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-xs bg-blue-600" /> Present Today
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-xs bg-slate-200" /> Total Capacity
          </span>
        </div>
      </div>

      <div className="mt-4 space-y-2.5">
        {shops.map((s) => {
          const total = s.aggregates?.totalWorkers ?? 0;
          const present = s.aggregates?.presentToday ?? 0;
          const tasksDone = s.aggregates?.tasksDone ?? 0;
          const tasksTotal = s.aggregates?.tasksTotal ?? 0;
          const totalPct = Math.round((total / maxWorkers) * 100);
          const presentPct = total > 0 ? Math.round((present / total) * 100) : 0;

          return (
            <div key={s.id} className="grid grid-cols-12 items-center gap-2 text-xs">
              <div className="col-span-3 truncate font-semibold text-slate-800 sm:col-span-2">
                <span className="font-mono text-blue-800">{s.shopCode}</span>
              </div>
              <div className="col-span-6 sm:col-span-7">
                <div
                  className="h-5 overflow-hidden rounded-md bg-slate-100 ring-1 ring-slate-200"
                  style={{ width: `${Math.max(25, totalPct)}%` }}
                  title={`${s.shopName}: ${present}/${total} present`}
                >
                  <div
                    className="flex h-full items-center bg-gradient-to-r from-emerald-400 to-teal-300 px-2 text-[10px] font-bold text-emerald-950 transition-all"
                    style={{ width: `${presentPct}%` }}
                  >
                    {present > 0 ? `${present}/${total}` : ''}
                  </div>
                </div>
              </div>
              <div className="col-span-3 text-right text-[11px] font-medium text-slate-600">
                Tasks: <strong className="text-slate-900">{tasksDone}/{tasksTotal}</strong>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface TaskHealthBarProps {
  tasks: TaskItem[];
}

export const TaskHealthBar: React.FC<TaskHealthBarProps> = ({ tasks }) => {
  const done = tasks.filter((t) => t.status === 'Completed').length;
  const active = tasks.filter((t) => t.status === 'In Progress').length;
  const pending = tasks.filter((t) => t.status === 'Pending').length;
  const total = Math.max(1, tasks.length);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-bold text-slate-900">Task Completion Progress</h4>
        <span className="text-xs font-semibold text-slate-600">
          {done} of {tasks.length} Completed ({Math.round((done / total) * 100)}%)
        </span>
      </div>
      <div className="mt-3 flex h-3.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className="bg-emerald-500 transition-all"
          style={{ width: `${(done / total) * 100}%` }}
          title={`Completed: ${done}`}
        />
        <div
          className="bg-amber-400 transition-all"
          style={{ width: `${(active / total) * 100}%` }}
          title={`In Progress: ${active}`}
        />
        <div
          className="bg-slate-300 transition-all"
          style={{ width: `${(pending / total) * 100}%` }}
          title={`Pending: ${pending}`}
        />
      </div>
      <div className="mt-2.5 flex flex-wrap gap-4 text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Completed: <strong>{done}</strong>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> In Progress: <strong>{active}</strong>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300" /> Pending: <strong>{pending}</strong>
        </span>
      </div>
    </div>
  );
};

export const AttendanceTrendChart: React.FC<{
  trend: AnalyticsOverview['trend'];
}> = ({ trend }) => {
  const maxTotal = Math.max(1, ...trend.map((d) => d.total));

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-emerald-500" />
          <h4 className="text-sm font-bold text-slate-900">7-Day Attendance Velocity</h4>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-400" /> Present
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-400" /> Late
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-indigo-400" /> Leave
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-400" /> Absent
          </span>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-7 items-end gap-2 pt-2" style={{ height: 156 }}>
        {trend.map((day) => {
          const presentH = Math.round((day.present / maxTotal) * 100);
          const lateH = Math.round((day.late / maxTotal) * 100);
          const leaveH = Math.round((day.leave / maxTotal) * 100);
          const absentH = Math.round((day.absent / maxTotal) * 100);
          return (
            <div key={day.date} className="group flex h-full flex-col items-center justify-end gap-1.5">
              <span className="text-[10px] font-bold text-slate-600 tabular-nums">
                {day.present + day.late}/{day.total}
              </span>
              <div
                className="flex h-24 w-full max-w-[34px] flex-col-reverse overflow-hidden rounded-lg bg-slate-100 ring-1 ring-slate-200/70"
                title={`${day.date}: ${day.present} Present, ${day.late} Late, ${day.leave} Leave, ${day.absent} Absent`}
              >
                <div className="bg-emerald-400 transition-all" style={{ height: `${presentH}%` }} />
                <div className="bg-amber-400 transition-all" style={{ height: `${lateH}%` }} />
                <div className="bg-indigo-400 transition-all" style={{ height: `${leaveH}%` }} />
                <div className="bg-rose-400 transition-all" style={{ height: `${absentH}%` }} />
              </div>
              <span className="font-mono text-[10px] font-semibold text-slate-500">{day.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const DepartmentBreakdownChart: React.FC<{
  departments: AnalyticsOverview['departmentBreakdown'];
}> = ({ departments }) => {
  const maxCount = Math.max(1, ...departments.map((d) => d.count));

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-emerald-500" />
          <h4 className="text-sm font-bold text-slate-900">Headcount by Department</h4>
        </div>
        <span className="text-xs font-semibold text-slate-500">{departments.length} Depts</span>
      </div>
      <div className="mt-4 space-y-2.5">
        {departments.map((d) => {
          const pct = Math.round((d.count / maxCount) * 100);
          return (
            <div key={d.name} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="truncate font-semibold text-slate-800">{d.name}</span>
                <span className="font-mono font-bold text-slate-900">{d.count} staff</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-400 transition-all"
                  style={{ width: `${Math.max(8, pct)}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const RecruitmentPipelineChart: React.FC<{
  funnel: AnalyticsOverview['recruitmentFunnel'];
}> = ({ funnel }) => {
  const maxStage = Math.max(1, ...funnel.map((s) => s.count));
  const stageColors: Record<string, string> = {
    Applied: 'bg-slate-400',
    Screening: 'bg-sky-400',
    Interview: 'bg-amber-400',
    Offer: 'bg-violet-400',
    Hired: 'bg-emerald-400',
    Rejected: 'bg-rose-400',
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <Briefcase className="h-4 w-4 text-emerald-500" />
          <h4 className="text-sm font-bold text-slate-900">Recruitment ATS Funnel</h4>
        </div>
        <span className="text-xs font-semibold text-slate-500">Live Pipeline</span>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {funnel.map((s) => (
          <div
            key={s.stage}
            className="rounded-xl border border-slate-200 bg-slate-50 p-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-600">{s.stage}</span>
              <span className={`h-2 w-2 rounded-full ${stageColors[s.stage] || 'bg-slate-400'}`} />
            </div>
            <p className="mt-1 text-xl font-extrabold text-slate-900 tabular-nums">{s.count}</p>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full rounded-full ${stageColors[s.stage] || 'bg-slate-400'}`}
                style={{ width: `${Math.round((s.count / maxStage) * 100)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
