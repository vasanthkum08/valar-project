import assert from 'node:assert/strict';
import http from 'node:http';
import ExcelJS from 'exceljs';
import { app } from './index.js';
import { getInitialCredentials } from './seed.js';
import { resetDb } from './store.js';

// Reset DB to fresh seed before verification, then restore fresh seed at end
await resetDb();

const server = http.createServer(app);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}/api`;

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`PASS [${passed}]: ${name}`);
}

async function req(path, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json()
    : Buffer.from(await res.arrayBuffer());
  return { status: res.status, data };
}

try {
  // 1. Seed Snapshot Exact Counts
  let mdToken = '';
  let admin05Token = '';
  let admin02Token = '';
  let emp0501Token = '';

  await test('Public MD/Admin self-registration blocked (403)', async () => {
    const r = await req('/auth/register', { method: 'POST', body: { email: 'x@y.com' } });
    assert.equal(r.status, 403);
  });

  await test('Owner (MD) login & live snapshot matches 10/10/64(61)/420/20(7/6)/3/35', async () => {
    const login = await req('/auth/login', {
      method: 'POST',
      body: { email: 'md@apexgroup.com', password: 'password123', loginPortal: 'md' },
    });
    assert.equal(login.status, 200);
    mdToken = login.data.token;

    const snap = await req('/dashboard/snapshot', { token: mdToken });
    assert.equal(snap.status, 200);
    assert.equal(snap.data.snapshot.totalShops, 10);
    assert.equal(snap.data.snapshot.totalAdmins, 10);
    assert.equal(snap.data.snapshot.totalEmployees, 64);
    assert.equal(snap.data.snapshot.activeEmployees, 61);
    assert.equal(snap.data.snapshot.totalAttendanceLogs, 420);
    assert.equal(snap.data.snapshot.totalTasks, 20);
    assert.equal(snap.data.snapshot.tasksDone, 7);
    assert.equal(snap.data.snapshot.tasksActive, 6);
    assert.equal(snap.data.snapshot.totalAnnouncements, 3);
    assert.equal(snap.data.snapshot.totalAuditLogs >= 35, true);
  });

  await test('Shop 05 Admin login succeeds; cross-shop login into SHOP-02 blocked (403)', async () => {
    const bad = await req('/auth/login', {
      method: 'POST',
      body: {
        email: 'admin05@apexgroup.com',
        password: 'password123',
        shopCode: 'SHOP-02',
        loginPortal: 'admin',
      },
    });
    assert.equal(bad.status, 403);

    const good05 = await req('/auth/login', {
      method: 'POST',
      body: {
        email: 'admin05@apexgroup.com',
        password: 'password123',
        shopCode: 'SHOP-05',
        loginPortal: 'admin',
      },
    });
    assert.equal(good05.status, 200);
    admin05Token = good05.data.token;

    const good02 = await req('/auth/login', {
      method: 'POST',
      body: {
        email: 'admin02@apexgroup.com',
        password: 'password123',
        shopCode: 'SHOP-02',
        loginPortal: 'admin',
      },
    });
    assert.equal(good02.status, 200);
    admin02Token = good02.data.token;
  });

  await test('Employee emp0501 login & self-access succeed (200)', async () => {
    const login = await req('/auth/login', {
      method: 'POST',
      body: {
        email: 'emp0501@apexgroup.com',
        password: 'password123',
        shopCode: 'SHOP-05',
        loginPortal: 'worker',
      },
    });
    assert.equal(login.status, 200);
    emp0501Token = login.data.token;

    const meEmp = await req('/employees/user-emp-05-01', { token: emp0501Token });
    assert.equal(meEmp.status, 200);
    assert.equal(meEmp.data.employee.employeeId, 'EMP-0501');
  });

  await test('Shop 05 Admin can edit SHOP-05 employee & fix SHOP-05 mispunch (200)', async () => {
    const empEdit = await req('/employees/user-emp-05-01', {
      method: 'PATCH',
      token: admin05Token,
      body: { phone: '+91 98050 11111', salary: 35000 },
    });
    assert.equal(empEdit.status, 200);
    assert.equal(empEdit.data.employee.salary, 35000);

    const attList = await req('/attendance', { token: admin05Token });
    assert.equal(attList.status, 200);
    const firstAtt = attList.data.attendances[0];
    const fix = await req(`/attendance/${firstAtt.id}`, {
      method: 'PATCH',
      token: admin05Token,
      body: { checkIn: '09:15', checkOut: '18:30', status: 'Present', notes: 'Fixed by Rohan' },
    });
    assert.equal(fix.status, 200);
    assert.equal(fix.data.attendance.markedBy, 'user-admin-05');
  });

  await test('Shop 05 Admin blocked (403) from SHOP-02 employee/mispunch/request, Admins, & Org Excel', async () => {
    const crossEmp = await req('/employees/user-emp-02-01', {
      method: 'PATCH',
      token: admin05Token,
      body: { phone: '000' },
    });
    assert.equal(crossEmp.status, 403);

    const crossList = await req('/employees?shop=SHOP-02', { token: admin05Token });
    assert.equal(crossList.status, 403);

    const adminList = await req('/admins', { token: admin05Token });
    assert.equal(adminList.status, 403);

    const orgRep = await req('/reports/org', { token: admin05Token });
    assert.equal(orgRep.status, 403);

    const orgXlsx = await req('/reports/org/excel', { token: admin05Token });
    assert.equal(orgXlsx.status, 403);

    const crossXlsx = await req('/reports/shop/SHOP-02/excel', { token: admin05Token });
    assert.equal(crossXlsx.status, 403);
  });

  await test('Employee submits Mispunch request (201), blocked from direct edit (403), Admin approves & auto-updates Attendance', async () => {
    const attRes = await req('/attendance', { token: emp0501Token });
    const targetAtt = attRes.data.attendances[0];

    const directEdit = await req(`/attendance/${targetAtt.id}`, {
      method: 'PATCH',
      token: emp0501Token,
      body: { checkOut: '19:00' },
    });
    assert.equal(directEdit.status, 403);

    const submitReq = await req('/requests', {
      method: 'POST',
      token: emp0501Token,
      body: {
        requestType: 'Mispunch',
        requestedDate: targetAtt.date,
        proposedCheckIn: '09:05',
        proposedCheckOut: '18:45',
        reason: 'Missed biometric scan',
      },
    });
    assert.equal(submitReq.status, 201);
    const reqId = submitReq.data.request.id;

    // Cross-shop admin (SHOP-02) cannot approve SHOP-05 request
    const crossApprove = await req(`/requests/${reqId}`, {
      method: 'PATCH',
      token: admin02Token,
      body: { status: 'Approved' },
    });
    assert.equal(crossApprove.status, 403);

    // SHOP-05 admin edits & approves -> auto-updates Attendance
    const approve = await req(`/requests/${reqId}`, {
      method: 'PATCH',
      token: admin05Token,
      body: {
        proposedCheckOut: '18:40',
        adminRemarks: 'Verified with CCTV',
        status: 'Approved',
      },
    });
    assert.equal(approve.status, 200);
    assert.equal(approve.data.request.status, 'Approved');

    const attAfter = await req(`/attendance?date=${targetAtt.date}`, { token: emp0501Token });
    const updatedAtt = attAfter.data.attendances.find((a) => a.id === targetAtt.id);
    assert.equal(updatedAtt.checkOut, '18:40');
  });

  await test('Unique { employee, date } attendance creation returns 409 Conflict', async () => {
    const attRes = await req('/attendance', { token: admin05Token });
    const existing = attRes.data.attendances[0];
    const dup = await req('/attendance', {
      method: 'POST',
      token: admin05Token,
      body: { employee: existing.employee, date: existing.date, status: 'Present' },
    });
    assert.equal(dup.status, 409);
  });

  await test('Owner (MD) partial unique Admin constraint (409), Admin password reset revokes JWT (401), & worker transfer', async () => {
    const dupAdm = await req('/admins', {
      method: 'POST',
      token: mdToken,
      body: { fullName: 'Extra Admin', email: 'extra@apexgroup.com', assignedShop: 'SHOP-05' },
    });
    assert.equal(dupAdm.status, 409);

    const resetPwd = await req('/admins/user-admin-02', {
      method: 'PATCH',
      token: mdToken,
      body: { newPassword: 'newpassword123' },
    });
    assert.equal(resetPwd.status, 200);

    // Old admin02Token must now be rejected due to passwordChangedAt revocation
    const revoked = await req('/employees', { token: admin02Token });
    assert.equal(revoked.status, 401);

    // Transfer worker from SHOP-05 to SHOP-01
    const transfer = await req('/employees/user-emp-05-02/transfer', {
      method: 'POST',
      token: mdToken,
      body: { targetShop: 'SHOP-01', reason: 'Branch coverage' },
    });
    assert.equal(transfer.status, 200);
    assert.equal(transfer.data.employee.assignedShop, 'SHOP-01');
    assert.equal(transfer.data.employee.reportingAdmin, 'user-admin-01');
  });

  await test('Task CRUD/RBAC & Excel (.xlsx) exports generate valid multi-sheet workbooks', async () => {
    const createdTask = await req('/tasks', {
      method: 'POST',
      token: admin05Token,
      body: { title: 'Verify register', assignedTo: 'user-emp-05-01', priority: 'High' },
    });
    assert.equal(createdTask.status, 201);
    assert.equal(createdTask.data.task.shop, 'SHOP-05');

    // Employee updates own task to Completed -> auto-stamps completedAt
    const empDone = await req(`/tasks/${createdTask.data.task.id}`, {
      method: 'PATCH',
      token: emp0501Token,
      body: { status: 'Completed', progressNotes: 'Done' },
    });
    assert.equal(empDone.status, 200);
    assert.ok(empDone.data.task.completedAt);

    // Employee cannot delete task (403)
    const empDel = await req(`/tasks/${createdTask.data.task.id}`, {
      method: 'DELETE',
      token: emp0501Token,
    });
    assert.equal(empDel.status, 403);

    // Org Excel (4 sheets)
    const orgXlsxRes = await req('/reports/org/excel', { token: mdToken });
    assert.equal(orgXlsxRes.status, 200);
    const orgWb = new ExcelJS.Workbook();
    await orgWb.xlsx.load(orgXlsxRes.data);
    assert.equal(orgWb.worksheets.length, 4);

    // Shop Excel (3 sheets)
    const shopXlsxRes = await req('/reports/shop/SHOP-05/excel', { token: admin05Token });
    assert.equal(shopXlsxRes.status, 200);
    const shopWb = new ExcelJS.Workbook();
    await shopWb.xlsx.load(shopXlsxRes.data);
    assert.equal(shopWb.worksheets.length, 3);
  });

  await test('Employee Code + PIN login (EMP-0501), Org Hierarchy Tree, & Payroll RBAC', async () => {
    const pinLogin = await req('/auth/login', {
      method: 'POST',
      body: {
        identifier: 'EMP-0501',
        pin: '1234',
        shopCode: 'SHOP-05',
        loginPortal: 'worker',
      },
    });
    assert.equal(pinLogin.status, 200);
    assert.equal(pinLogin.data.user.employeeId, 'EMP-0501');

    const tree = await req('/org/hierarchy', { token: mdToken });
    assert.equal(tree.status, 200);
    assert.equal(tree.data.shops.length, 10);

    const adminTreeDenied = await req('/org/hierarchy', { token: admin05Token });
    assert.equal(adminTreeDenied.status, 403);

    const workerPay = await req('/payroll', { token: emp0501Token });
    assert.equal(workerPay.status, 200);
    assert.equal(workerPay.data.count, 1);

    const crossPayDenied = await req('/payroll?shop=SHOP-02', { token: admin05Token });
    assert.equal(crossPayDenied.status, 403);
  });

  await test('Departments, Shifts, Recruitment Hire -> Onboarding, & Analytics RBAC', async () => {
    const depts = await req('/departments', { token: mdToken });
    assert.equal(depts.status, 200);
    assert.ok(depts.data.departments.length >= 6);

    const newDept = await req('/departments', {
      method: 'POST',
      token: admin05Token,
      body: { name: 'Visual Merchandising', budget: 150000 },
    });
    assert.equal(newDept.status, 201);
    assert.equal(newDept.data.department.shopCode, 'SHOP-05');

    const shifts = await req('/shifts', { token: emp0501Token });
    assert.equal(shifts.status, 200);
    assert.ok(shifts.data.shifts.length >= 4);
    assert.equal(shifts.data.assignments.length, 1);

    // Cross-shop shift assign blocked (403)
    const badAssign = await req('/shifts/assign', {
      method: 'POST',
      token: admin05Token,
      body: { employeeId: 'user-emp-02-01', shiftId: 'shift-mor' },
    });
    assert.equal(badAssign.status, 403);

    // Recruitment job + candidate + hire -> auto onboarding
    const jobRes = await req('/recruitment/jobs', {
      method: 'POST',
      token: admin05Token,
      body: { title: 'Cashier Trainee', department: 'Billing & POS', openingsCount: 1 },
    });
    assert.equal(jobRes.status, 201);
    const canRes = await req('/recruitment/candidates', {
      method: 'POST',
      token: admin05Token,
      body: {
        fullName: 'Vikram S',
        email: 'vikram.trainee@example.com',
        jobId: jobRes.data.job.id,
      },
    });
    assert.equal(canRes.status, 201);
    const hireRes = await req(`/recruitment/candidates/${canRes.data.candidate.id}/hire`, {
      method: 'POST',
      token: admin05Token,
      body: { salary: 24000 },
    });
    assert.equal(hireRes.status, 200);
    assert.equal(hireRes.data.candidate.stage, 'Hired');
    assert.ok(hireRes.data.onboarding.id);
    assert.ok(hireRes.data.createdEmployeeId);

    const toggleOnb = await req(`/onboarding/${hireRes.data.onboarding.id}`, {
      method: 'PATCH',
      token: admin05Token,
      body: { toggleItemId: 'chk-2' },
    });
    assert.equal(toggleOnb.status, 200);
    assert.ok(toggleOnb.data.onboarding.progressPct > 17);

    const analytics = await req('/analytics/overview', { token: mdToken });
    assert.equal(analytics.status, 200);
    assert.equal(analytics.data.trend.length, 7);
    assert.ok(analytics.data.departmentBreakdown.length > 0);
  });

  await test('Performance Reviews, Document Vault, & Role Permission Matrix RBAC', async () => {
    const empPerf = await req('/performance', { token: emp0501Token });
    assert.equal(empPerf.status, 200);
    assert.ok(empPerf.data.reviews.length >= 1);
    const ownReview = empPerf.data.reviews[0];

    // Employee blocked from setting managerRating
    const badPerf = await req(`/performance/${ownReview.id}`, {
      method: 'PATCH',
      token: emp0501Token,
      body: { managerRating: 5 },
    });
    assert.equal(badPerf.status, 403);

    const selfPerf = await req(`/performance/${ownReview.id}`, {
      method: 'PATCH',
      token: emp0501Token,
      body: { selfRating: 5, selfComments: 'Achieved monthly sales targets' },
    });
    assert.equal(selfPerf.status, 200);

    // Document creation by employee + verify by Admin 05
    const docCreate = await req('/documents', {
      method: 'POST',
      token: emp0501Token,
      body: { title: 'PAN Card Copy', category: 'ID Proof / KYC', fileName: 'pan-0501.pdf' },
    });
    assert.equal(docCreate.status, 201);
    assert.equal(docCreate.data.document.verificationStatus, 'Pending Review');

    const docVerify = await req(`/documents/${docCreate.data.document.id}`, {
      method: 'PATCH',
      token: admin05Token,
      body: { verificationStatus: 'Verified' },
    });
    assert.equal(docVerify.status, 200);
    assert.equal(docVerify.data.document.verificationStatus, 'Verified');

    // Admin cannot update role permissions (403); MD can (200)
    const adminPerm = await req('/permissions', {
      method: 'PATCH',
      token: admin05Token,
      body: { permissions: {} },
    });
    assert.equal(adminPerm.status, 403);

    const mdPerm = await req('/permissions', {
      method: 'PATCH',
      token: mdToken,
      body: {
        permissions: {
          worker: { documents: { upload: true } },
        },
      },
    });
    assert.equal(mdPerm.status, 200);
    assert.equal(mdPerm.data.permissions.md.employees.transfer, true);
  });

  await test('Employee Portal Summary, Leave Balances, Holidays, & Permission/WeekOff Requests', async () => {
    const summary = await req('/portal/summary', { token: emp0501Token });
    assert.equal(summary.status, 200);
    assert.equal(summary.data.leaveBalances.length, 4);
    assert.ok(summary.data.upcomingHolidays.length >= 1);

    const holidays = await req('/holidays', { token: emp0501Token });
    assert.equal(holidays.status, 200);
    assert.ok(holidays.data.holidays.length >= 5);

    // Submit Permission request and cancel it as own Pending request
    const permReq = await req('/requests', {
      method: 'POST',
      token: emp0501Token,
      body: {
        requestType: 'Permission',
        requestedDate: '2026-12-28',
        proposedCheckIn: '10:00',
        proposedCheckOut: '11:30',
        reason: 'Bank visit',
      },
    });
    assert.equal(permReq.status, 201);

    const cancelOwn = await req(`/requests/${permReq.data.request.id}`, {
      method: 'DELETE',
      token: emp0501Token,
    });
    assert.equal(cancelOwn.status, 200);

    // Submit & approve Week Off
    const woReq = await req('/requests', {
      method: 'POST',
      token: emp0501Token,
      body: { requestType: 'Week Off', requestedDate: '2026-12-29', reason: 'Weekly off swap' },
    });
    assert.equal(woReq.status, 201);
    const woApprove = await req(`/requests/${woReq.data.request.id}`, {
      method: 'PATCH',
      token: admin05Token,
      body: { status: 'Approved', adminRemarks: 'Approved week off' },
    });
    assert.equal(woApprove.status, 200);

    const forgot = await req('/auth/forgot-password', {
      method: 'POST',
      body: { identifier: 'EMP-0501', reason: 'Verify reset audit log' },
    });
    assert.equal(forgot.status, 200);
    assert.equal(forgot.data.ok, true);
  });

  await test('Real-time IST Work Start / End timestamps, duplicate guards (409), & duration calculation', async () => {
    // Use EMP-0101 (index 0 worker in SHOP-01, skipped on offset=0 in seed)
    const emp0101Login = await req('/auth/login', {
      method: 'POST',
      body: {
        email: 'emp0101@apexgroup.com',
        password: 'password123',
        shopCode: 'SHOP-01',
        loginPortal: 'worker',
      },
    });
    assert.equal(emp0101Login.status, 200);
    const tok = emp0101Login.data.token;

    const snapBefore = await req('/dashboard/snapshot', { token: tok });
    assert.equal(snapBefore.status, 200);
    assert.ok(snapBefore.data.serverTime);
    assert.equal(snapBefore.data.todayAttendance, null);

    // Invalid Check-out before Check-in -> 400
    const earlyOut = await req('/attendance/check-out', { method: 'POST', token: tok, body: {} });
    assert.equal(earlyOut.status, 400);

    const punchIn = await req('/attendance/check-in', { method: 'POST', token: tok, body: {} });
    assert.equal(punchIn.status, 201);
    assert.ok(punchIn.data.serverTime);
    assert.ok(punchIn.data.attendance.checkInTimestamp);
    assert.match(punchIn.data.attendance.checkInDisplay, /^\d{2}:\d{2}:\d{2} (AM|PM)$/);

    // Duplicate Check-in -> 409
    const dupIn = await req('/attendance/check-in', { method: 'POST', token: tok, body: {} });
    assert.equal(dupIn.status, 409);

    const punchOut = await req('/attendance/check-out', { method: 'POST', token: tok, body: {} });
    assert.equal(punchOut.status, 200);
    assert.ok(punchOut.data.attendance.checkOutTimestamp);
    assert.match(punchOut.data.attendance.checkOutDisplay, /^\d{2}:\d{2}:\d{2} (AM|PM)$/);
    assert.equal(typeof punchOut.data.attendance.workedSeconds, 'number');
    assert.equal(typeof punchOut.data.attendance.approvedBreakMinutes, 'number');
    assert.equal(typeof punchOut.data.attendance.remainingMinutes, 'number');

    // Duplicate Check-out -> 409
    const dupOut = await req('/attendance/check-out', { method: 'POST', token: tok, body: {} });
    assert.equal(dupOut.status, 409);
  });

  console.log(`\nALL ${passed} AUTOMATED CHECKS PASSED!`);
} finally {
  server.close();
  // Restore clean seed DB
  await resetDb();
}
