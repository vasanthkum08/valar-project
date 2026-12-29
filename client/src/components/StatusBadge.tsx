import React from 'react';
import type {
  AnnouncementPriority,
  AttendanceStatus,
  RequestStatus,
  Role,
  TaskPriority,
  TaskStatus,
} from '../types';

const ATT_STYLES: Record<AttendanceStatus, string> = {
  Present: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Late: 'bg-amber-50 text-amber-800 border-amber-200',
  'Half Day': 'bg-sky-50 text-sky-700 border-sky-200',
  Leave: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Absent: 'bg-rose-50 text-rose-700 border-rose-200',
};

const REQ_STYLES: Record<RequestStatus, string> = {
  Pending: 'bg-amber-50 text-amber-800 border-amber-200',
  Approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  Edited: 'bg-sky-50 text-sky-700 border-sky-200',
};

const TASK_STYLES: Record<TaskStatus, string> = {
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'In Progress': 'bg-amber-50 text-amber-800 border-amber-200',
  Pending: 'bg-slate-100 text-slate-700 border-slate-300',
};

const PRIORITY_STYLES: Record<TaskPriority | AnnouncementPriority, string> = {
  Urgent: 'bg-rose-100 text-rose-800 border-rose-300',
  Important: 'bg-amber-100 text-amber-800 border-amber-300',
  High: 'bg-orange-50 text-orange-700 border-orange-200',
  Medium: 'bg-sky-50 text-sky-700 border-sky-200',
  Normal: 'bg-slate-100 text-slate-700 border-slate-200',
  Low: 'bg-slate-50 text-slate-600 border-slate-200',
};

const ROLE_STYLES: Record<Role, { label: string; cls: string }> = {
  md: { label: 'Owner / MD', cls: 'bg-blue-50 text-blue-800 border-blue-200' },
  admin: { label: 'Shop Admin', cls: 'bg-teal-50 text-teal-800 border-teal-200' },
  worker: { label: 'Employee', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
};

export const AttendanceBadge: React.FC<{ status: AttendanceStatus }> = ({ status }) => (
  <span
    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
      ATT_STYLES[status] || ATT_STYLES.Present
    }`}
  >
    {status}
  </span>
);

export const RequestStatusBadge: React.FC<{ status: RequestStatus }> = ({ status }) => (
  <span
    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
      REQ_STYLES[status] || REQ_STYLES.Pending
    }`}
  >
    {status}
  </span>
);

export const TaskStatusBadge: React.FC<{ status: TaskStatus }> = ({ status }) => (
  <span
    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
      TASK_STYLES[status] || TASK_STYLES.Pending
    }`}
  >
    {status}
  </span>
);

export const PriorityBadge: React.FC<{ priority: TaskPriority | AnnouncementPriority }> = ({
  priority,
}) => (
  <span
    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
      PRIORITY_STYLES[priority] || PRIORITY_STYLES.Normal
    }`}
  >
    {priority}
  </span>
);

export const ActiveBadge: React.FC<{ status: 'Active' | 'Inactive' }> = ({ status }) => (
  <span
    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
      status === 'Active'
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : 'bg-slate-100 text-slate-500 border-slate-200'
    }`}
  >
    {status}
  </span>
);

export const RoleBadge: React.FC<{ role: Role }> = ({ role }) => {
  const cfg = ROLE_STYLES[role] || ROLE_STYLES.worker;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
};
