import React, { useCallback, useEffect, useState } from 'react';
import { Download, IndianRupee, Receipt, Wallet } from 'lucide-react';
import { apiRequest, getCurrentMonth } from '../lib/api';
import { exportPayslipPdf } from '../lib/pdfExport';
import type { Lang, PayrollResponse, Role } from '../types';
import { KpiCard } from './KpiCard';
import { ActiveBadge } from './StatusBadge';

interface PayrollPanelProps {
  role: Role;
  shopFilter?: string;
  lang?: Lang;
}

export const PayrollPanel: React.FC<PayrollPanelProps> = ({
  role,
  shopFilter,
  lang = 'en',
}) => {
  const [month, setMonth] = useState(getCurrentMonth());
  const [data, setData] = useState<PayrollResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const isTa = lang === 'ta';

  const loadPayroll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ month });
      if (role === 'md' && shopFilter && shopFilter !== 'ALL') {
        params.set('shop', shopFilter);
      }
      const res = await apiRequest<PayrollResponse>(`/payroll?${params.toString()}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load salary');
    } finally {
      setLoading(false);
    }
  }, [month, role, shopFilter]);

  useEffect(() => {
    loadPayroll();
  }, [loadPayroll]);

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        {isTa ? 'சம்பள விவரம் கணக்கிடுகிறது...' : 'Calculating salary...'}
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
        {error || 'Salary unavailable'}
      </div>
    );
  }

  const isMdSummary = role === 'md';
  const branchSummaryMap = new Map<
    string,
    { shopCode: string; staff: number; gross: number; deductions: number; net: number }
  >();
  if (isMdSummary) {
    for (const s of data.slips) {
      const code = s.shopCode || 'ORG';
      const entry = branchSummaryMap.get(code) || {
        shopCode: code,
        staff: 0,
        gross: 0,
        deductions: 0,
        net: 0,
      };
      entry.staff += 1;
      entry.gross += Number(s.baseSalary || 0);
      entry.deductions += Number(s.totalDeductions || 0);
      entry.net += Number(s.netPay || 0);
      branchSummaryMap.set(code, entry);
    }
  }
  const branchSummaries = Array.from(branchSummaryMap.values()).sort((a, b) =>
    a.shopCode.localeCompare(b.shopCode)
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            {isMdSummary
              ? `Company-Wide Payroll Summary (${data.month})`
              : isTa
              ? `மாதாந்திர சம்பளம் (${data.month})`
              : `Monthly Salary (${data.month})`}
          </h3>
          <p className="text-xs text-slate-500">
            {isMdSummary
              ? 'Executive financial payroll overview grouped across retail branches. Individual salary slips are managed by each branch HR Manager.'
              : isTa
              ? 'வருகைப் பதிவின் அடிப்படையில் கணக்கிடப்பட்டது.'
              : 'Calculated from base salary & attendance.'}
          </p>
        </div>
        <label className="flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700">
          <span>{isTa ? 'மாதம்:' : 'Month:'}</span>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="bg-transparent font-bold focus:outline-none"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <KpiCard
          label={isTa ? 'மொத்த சம்பளம்' : 'Gross Salary'}
          value={`₹${data.totals.totalGross.toLocaleString('en-IN')}`}
          subtext={`${data.count} ${isTa ? 'நபர்' : 'staff'}`}
          icon={<Wallet className="h-5 w-5" />}
          accent="blue"
        />
        <KpiCard
          label={isTa ? 'பிடித்தம்' : 'Deductions'}
          value={`₹${data.totals.totalDeductions.toLocaleString('en-IN')}`}
          subtext={isTa ? 'விடுப்பு / தாமதம்' : 'Absent / Late'}
          icon={<Receipt className="h-5 w-5" />}
          accent="amber"
        />
        <KpiCard
          label={isTa ? 'கைக்கு வரும் தொகை' : 'Net Pay'}
          value={`₹${data.totals.totalNet.toLocaleString('en-IN')}`}
          subtext={isTa ? 'இந்த மாதம்' : 'Take-home'}
          icon={<IndianRupee className="h-5 w-5" />}
          accent="emerald"
        />
      </div>

      {isMdSummary ? (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 px-4 py-3 sm:px-5">
            <h4 className="text-sm font-bold text-slate-900">
              Branch Payroll Summary ({branchSummaries.length} Branches)
            </h4>
          </div>

          <div className="divide-y divide-slate-200 md:hidden">
            {branchSummaries.map((b) => (
              <div key={b.shopCode} className="space-y-2 p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-bold text-slate-900">{b.shopCode}</span>
                  <span className="text-sm font-extrabold text-emerald-600">
                    ₹{b.net.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>Staff: {b.staff}</span>
                  <span>Gross: ₹{b.gross.toLocaleString('en-IN')}</span>
                  <span>Ded: -₹{b.deductions.toLocaleString('en-IN')}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 text-white uppercase">
                <tr>
                  <th className="px-4 py-3">Branch</th>
                  <th className="px-4 py-3">Staff Count</th>
                  <th className="px-4 py-3">Gross Payroll</th>
                  <th className="px-4 py-3">Deductions</th>
                  <th className="px-4 py-3">Net Payroll</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {branchSummaries.map((b) => (
                  <tr key={b.shopCode} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">{b.shopCode}</td>
                    <td className="px-4 py-3 font-semibold text-slate-700">{b.staff} staff</td>
                    <td className="px-4 py-3 font-semibold text-slate-800">
                      ₹{b.gross.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 font-semibold text-rose-700">
                      -₹{b.deductions.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 font-extrabold text-emerald-700">
                      ₹{b.net.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 px-4 py-3 sm:px-5">
            <h4 className="text-sm font-bold text-slate-900">
              {isTa ? 'சம்பள சீட்டுகள்' : 'Salary Slips'} ({data.slips.length})
            </h4>
          </div>

          {/* Mobile Cards (< 768px) */}
          <div className="divide-y divide-slate-200 md:hidden">
            {data.slips.map((slip) => (
              <div key={slip.employee} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{slip.fullName}</p>
                    <p className="font-mono text-xs text-slate-500">
                      {slip.employeeId} • {slip.shopCode}
                    </p>
                  </div>
                  <p className="text-base font-extrabold text-emerald-600">
                    ₹{slip.netPay.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span>
                    {slip.present}P / {slip.late}L / {slip.absent}A
                  </span>
                  <span>
                    {isTa ? 'பிடித்தம்' : 'Deduction'}: -₹
                    {slip.totalDeductions.toLocaleString('en-IN')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => exportPayslipPdf(slip)}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-300 px-4 text-sm font-bold text-emerald-950"
                >
                  <Download className="h-4 w-4" />
                  <span>{isTa ? 'சம்பள சீட்டு PDF' : 'Download Salary PDF'}</span>
                </button>
              </div>
            ))}
          </div>

          {/* Desktop Table (>= 768px) */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 text-white uppercase">
                <tr>
                  <th className="px-4 py-3">Emp ID</th>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Shop</th>
                  <th className="px-4 py-3">Gross</th>
                  <th className="px-4 py-3">P / L / A</th>
                  <th className="px-4 py-3">Deductions</th>
                  <th className="px-4 py-3">Net Pay</th>
                  <th className="px-4 py-3 text-right">Payslip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.slips.map((slip) => (
                  <tr key={slip.employee} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-bold text-blue-800">
                      {slip.employeeId}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{slip.fullName}</p>
                      <p className="text-[11px] text-slate-500">{slip.jobTitle}</p>
                    </td>
                    <td className="px-4 py-3 font-semibold">{slip.shopCode}</td>
                    <td className="px-4 py-3 font-semibold">
                      ₹{slip.baseSalary.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-bold text-emerald-700">{slip.present}P</span> /{' '}
                      <span className="font-bold text-amber-700">{slip.late}L</span> /{' '}
                      <span className="font-bold text-rose-700">{slip.absent}A</span>
                    </td>
                    <td className="px-4 py-3 font-semibold text-rose-700">
                      -₹{slip.totalDeductions.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 font-extrabold text-emerald-700">
                      ₹{slip.netPay.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <ActiveBadge status={slip.status as 'Active' | 'Inactive'} />
                        <button
                          type="button"
                          onClick={() => exportPayslipPdf(slip)}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-blue-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-800"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>PDF</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
