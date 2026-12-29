import ExcelJS from 'exceljs';

const NAVY_HEADER_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF0B172A' },
};

const TEAL_HEADER_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF0F766E' },
};

const HEADER_FONT = {
  name: 'Calibri',
  size: 11,
  bold: true,
  color: { argb: 'FFFFFFFF' },
};

function styleHeaderRow(row, fill = NAVY_HEADER_FILL) {
  row.eachCell((cell) => {
    cell.fill = fill;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });
  row.height = 22;
}

function getStatusFill(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'completed' || s === 'active' || s === 'approved') {
    return { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
  }
  if (s === 'in progress' || s === 'urgent' || s === 'high') {
    return { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
  }
  if (s === 'pending' || s === 'inactive' || s === 'rejected') {
    return { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
  }
  return null;
}

export async function buildOrganizationWorkbookBuffer(orgReport) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Unique HRMS';
  wb.created = new Date();

  // Sheet 1: Organization Summary
  const s1 = wb.addWorksheet('Organization Summary');
  s1.columns = [
    { header: 'Metric', key: 'metric', width: 34 },
    { header: 'Value', key: 'value', width: 28 },
    { header: 'Notes', key: 'notes', width: 46 },
  ];
  styleHeaderRow(s1.getRow(1), NAVY_HEADER_FILL);
  const sum = orgReport.summary;
  const summaryRows = [
    ['Report Month', orgReport.month, 'Live aggregated from database'],
    ['Owner / Managing Director', orgReport.md?.fullName || 'Rajesh Malhotra', orgReport.md?.email || ''],
    ['Total Shops (Active / Total)', `${sum.activeShops} / ${sum.totalShops}`, 'SHOP-01 to SHOP-10'],
    ['Active Shop Admins', sum.activeAdmins, '1 active admin per shop'],
    ['Employees (Active / Total)', `${sum.activeWorkers} / ${sum.totalWorkers}`, `${sum.inactiveWorkers} inactive`],
    ['Monthly Present Logs', sum.totalPresent, `Late: ${sum.totalLate} | Half Day: ${sum.totalHalfDay}`],
    ['Monthly Leave / Absent', `${sum.totalLeave} Leave / ${sum.totalAbsent} Absent`, `Open Mispunches: ${sum.mispunches}`],
    ['Total Logged Hours', `${sum.totalHours} hrs`, 'Computed from check-in & check-out'],
    ['Tasks (Done / Active / Pending)', `${sum.tasks.completed} / ${sum.tasks.inProgress} / ${sum.tasks.pending}`, `Total: ${sum.tasks.total}`],
    ['Pending Employee Requests', sum.pendingRequests, 'Leave / Mispunch / Shift / Detail'],
  ];
  summaryRows.forEach((r) => s1.addRow({ metric: r[0], value: r[1], notes: r[2] }));

  // Sheet 2: Shop Distribution
  const s2 = wb.addWorksheet('Shop Distribution');
  s2.columns = [
    { header: 'Shop Code', key: 'shopCode', width: 12 },
    { header: 'Shop Name', key: 'shopName', width: 26 },
    { header: 'City', key: 'city', width: 15 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Assigned Admin', key: 'adminName', width: 22 },
    { header: 'Admin Email', key: 'adminEmail', width: 26 },
    { header: 'Workers (Act/Tot)', key: 'workers', width: 18 },
    { header: 'Present', key: 'totalPresent', width: 11 },
    { header: 'Late', key: 'totalLate', width: 10 },
    { header: 'Leave', key: 'totalLeave', width: 10 },
    { header: 'Absent', key: 'totalAbsent', width: 10 },
    { header: 'Tasks (Done/Tot)', key: 'tasks', width: 17 },
  ];
  styleHeaderRow(s2.getRow(1), TEAL_HEADER_FILL);
  orgReport.shopDistribution.forEach((row) => {
    const added = s2.addRow({
      ...row,
      workers: `${row.activeWorkers} / ${row.totalWorkers}`,
      tasks: `${row.tasksDone} / ${row.tasksTotal}`,
    });
    const stFill = getStatusFill(row.status);
    if (stFill) added.getCell('status').fill = stFill;
  });

  // Sheet 3: Employees Roster
  const s3 = wb.addWorksheet('Employees Roster');
  s3.columns = [
    { header: 'Employee ID', key: 'employeeId', width: 14 },
    { header: 'Full Name', key: 'fullName', width: 22 },
    { header: 'Shop', key: 'shopCode', width: 12 },
    { header: 'Job Title', key: 'jobTitle', width: 26 },
    { header: 'Department', key: 'department', width: 18 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Present', key: 'present', width: 10 },
    { header: 'Late', key: 'late', width: 10 },
    { header: 'Leave', key: 'leave', width: 10 },
    { header: 'Absent', key: 'absent', width: 10 },
    { header: 'Hours', key: 'hoursWorked', width: 12 },
  ];
  styleHeaderRow(s3.getRow(1), NAVY_HEADER_FILL);
  orgReport.employeesRoster.forEach((emp) => {
    const added = s3.addRow(emp);
    const stFill = getStatusFill(emp.status);
    if (stFill) added.getCell('status').fill = stFill;
  });

  // Sheet 4: Tasks
  const s4 = wb.addWorksheet('Tasks');
  s4.columns = [
    { header: 'Task Code', key: 'taskCode', width: 14 },
    { header: 'Shop', key: 'shop', width: 12 },
    { header: 'Title', key: 'title', width: 40 },
    { header: 'Assigned To', key: 'assigneeName', width: 22 },
    { header: 'Priority', key: 'priority', width: 12 },
    { header: 'Status', key: 'status', width: 15 },
    { header: 'Due Date', key: 'dueDate', width: 14 },
    { header: 'Progress Notes', key: 'progressNotes', width: 36 },
  ];
  styleHeaderRow(s4.getRow(1), TEAL_HEADER_FILL);
  orgReport.tasks.forEach((t) => {
    const added = s4.addRow(t);
    const pFill = getStatusFill(t.priority);
    const sFill = getStatusFill(t.status);
    if (pFill) added.getCell('priority').fill = pFill;
    if (sFill) added.getCell('status').fill = sFill;
  });

  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export async function buildShopWorkbookBuffer(shopReport) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Unique HRMS';
  wb.created = new Date();

  // Sheet 1: Shop Summary
  const s1 = wb.addWorksheet('Shop Summary');
  s1.columns = [
    { header: 'Field', key: 'field', width: 30 },
    { header: 'Value', key: 'value', width: 48 },
  ];
  styleHeaderRow(s1.getRow(1), NAVY_HEADER_FILL);
  const s = shopReport.summary;
  [
    ['Shop Code', shopReport.shop.shopCode],
    ['Shop Name', shopReport.shop.shopName],
    ['Address', `${shopReport.shop.address}, ${shopReport.shop.city}`],
    ['Shop Admin', `${shopReport.admin?.fullName || 'Unassigned'} (${shopReport.admin?.email || '-'})`],
    ['Report Month', shopReport.month],
    ['Employees (Active / Total)', `${s.activeWorkers} / ${s.totalWorkers}`],
    ['Monthly Attendance', `Present: ${s.totalPresent} | Late: ${s.totalLate} | Leave: ${s.totalLeave} | Absent: ${s.totalAbsent}`],
    ['Open Mispunches', s.mispunches],
    ['Total Hours Logged', `${s.totalHours} hrs`],
    ['Tasks (Done / Active / Pending)', `${s.tasks.completed} / ${s.tasks.inProgress} / ${s.tasks.pending}`],
    ['Pending Employee Requests', s.pendingRequests],
  ].forEach((r) => s1.addRow({ field: r[0], value: r[1] }));

  // Sheet 2: Employees (Monthly Attendance Snapshot)
  const s2 = wb.addWorksheet('Employees');
  s2.columns = [
    { header: 'Employee ID', key: 'employeeId', width: 14 },
    { header: 'Full Name', key: 'fullName', width: 22 },
    { header: 'Job Title', key: 'jobTitle', width: 26 },
    { header: 'Department', key: 'department', width: 18 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Present', key: 'present', width: 10 },
    { header: 'Late', key: 'late', width: 10 },
    { header: 'Leave', key: 'leave', width: 10 },
    { header: 'Absent', key: 'absent', width: 10 },
    { header: 'Hours', key: 'hoursWorked', width: 12 },
  ];
  styleHeaderRow(s2.getRow(1), TEAL_HEADER_FILL);
  shopReport.roster.forEach((emp) => {
    const added = s2.addRow(emp);
    const stFill = getStatusFill(emp.status);
    if (stFill) added.getCell('status').fill = stFill;
  });

  // Sheet 3: Tasks
  const s3 = wb.addWorksheet('Tasks');
  s3.columns = [
    { header: 'Task Code', key: 'taskCode', width: 14 },
    { header: 'Title', key: 'title', width: 40 },
    { header: 'Assigned To', key: 'assigneeName', width: 22 },
    { header: 'Priority', key: 'priority', width: 12 },
    { header: 'Status', key: 'status', width: 15 },
    { header: 'Due Date', key: 'dueDate', width: 14 },
    { header: 'Progress Notes', key: 'progressNotes', width: 36 },
  ];
  styleHeaderRow(s3.getRow(1), NAVY_HEADER_FILL);
  shopReport.tasks.forEach((t) => {
    const added = s3.addRow(t);
    const pFill = getStatusFill(t.priority);
    const sFill = getStatusFill(t.status);
    if (pFill) added.getCell('priority').fill = pFill;
    if (sFill) added.getCell('status').fill = sFill;
  });

  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
