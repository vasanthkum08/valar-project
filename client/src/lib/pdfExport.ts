import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { OrganizationMonthlyReport, PayrollSlip, ShopMonthlyReport } from '../types';

const DARK_NAVY: [number, number, number] = [11, 23, 42];
const BRAND_BLUE: [number, number, number] = [29, 78, 216];
const TEAL_ACCENT: [number, number, number] = [15, 118, 110];
const LIGHT_SLATE: [number, number, number] = [248, 250, 252];

function drawBanner(doc: jsPDF, title: string, subtitle: string) {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(...DARK_NAVY);
  doc.rect(0, 0, pageWidth, 28, 'F');
  doc.setFillColor(...BRAND_BLUE);
  doc.rect(0, 26, pageWidth, 2, 'F');

  doc.setFillColor(...BRAND_BLUE);
  doc.roundedRect(14, 6, 12, 12, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text('UH', 20, 14, { align: 'center' });

  doc.setFontSize(14);
  doc.text('UNIQUE HRMS', 30, 12.5);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(title, 30, 19.5);

  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(subtitle, pageWidth - 14, 19, { align: 'right' });
}

function addPageFooters(doc: jsPDF, label: string) {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(label, 14, pageHeight - 7);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - 14, pageHeight - 7, { align: 'right' });
  }
}

export function exportOrganizationPdf(report: OrganizationMonthlyReport) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  drawBanner(
    doc,
    'Complete Organization Report (Owner / MD Edition)',
    `Month: ${report.month} | Generated: ${report.generatedAt.slice(0, 10)}`
  );

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(
    `Owner / MD: ${report.md?.fullName || 'Rajesh Malhotra'} (${report.md?.email || 'md@apexgroup.com'})`,
    14,
    36
  );

  const s = report.summary;
  autoTable(doc, {
    startY: 41,
    head: [[
      'Shops (Act/Tot)',
      'Shop Admins',
      'Employees (Act/Tot)',
      'Present / Late',
      'Leave / Absent',
      'Open Mispunches',
      'Total Hours',
      'Tasks (Done/Act/Pend)',
    ]],
    body: [[
      `${s.activeShops} / ${s.totalShops}`,
      String(s.activeAdmins),
      `${s.activeWorkers} / ${s.totalWorkers}`,
      `${s.totalPresent} / ${s.totalLate}`,
      `${s.totalLeave} / ${s.totalAbsent}`,
      String(s.mispunches),
      `${s.totalHours}h`,
      `${s.tasks.completed} / ${s.tasks.inProgress} / ${s.tasks.pending}`,
    ]],
    headStyles: { fillColor: BRAND_BLUE, fontSize: 8.5 },
    bodyStyles: { fontSize: 9, fontStyle: 'bold' },
    theme: 'grid',
  });

  const y1 = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 60;
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text('10-Shop Distribution & Admin Isolation Directory', 14, y1 + 8);

  autoTable(doc, {
    startY: y1 + 11,
    head: [['Code', 'Shop Name', 'City', 'Assigned Admin', 'Workers', 'Present', 'Late', 'Leave', 'Absent', 'Tasks Done']],
    body: report.shopDistribution.map((row) => [
      row.shopCode,
      row.shopName,
      row.city,
      row.adminName,
      `${row.activeWorkers}/${row.totalWorkers}`,
      String(row.totalPresent),
      String(row.totalLate),
      String(row.totalLeave),
      String(row.totalAbsent),
      `${row.tasksDone}/${row.tasksTotal}`,
    ]),
    headStyles: { fillColor: DARK_NAVY, fontSize: 8 },
    bodyStyles: { fontSize: 7.5 },
    alternateRowStyles: { fillColor: LIGHT_SLATE },
    theme: 'grid',
  });

  const y2 = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 130;
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Department Breakdown & Hierarchy Summary (Owner -> Shop Admins -> Workers)', 14, y2 + 8);

  autoTable(doc, {
    startY: y2 + 11,
    head: [['Department', 'Total Employees', 'Active Employees', 'Hierarchy Scope']],
    body: report.departmentBreakdown.map((d) => [
      d.department,
      String(d.total),
      String(d.active),
      'Managed by Shop Admin under Owner (MD)',
    ]),
    headStyles: { fillColor: TEAL_ACCENT, fontSize: 8 },
    bodyStyles: { fontSize: 7.5 },
    theme: 'grid',
  });

  addPageFooters(doc, `Unique Enterprise Group HRMS • Complete Organization Report • ${report.month}`);
  doc.save(`Unique_HRMS_Organization_Report_${report.month}.pdf`);
}

export function exportShopPdf(report: ShopMonthlyReport) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  drawBanner(
    doc,
    `Individual Shop Report — ${report.shop.shopCode}: ${report.shop.shopName}`,
    `Month: ${report.month} | Strictly Scoped Export`
  );

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text(
    `Shop Admin: ${report.admin?.fullName || 'Unassigned'} (${report.admin?.email || '-'}) | Phone: ${report.admin?.phone || '-'}`,
    14,
    35
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Address: ${report.shop.address} (${report.shop.city}) | Shop Contact: ${report.shop.contactNumber}`,
    14,
    40
  );

  const s = report.summary;
  autoTable(doc, {
    startY: 44,
    head: [[
      'Employees (Act/Tot)',
      'Present',
      'Late',
      'Half Day',
      'Leave',
      'Absent',
      'Mispunches',
      'Total Hours',
      'Tasks (Done/Tot)',
    ]],
    body: [[
      `${s.activeWorkers} / ${s.totalWorkers}`,
      String(s.totalPresent),
      String(s.totalLate),
      String(s.totalHalfDay),
      String(s.totalLeave),
      String(s.totalAbsent),
      String(s.mispunches),
      `${s.totalHours}h`,
      `${s.tasks.completed} / ${s.tasks.total}`,
    ]],
    headStyles: { fillColor: TEAL_ACCENT, fontSize: 8.5 },
    bodyStyles: { fontSize: 9, fontStyle: 'bold' },
    theme: 'grid',
  });

  const y1 = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 64;
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Employee Roster & Monthly P/L/A Attendance Counts', 14, y1 + 8);

  autoTable(doc, {
    startY: y1 + 11,
    head: [['Emp ID', 'Full Name', 'Role', 'Dept', 'Status', 'P', 'L', 'HD', 'LV', 'A', 'Hours', 'Tasks']],
    body: report.roster.map((r) => [
      r.employeeId,
      r.fullName,
      r.jobTitle,
      r.department,
      r.status,
      String(r.present),
      String(r.late),
      String(r.halfDay),
      String(r.leave),
      String(r.absent),
      `${r.hoursWorked}h`,
      `${r.tasksDone}/${r.tasksAssigned}`,
    ]),
    headStyles: { fillColor: DARK_NAVY, fontSize: 8 },
    bodyStyles: { fontSize: 7.5 },
    alternateRowStyles: { fillColor: LIGHT_SLATE },
    theme: 'grid',
  });

  addPageFooters(doc, `Unique HRMS • ${report.shop.shopCode} (${report.shop.shopName}) • ${report.month}`);
  doc.save(`Unique_HRMS_${report.shop.shopCode}_Report_${report.month}.pdf`);
}

export function exportPayslipPdf(slip: PayrollSlip) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawBanner(
    doc,
    `Monthly Salary Payslip — ${slip.month}`,
    `${slip.shopCode} | ${slip.employeeId}`
  );

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(`Employee: ${slip.fullName} (${slip.employeeId})`, 14, 38);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Role: ${slip.jobTitle} | Department: ${slip.department}`, 14, 44);
  doc.text(`Branch: ${slip.shopCode} — ${slip.shopName}`, 14, 50);
  doc.text(`Attendance Summary (${slip.month}): ${slip.present} Present | ${slip.late} Late | ${slip.halfDay} Half Day | ${slip.leave} Leave | ${slip.absent} Absent | ${slip.hoursWorked}h Logged`, 14, 56);

  autoTable(doc, {
    startY: 63,
    head: [['Earnings', 'Amount (INR)', 'Deductions', 'Amount (INR)']],
    body: [
      ['Basic Pay (50%)', `Rs. ${slip.basicPay.toLocaleString('en-IN')}`, 'Loss of Pay (Absent/Half Day)', `Rs. ${slip.lopDeduction.toLocaleString('en-IN')}`],
      ['House Rent Allowance (25%)', `Rs. ${slip.hra.toLocaleString('en-IN')}`, 'Late Arrival Penalty', `Rs. ${slip.latePenalty.toLocaleString('en-IN')}`],
      ['Special Allowance (25%)', `Rs. ${slip.specialAllowance.toLocaleString('en-IN')}`, '', ''],
      ['Gross Monthly Salary', `Rs. ${slip.baseSalary.toLocaleString('en-IN')}`, 'Total Deductions', `Rs. ${slip.totalDeductions.toLocaleString('en-IN')}`],
    ],
    headStyles: { fillColor: DARK_NAVY, fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    theme: 'grid',
  });

  const y1 = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 110;
  doc.setFillColor(236, 253, 245);
  doc.roundedRect(14, y1 + 8, 182, 16, 2, 2, 'F');
  doc.setTextColor(6, 95, 70);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(`NET PAYABLE SALARY: Rs. ${slip.netPay.toLocaleString('en-IN')}`, 20, y1 + 18);

  addPageFooters(doc, `Unique Enterprise Group HRMS • Computer-Generated Payslip • ${slip.month}`);
  doc.save(`Unique_HRMS_Payslip_${slip.employeeId}_${slip.month}.pdf`);
}

