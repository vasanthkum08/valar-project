import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import {
  formatIstTime12,
  getAuthoritativeNow,
  IST_TIMEZONE,
} from '../lib/api';
import type { Lang } from '../types';

interface LiveClockProps {
  lang?: Lang;
  compact?: boolean;
}

export const LiveClock: React.FC<LiveClockProps> = ({ compact = false }) => {
  const [now, setNow] = useState<Date>(() => getAuthoritativeNow());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(getAuthoritativeNow());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const datePart = now.toLocaleDateString('en-IN', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timePart = formatIstTime12(now, true);

  return (
    <div
      className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-800 sm:min-h-[38px] sm:gap-2 sm:text-xs"
      title="Current Live Time (IST)"
    >
      <span className="relative flex h-2 w-2 shrink-0">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
      </span>
      <Clock className="hidden h-3.5 w-3.5 shrink-0 text-emerald-500 sm:block" />
      {!compact && (
        <>
          <span className="hidden font-medium text-slate-500 xl:inline">{datePart}</span>
          <span className="hidden text-slate-400 xl:inline">•</span>
        </>
      )}
      <span className="font-mono font-semibold tabular-nums text-slate-900">{timePart}</span>
    </div>
  );
};
