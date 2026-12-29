import { computeHours, getLocalDateString } from './helpers.js';

export function buildDefaultRolePermissions() {
  return {
    md: {
      employees: { view: true, create: true, edit: true, delete: true, transfer: true, scope: 'all' },
      departments: { view: true, create: true, edit: true, delete: true, scope: 'all' },
      attendance: { view: true, mark: true, fix: true, scope: 'all' },
      leaveRequests: { view: true, submit: true, approve: true, scope: 'all' },
      payroll: { view: true, manage: true, export: true, scope: 'all' },
      recruitment: { view: true, create: true, manage: true, hire: true, scope: 'all' },
      onboarding: { view: true, create: true, update: true, scope: 'all' },
      shifts: { view: true, create: true, assign: true, scope: 'all' },
      performance: { view: true, create: true, review: true, scope: 'all' },
      announcements: { view: true, create: true, deactivate: true, scope: 'all' },
      reports: { view: true, exportOrg: true, exportShop: true, scope: 'all' },
      documents: { view: true, upload: true, verify: true, delete: true, scope: 'all' },
      permissions: { view: true, manage: true, scope: 'all' },
    },
    admin: {
      employees: { view: true, create: true, edit: true, delete: false, transfer: false, scope: 'own_shop' },
      departments: { view: true, create: true, edit: true, delete: false, scope: 'own_shop' },
      attendance: { view: true, mark: true, fix: true, scope: 'own_shop' },
      leaveRequests: { view: true, submit: true, approve: true, scope: 'own_shop' },
      payroll: { view: true, manage: false, export: true, scope: 'own_shop' },
      recruitment: { view: true, create: true, manage: true, hire: true, scope: 'own_shop' },
      onboarding: { view: true, create: true, update: true, scope: 'own_shop' },
      shifts: { view: true, create: true, assign: true, scope: 'own_shop' },
      performance: { view: true, create: true, review: true, scope: 'own_shop' },
      announcements: { view: true, create: true, deactivate: true, scope: 'own_shop' },
      reports: { view: true, exportOrg: false, exportShop: true, scope: 'own_shop' },
      documents: { view: true, upload: true, verify: true, delete: false, scope: 'own_shop' },
      permissions: { view: true, manage: false, scope: 'own_shop' },
    },
    worker: {
      employees: { view: false, create: false, edit: false, delete: false, transfer: false, scope: 'self' },
      departments: { view: true, create: false, edit: false, delete: false, scope: 'self_shop' },
      attendance: { view: true, mark: true, fix: false, scope: 'self' },
      leaveRequests: { view: true, submit: true, approve: false, scope: 'self' },
      payroll: { view: true, manage: false, export: true, scope: 'self' },
      recruitment: { view: false, create: false, manage: false, hire: false, scope: 'none' },
      onboarding: { view: true, create: false, update: false, scope: 'self' },
      shifts: { view: true, create: false, assign: false, scope: 'self' },
      performance: { view: true, create: false, review: true, scope: 'self' },
      announcements: { view: true, create: false, deactivate: false, scope: 'self_shop' },
      reports: { view: false, exportOrg: false, exportShop: false, scope: 'none' },
      documents: { view: true, upload: true, verify: false, delete: false, scope: 'self' },
      permissions: { view: false, manage: false, scope: 'none' },
    },
  };
}

export function ensureHrModules(db) {
  const nowIso = new Date().toISOString();
  const todayStr = getLocalDateString(0);
  const nextWeekStr = getLocalDateString(7);
  const prevMonthStr = getLocalDateString(-25);

  if (!Array.isArray(db.departments)) {
    const md = db.users.find((u) => u.role === 'md');
    const adm01 = db.users.find((u) => u.employeeId === 'ADM-01');
    const adm05 = db.users.find((u) => u.employeeId === 'ADM-05');
    const adm03 = db.users.find((u) => u.employeeId === 'ADM-03');
    db.departments = [
      {
        id: 'dept-01',
        code: 'DEPT-01',
        name: 'Executive Leadership',
        shopCode: null,
        headId: md?.id || 'user-md-01',
        headName: md?.fullName || 'Rajesh Malhotra',
        budget: 450000,
        status: 'Active',
        description: 'Corporate governance, multi-branch P&L, and organization policy.',
        createdAt: nowIso,
      },
      {
        id: 'dept-02',
        code: 'DEPT-02',
        name: 'Branch Management',
        shopCode: null,
        headId: adm01?.id || 'user-admin-01',
        headName: adm01?.fullName || 'Aarav Mehta',
        budget: 900000,
        status: 'Active',
        description: 'HR Managers & Shop Admins overseeing daily store operations and attendance.',
        createdAt: nowIso,
      },
      {
        id: 'dept-03',
        code: 'DEPT-03',
        name: 'Sales & Floor',
        shopCode: null,
        headId: adm05?.id || 'user-admin-05',
        headName: adm05?.fullName || 'Rohan Kulkarni',
        budget: 1450000,
        status: 'Active',
        description: 'Customer-facing retail associates, visual merchandisers, and senior floor staff.',
        createdAt: nowIso,
      },
      {
        id: 'dept-04',
        code: 'DEPT-04',
        name: 'Inventory & Logistics',
        shopCode: null,
        headId: adm03?.id || 'user-admin-03',
        headName: adm03?.fullName || 'Daniel Brooks',
        budget: 620000,
        status: 'Active',
        description: 'Stock reconciliation, inbound shipments, warehouse transfers, and audit.',
        createdAt: nowIso,
      },
      {
        id: 'dept-05',
        code: 'DEPT-05',
        name: 'Billing & POS',
        shopCode: 'SHOP-05',
        headId: adm05?.id || 'user-admin-05',
        headName: adm05?.fullName || 'Rohan Kulkarni',
        budget: 380000,
        status: 'Active',
        description: 'Point-of-sale cashiers, UPI reconciliation, and invoice compliance.',
        createdAt: nowIso,
      },
      {
        id: 'dept-06',
        code: 'DEPT-06',
        name: 'Customer Experience',
        shopCode: null,
        headId: adm01?.id || 'user-admin-01',
        headName: adm01?.fullName || 'Aarav Mehta',
        budget: 310000,
        status: 'Active',
        description: 'Returns desk, loyalty support, and VIP client concierge.',
        createdAt: nowIso,
      },
    ];
  }

  if (!Array.isArray(db.shifts)) {
    db.shifts = [
      {
        id: 'shift-mor',
        code: 'SHF-MOR',
        name: 'Morning Opening Shift',
        startTime: '09:00',
        endTime: '18:00',
        graceMinutes: 15,
        breakMinutes: 45,
        shopCode: null,
        color: '#10b981',
        status: 'Active',
      },
      {
        id: 'shift-day',
        code: 'SHF-DAY',
        name: 'General Retail Shift',
        startTime: '10:00',
        endTime: '19:00',
        graceMinutes: 15,
        breakMinutes: 45,
        shopCode: null,
        color: '#3b82f6',
        status: 'Active',
      },
      {
        id: 'shift-eve',
        code: 'SHF-EVE',
        name: 'Evening Closing Shift',
        startTime: '13:00',
        endTime: '22:00',
        graceMinutes: 15,
        breakMinutes: 45,
        shopCode: null,
        color: '#8b5cf6',
        status: 'Active',
      },
      {
        id: 'shift-wkd',
        code: 'SHF-WKD',
        name: 'Peak Weekend Shift',
        startTime: '10:30',
        endTime: '20:00',
        graceMinutes: 10,
        breakMinutes: 60,
        shopCode: 'SHOP-05',
        color: '#f59e0b',
        status: 'Active',
      },
    ];
  }

  if (!Array.isArray(db.shiftAssignments)) {
    const workers = db.users.filter((u) => u.role === 'worker');
    const shiftIds = ['shift-mor', 'shift-day', 'shift-eve'];
    db.shiftAssignments = workers.map((w, idx) => ({
      id: `sa-${w.id}`,
      employeeId: w.id,
      employeeCode: w.employeeId,
      employeeName: w.fullName,
      shopCode: w.assignedShop,
      shiftId: shiftIds[idx % shiftIds.length],
      effectiveFrom: prevMonthStr,
      days: idx % 3 === 2 ? 'Tue–Sun' : 'Mon–Sat',
      assignedBy: w.reportingAdmin || 'user-md-01',
      updatedAt: nowIso,
    }));
  }

  if (!Array.isArray(db.jobPostings)) {
    db.jobPostings = [
      {
        id: 'job-0001',
        jobCode: 'JOB-0001',
        title: 'Senior Retail Floor Supervisor',
        department: 'Sales & Floor',
        shopCode: 'SHOP-05',
        employmentType: 'Full-Time',
        salaryRange: '₹35,000 – ₹45,000 / mo',
        openingsCount: 2,
        status: 'Open',
        description: 'Lead floor sales targets, handle opening/closing checklists, and coach associates.',
        postedBy: 'Rohan Kulkarni',
        createdAt: prevMonthStr,
      },
      {
        id: 'job-0002',
        jobCode: 'JOB-0002',
        title: 'POS Billing & Cashier Specialist',
        department: 'Billing & POS',
        shopCode: 'SHOP-01',
        employmentType: 'Full-Time',
        salaryRange: '₹24,000 – ₹30,000 / mo',
        openingsCount: 2,
        status: 'Open',
        description: 'Operate flagship POS terminals, process returns, and reconcile daily tender.',
        postedBy: 'Aarav Mehta',
        createdAt: prevMonthStr,
      },
      {
        id: 'job-0003',
        jobCode: 'JOB-0003',
        title: 'Inventory & Stock Controller',
        department: 'Inventory & Logistics',
        shopCode: 'SHOP-03',
        employmentType: 'Full-Time',
        salaryRange: '₹28,000 – ₹34,000 / mo',
        openingsCount: 1,
        status: 'Open',
        description: 'Barcode audit, inter-branch stock transfers, and shrinkage control.',
        postedBy: 'Daniel Brooks',
        createdAt: getLocalDateString(-12),
      },
      {
        id: 'job-0004',
        jobCode: 'JOB-0004',
        title: 'Weekend Sales Associate',
        department: 'Customer Experience',
        shopCode: 'SHOP-05',
        employmentType: 'Part-Time',
        salaryRange: '₹18,000 – ₹22,000 / mo',
        openingsCount: 3,
        status: 'Open',
        description: 'Assist weekend shoppers at Eastgate Junction with product guidance.',
        postedBy: 'Rohan Kulkarni',
        createdAt: getLocalDateString(-6),
      },
      {
        id: 'job-0005',
        jobCode: 'JOB-0005',
        title: 'Regional HR Operations Coordinator',
        department: 'Branch Management',
        shopCode: 'SHOP-02',
        employmentType: 'Full-Time',
        salaryRange: '₹40,000 – ₹52,000 / mo',
        openingsCount: 1,
        status: 'Paused',
        description: 'Coordinate onboarding, shift compliance, and monthly payroll verification.',
        postedBy: 'Rajesh Malhotra',
        createdAt: prevMonthStr,
      },
    ];
  }

  if (!Array.isArray(db.candidates)) {
    db.candidates = [
      {
        id: 'can-0001',
        candidateCode: 'CAN-0001',
        fullName: 'Ananya Deshmukh',
        email: 'ananya.d@example.com',
        phone: '+91 98451 11220',
        jobId: 'job-0001',
        jobTitle: 'Senior Retail Floor Supervisor',
        shopCode: 'SHOP-05',
        department: 'Sales & Floor',
        stage: 'Interview',
        interviewDate: getLocalDateString(2),
        interviewer: 'Rohan Kulkarni',
        rating: 4,
        experienceYears: 4,
        notes: 'Strong retail team leadership background at Hyderabad flagship.',
        hiredUserId: null,
        createdAt: getLocalDateString(-8),
      },
      {
        id: 'can-0002',
        candidateCode: 'CAN-0002',
        fullName: 'Praveen Kumar S',
        email: 'praveen.ks@example.com',
        phone: '+91 98409 33412',
        jobId: 'job-0002',
        jobTitle: 'POS Billing & Cashier Specialist',
        shopCode: 'SHOP-01',
        department: 'Billing & POS',
        stage: 'Offer',
        interviewDate: getLocalDateString(-1),
        interviewer: 'Aarav Mehta',
        rating: 5,
        experienceYears: 3,
        notes: 'Zero-error POS test score; offer letter sent for approval.',
        hiredUserId: null,
        createdAt: getLocalDateString(-10),
      },
      {
        id: 'can-0003',
        candidateCode: 'CAN-0003',
        fullName: 'Divya Krishnan',
        email: 'divya.krishnan@example.com',
        phone: '+91 97412 88901',
        jobId: 'job-0003',
        jobTitle: 'Inventory & Stock Controller',
        shopCode: 'SHOP-03',
        department: 'Inventory & Logistics',
        stage: 'Screening',
        interviewDate: getLocalDateString(4),
        interviewer: 'Daniel Brooks',
        rating: 4,
        experienceYears: 2,
        notes: 'Familiar with ERP cycle counts and barcode scanners.',
        hiredUserId: null,
        createdAt: getLocalDateString(-5),
      },
      {
        id: 'can-0004',
        candidateCode: 'CAN-0004',
        fullName: 'Suresh Babu',
        email: 'suresh.babu@example.com',
        phone: '+91 98855 44120',
        jobId: 'job-0004',
        jobTitle: 'Weekend Sales Associate',
        shopCode: 'SHOP-05',
        department: 'Customer Experience',
        stage: 'Applied',
        interviewDate: '',
        interviewer: 'Rohan Kulkarni',
        rating: 3,
        experienceYears: 1,
        notes: 'Walk-in applicant; fluent in Telugu, Tamil, and English.',
        hiredUserId: null,
        createdAt: getLocalDateString(-2),
      },
      {
        id: 'can-0005',
        candidateCode: 'CAN-0005',
        fullName: 'Meenakshi Sundaram',
        email: 'meenakshi.s@example.com',
        phone: '+91 98401 77621',
        jobId: 'job-0001',
        jobTitle: 'Senior Retail Floor Supervisor',
        shopCode: 'SHOP-05',
        department: 'Sales & Floor',
        stage: 'Hired',
        interviewDate: getLocalDateString(-9),
        interviewer: 'Rohan Kulkarni',
        rating: 5,
        experienceYears: 5,
        notes: 'Accepted offer; onboarding checklist active.',
        hiredUserId: null,
        createdAt: getLocalDateString(-14),
      },
      {
        id: 'can-0006',
        candidateCode: 'CAN-0006',
        fullName: 'Rakesh Varma',
        email: 'rakesh.varma@example.com',
        phone: '+91 99123 66110',
        jobId: 'job-0005',
        jobTitle: 'Regional HR Operations Coordinator',
        shopCode: 'SHOP-02',
        department: 'Branch Management',
        stage: 'Rejected',
        interviewDate: getLocalDateString(-11),
        interviewer: 'Priya Nair',
        rating: 2,
        experienceYears: 1,
        notes: 'Lacked multi-shop payroll statutory compliance experience.',
        hiredUserId: null,
        createdAt: getLocalDateString(-16),
      },
    ];
  }

  if (!Array.isArray(db.onboardingRecords)) {
    const checklistTemplate = (doneCount) => {
      const items = [
        { id: 'chk-1', title: 'Signed Offer Letter & Policy Acknowledgment', category: 'HR' },
        { id: 'chk-2', title: 'Aadhaar / PAN KYC Document Verification', category: 'Compliance' },
        { id: 'chk-3', title: 'Bank Account & Salary Payroll Setup', category: 'Payroll' },
        { id: 'chk-4', title: 'Store Uniform, Locker & Access Badge Issued', category: 'Facilities' },
        { id: 'chk-5', title: 'POS Billing & Geofence Punch-In Orientation', category: 'Training' },
        { id: 'chk-6', title: 'Assigned Shift Schedule & Buddy Handover', category: 'Operations' },
      ];
      return items.map((it, idx) => ({ ...it, completed: idx < doneCount }));
    };

    const emp0501 = db.users.find((u) => u.employeeId === 'EMP-0501');
    const emp0502 = db.users.find((u) => u.employeeId === 'EMP-0502');
    const emp0101 = db.users.find((u) => u.employeeId === 'EMP-0101');
    const emp0201 = db.users.find((u) => u.employeeId === 'EMP-0201');

    const recordsSeed = [
      {
        id: 'onb-0001',
        onboardingCode: 'ONB-0001',
        employeeId: null,
        candidateId: 'can-0005',
        fullName: 'Meenakshi Sundaram',
        email: 'meenakshi.s@example.com',
        shopCode: 'SHOP-05',
        department: 'Sales & Floor',
        jobTitle: 'Senior Retail Floor Supervisor',
        startDate: getLocalDateString(3),
        mentorName: 'Rohan Kulkarni',
        checklist: checklistTemplate(4),
      },
      {
        id: 'onb-0002',
        onboardingCode: 'ONB-0002',
        employeeId: emp0501?.id || 'user-emp-05-01',
        candidateId: null,
        fullName: emp0501?.fullName || 'Madhan Subramanian',
        email: emp0501?.email || 'emp0501@apexgroup.com',
        shopCode: 'SHOP-05',
        department: emp0501?.department || 'Sales & Floor',
        jobTitle: emp0501?.jobTitle || 'Senior Retail Associate',
        startDate: prevMonthStr,
        mentorName: 'Rohan Kulkarni',
        checklist: checklistTemplate(6),
      },
      {
        id: 'onb-0003',
        onboardingCode: 'ONB-0003',
        employeeId: emp0502?.id || 'user-emp-05-02',
        candidateId: null,
        fullName: emp0502?.fullName || 'Floor Associate',
        email: emp0502?.email || 'emp0502@apexgroup.com',
        shopCode: 'SHOP-05',
        department: emp0502?.department || 'Sales & Floor',
        jobTitle: emp0502?.jobTitle || 'Retail Associate',
        startDate: getLocalDateString(-5),
        mentorName: 'Rohan Kulkarni',
        checklist: checklistTemplate(3),
      },
      {
        id: 'onb-0004',
        onboardingCode: 'ONB-0004',
        employeeId: emp0101?.id || 'user-emp-01-01',
        candidateId: null,
        fullName: emp0101?.fullName || 'Flagship Associate',
        email: emp0101?.email || 'emp0101@apexgroup.com',
        shopCode: 'SHOP-01',
        department: emp0101?.department || 'Sales & Floor',
        jobTitle: emp0101?.jobTitle || 'Senior Retail Associate',
        startDate: prevMonthStr,
        mentorName: 'Aarav Mehta',
        checklist: checklistTemplate(5),
      },
      {
        id: 'onb-0005',
        onboardingCode: 'ONB-0005',
        employeeId: emp0201?.id || 'user-emp-02-01',
        candidateId: null,
        fullName: emp0201?.fullName || 'Westside Associate',
        email: emp0201?.email || 'emp0201@apexgroup.com',
        shopCode: 'SHOP-02',
        department: emp0201?.department || 'Sales & Floor',
        jobTitle: emp0201?.jobTitle || 'Senior Retail Associate',
        startDate: prevMonthStr,
        mentorName: 'Priya Nair',
        checklist: checklistTemplate(6),
      },
    ];

    db.onboardingRecords = recordsSeed.map((rec) => {
      const done = rec.checklist.filter((c) => c.completed).length;
      const progressPct = Math.round((done / rec.checklist.length) * 100);
      return {
        ...rec,
        progressPct,
        status: progressPct === 100 ? 'Completed' : progressPct > 0 ? 'In Progress' : 'Not Started',
        updatedAt: nowIso,
      };
    });
  }

  if (!Array.isArray(db.performanceReviews)) {
    const sampleWorkers = [
      'EMP-0501',
      'EMP-0502',
      'EMP-0503',
      'EMP-0101',
      'EMP-0102',
      'EMP-0201',
      'EMP-0301',
      'EMP-0401',
    ]
      .map((code) => db.users.find((u) => u.employeeId === code))
      .filter(Boolean);

    db.performanceReviews = sampleWorkers.map((w, idx) => {
      const workerAtts = db.attendances.filter((a) => a.employee === w.id);
      const presentCnt = workerAtts.filter((a) => a.status === 'Present' || a.status === 'Late').length;
      const attRate = workerAtts.length > 0 ? Math.round((presentCnt / workerAtts.length) * 100) : 92;
      const wTasks = db.tasks.filter((t) => t.assignedTo === w.id);
      const doneTasks = wTasks.filter((t) => t.status === 'Completed').length;
      const taskRate = wTasks.length > 0 ? Math.round((doneTasks / wTasks.length) * 100) : 85;
      const avgHours =
        workerAtts.length > 0
          ? Number(
              (
                workerAtts.reduce((acc, a) => acc + computeHours(a.checkIn, a.checkOut), 0) /
                workerAtts.length
              ).toFixed(1)
            )
          : 8.5;

      const statuses = ['Finalized', 'Reviewed', 'Self-Submitted', 'Draft'];
      const status = statuses[idx % statuses.length];
      return {
        id: `perf-${String(idx + 1).padStart(4, '0')}`,
        reviewCode: `PRF-${String(idx + 1).padStart(4, '0')}`,
        employeeId: w.id,
        employeeCode: w.employeeId,
        employeeName: w.fullName,
        shopCode: w.assignedShop,
        department: w.department,
        cycle: 'Q4 2026',
        kpiSummary: {
          attendanceScore: attRate,
          taskCompletionScore: taskRate,
          avgDailyHours: avgHours,
        },
        goals: [
          'Maintain >= 95% punctual shift attendance',
          'Complete assigned daily stock & customer tasks on schedule',
          'Zero POS reconciliation discrepancies',
        ],
        selfRating: status === 'Draft' ? 0 : 4 + (idx % 2),
        selfComments:
          status === 'Draft'
            ? ''
            : 'Consistently handled floor operations and supported weekend rush shifts.',
        managerRating: status === 'Reviewed' || status === 'Finalized' ? 4 + (idx % 2) : 0,
        managerFeedback:
          status === 'Reviewed' || status === 'Finalized'
            ? 'Reliable branch contributor with strong customer handling and punctual check-ins.'
            : '',
        reviewerName:
          db.users.find((u) => u.id === w.reportingAdmin)?.fullName || 'Branch HR Manager',
        status,
        updatedAt: nowIso,
      };
    });
  }

  if (!Array.isArray(db.documents)) {
    const emp0501 = db.users.find((u) => u.employeeId === 'EMP-0501');
    const emp0502 = db.users.find((u) => u.employeeId === 'EMP-0502');
    const emp0101 = db.users.find((u) => u.employeeId === 'EMP-0101');
    const md = db.users.find((u) => u.role === 'md');

    db.documents = [
      {
        id: 'doc-0001',
        docCode: 'DOC-0001',
        title: 'Unique HRMS Employee Handbook & Attendance Policy 2026',
        category: 'Policy Handbook',
        ownerUserId: md?.id || 'user-md-01',
        ownerName: 'Organization-Wide Policy',
        shopCode: null,
        fileName: 'unique-employee-handbook-2026.pdf',
        fileType: 'application/pdf',
        fileSizeKb: 420,
        fileUrl: '',
        notes: 'Standard working hours, leave policy, geofence guidelines, and POS compliance.',
        verificationStatus: 'Verified',
        verifiedBy: md?.fullName || 'Rajesh Malhotra',
        expiryDate: '',
        uploadedAt: prevMonthStr,
      },
      {
        id: 'doc-0002',
        docCode: 'DOC-0002',
        title: 'KYC Identity Proof — Madhan Subramanian',
        category: 'ID Proof / KYC',
        ownerUserId: emp0501?.id || 'user-emp-05-01',
        ownerName: emp0501?.fullName || 'Madhan Subramanian',
        shopCode: 'SHOP-05',
        fileName: 'madhan-kyc-verified.pdf',
        fileType: 'application/pdf',
        fileSizeKb: 215,
        fileUrl: '',
        notes: 'Verified Aadhaar & PAN copy on file.',
        verificationStatus: 'Verified',
        verifiedBy: 'Rohan Kulkarni',
        expiryDate: '',
        uploadedAt: prevMonthStr,
      },
      {
        id: 'doc-0003',
        docCode: 'DOC-0003',
        title: 'Employment Offer & Appointment Letter — EMP-0501',
        category: 'Offer Letter',
        ownerUserId: emp0501?.id || 'user-emp-05-01',
        ownerName: emp0501?.fullName || 'Madhan Subramanian',
        shopCode: 'SHOP-05',
        fileName: 'offer-letter-emp-0501.pdf',
        fileType: 'application/pdf',
        fileSizeKb: 185,
        fileUrl: '',
        notes: 'Signed appointment letter for Eastgate Junction.',
        verificationStatus: 'Verified',
        verifiedBy: 'Rohan Kulkarni',
        expiryDate: '',
        uploadedAt: prevMonthStr,
      },
      {
        id: 'doc-0004',
        docCode: 'DOC-0004',
        title: 'Bank Passbook / IFSC Verification — EMP-0502',
        category: 'Bank & Payroll',
        ownerUserId: emp0502?.id || 'user-emp-05-02',
        ownerName: emp0502?.fullName || 'Floor Associate',
        shopCode: 'SHOP-05',
        fileName: 'bank-proof-emp-0502.png',
        fileType: 'image/png',
        fileSizeKb: 310,
        fileUrl: '',
        notes: 'Awaiting HR Manager verification for salary direct deposit.',
        verificationStatus: 'Pending Review',
        verifiedBy: '',
        expiryDate: '',
        uploadedAt: todayStr,
      },
      {
        id: 'doc-0005',
        docCode: 'DOC-0005',
        title: 'POS Security & Fire Safety Training Certificate — EMP-0101',
        category: 'Training',
        ownerUserId: emp0101?.id || 'user-emp-01-01',
        ownerName: emp0101?.fullName || 'Flagship Associate',
        shopCode: 'SHOP-01',
        fileName: 'safety-cert-emp-0101.pdf',
        fileType: 'application/pdf',
        fileSizeKb: 265,
        fileUrl: '',
        notes: 'Annual retail store safety certification.',
        verificationStatus: 'Verified',
        verifiedBy: 'Aarav Mehta',
        expiryDate: nextWeekStr,
        uploadedAt: getLocalDateString(-10),
      },
    ];
  }

  if (!db.rolePermissions) {
    db.rolePermissions = buildDefaultRolePermissions();
  }

  if (!Array.isArray(db.holidays)) {
    const year = new Date().getFullYear();
    db.holidays = [
      {
        id: 'hol-01',
        date: `${year}-01-26`,
        name: 'Republic Day',
        type: 'National Holiday',
        shopCode: null,
        description: 'All retail branches closed for Republic Day.',
      },
      {
        id: 'hol-02',
        date: `${year}-05-01`,
        name: 'May Day / Labour Day',
        type: 'Public Holiday',
        shopCode: null,
        description: 'Organization-wide holiday for all staff.',
      },
      {
        id: 'hol-03',
        date: `${year}-08-15`,
        name: 'Independence Day',
        type: 'National Holiday',
        shopCode: null,
        description: 'National holiday across all 10 branches.',
      },
      {
        id: 'hol-04',
        date: `${year}-10-02`,
        name: 'Gandhi Jayanti',
        type: 'National Holiday',
        shopCode: null,
        description: 'National observance holiday.',
      },
      {
        id: 'hol-05',
        date: getLocalDateString(6),
        name: 'New Year & Inventory Closing Holiday',
        type: 'Company Holiday',
        shopCode: null,
        description: 'Paid company holiday following annual inventory audit.',
      },
      {
        id: 'hol-06',
        date: getLocalDateString(20),
        name: 'Pongal / Harvest Festival',
        type: 'Regional Holiday',
        shopCode: null,
        description: 'Paid festival holiday for retail & operations teams.',
      },
    ];
  }

  if (!Array.isArray(db.notifications)) {
    db.notifications = [];
  }

  return db;
}
