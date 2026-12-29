import React from 'react';

interface KpiCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  icon: React.ReactNode;
  accent?: 'blue' | 'teal' | 'navy' | 'emerald' | 'amber' | 'rose';
}

const ACCENT_MAP: Record<NonNullable<KpiCardProps['accent']>, string> = {
  blue: 'bg-emerald-500/10 text-emerald-400 ring-emerald-500/20',
  teal: 'bg-teal-500/10 text-teal-400 ring-teal-500/20',
  navy: 'bg-zinc-500/10 text-zinc-400 ring-zinc-500/20',
  emerald: 'bg-emerald-500/15 text-emerald-400 ring-emerald-500/25',
  amber: 'bg-amber-500/10 text-amber-400 ring-amber-500/20',
  rose: 'bg-rose-500/10 text-rose-400 ring-rose-500/20',
};

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  subtext,
  icon,
  accent = 'blue',
}) => {
  const iconCls = ACCENT_MAP[accent];

  return (
    <div className="group rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-all hover:border-emerald-400/40 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
            {label}
          </p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-slate-900">
            {value}
          </p>
          {subtext && <p className="mt-1 text-xs leading-snug text-slate-500">{subtext}</p>}
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 transition-transform group-hover:scale-105 ${iconCls}`}
        >
          {icon}
        </div>
      </div>
    </div>
  );
};
