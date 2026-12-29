import bcrypt from 'bcryptjs';
import { computeHours, getLocalDateString } from './helpers.js';
import { ensureHrModules } from './hrSeed.js';

const SHOP_SPECS = [
  {
    shopCode: 'SHOP-01',
    shopName: 'Downtown Flagship',
    city: 'Chennai',
    address: '42 Anna Salai, T. Nagar, Chennai 600017',
    contactNumber: '+91 44 2815 4101',
    adminName: 'Aarav Mehta',
    adminEmail: 'admin01@apexgroup.com',
    totalWorkers: 8,
    activeWorkers: 8,
    tasksDone: 1,
    tasksActive: 1,
    tasksPending: 0,
    lat: 13.0418,
    lng: 80.2341,
  },
  {
    shopCode: 'SHOP-02',
    shopName: 'Westside Mall Hub',
    city: 'Chennai',
    address: '18 2nd Avenue, Anna Nagar, Chennai 600040',
    contactNumber: '+91 44 2621 4102',
    adminName: 'Priya Nair',
    adminEmail: 'admin02@apexgroup.com',
    totalWorkers: 6,
    activeWorkers: 5,
    tasksDone: 1,
    tasksActive: 1,
    tasksPending: 0,
    lat: 13.085,
    lng: 80.2101,
  },
  {
    shopCode: 'SHOP-03',
    shopName: 'North Park Plaza',
    city: 'Bengaluru',
    address: '105 Hebbal Ring Road, North Park, Bengaluru 560024',
    contactNumber: '+91 80 2243 4103',
    adminName: 'Daniel Brooks',
    adminEmail: 'admin03@apexgroup.com',
    totalWorkers: 7,
    activeWorkers: 7,
    tasksDone: 0,
    tasksActive: 1,
    tasksPending: 1,
    lat: 13.0358,
    lng: 77.597,
  },
  {
    shopCode: 'SHOP-04',
    shopName: 'Harborview Retail',
    city: 'Kochi',
    address: '77 Marine Drive, Ernakulam, Kochi 682031',
    contactNumber: '+91 484 254 4104',
    adminName: 'Sophia Chen',
    adminEmail: 'admin04@apexgroup.com',
    totalWorkers: 5,
    activeWorkers: 5,
    tasksDone: 1,
    tasksActive: 0,
    tasksPending: 1,
    lat: 9.977,
    lng: 76.277,
  },
  {
    shopCode: 'SHOP-05',
    shopName: 'Eastgate Junction',
    city: 'Hyderabad',
    address: '14 Jubilee Hills Road, Eastgate, Hyderabad 500033',
    contactNumber: '+91 40 2358 4105',
    adminName: 'Rohan Kulkarni',
    adminEmail: 'admin05@apexgroup.com',
    totalWorkers: 6,
    activeWorkers: 5,
    tasksDone: 1,
    tasksActive: 1,
    tasksPending: 0,
    lat: 17.4326,
    lng: 78.4071,
  },
  {
    shopCode: 'SHOP-06',
    shopName: 'Central Station Mart',
    city: 'Pune',
    address: '219 Station Road, Camp, Pune 411001',
    contactNumber: '+91 20 4112 4106',
    adminName: 'Hannah Patel',
    adminEmail: 'admin06@apexgroup.com',
    totalWorkers: 8,
    activeWorkers: 8,
    tasksDone: 0,
    tasksActive: 1,
    tasksPending: 1,
    lat: 18.5289,
    lng: 73.8744,
  },
  {
    shopCode: 'SHOP-07',
    shopName: 'Greenfield Market',
    city: 'Coimbatore',
    address: '88 DB Road, RS Puram, Coimbatore 641002',
    contactNumber: '+91 422 412 4107',
    adminName: 'Marcus Wright',
    adminEmail: 'admin07@apexgroup.com',
    totalWorkers: 5,
    activeWorkers: 5,
    tasksDone: 1,
    tasksActive: 0,
    tasksPending: 1,
    lat: 11.0086,
    lng: 76.951,
  },
  {
    shopCode: 'SHOP-08',
    shopName: 'Tech Corridor Outlet',
    city: 'Bengaluru',
    address: '311 Outer Ring Road, Bellandur, Bengaluru 560103',
    contactNumber: '+91 80 2355 4108',
    adminName: 'Elena Rivera',
    adminEmail: 'admin08@apexgroup.com',
    totalWorkers: 7,
    activeWorkers: 6,
    tasksDone: 1,
    tasksActive: 1,
    tasksPending: 0,
    lat: 12.9279,
    lng: 77.6762,
  },
  {
    shopCode: 'SHOP-09',
    shopName: 'Riverside Gallery',
    city: 'Madurai',
    address: '64 KK Nagar Main Road, Madurai 625020',
    contactNumber: '+91 452 236 4109',
    adminName: 'Vikram Desai',
    adminEmail: 'admin09@apexgroup.com',
    totalWorkers: 6,
    activeWorkers: 6,
    tasksDone: 0,
    tasksActive: 0,
    tasksPending: 2,
    lat: 9.9391,
    lng: 78.1419,
  },
  {
    shopCode: 'SHOP-10',
    shopName: 'Airport Concourse Store',
    city: 'Mumbai',
    address: '19 Terminal 2 Concourse, Andheri East, Mumbai 400099',
    contactNumber: '+91 22 2553 4110',
    adminName: 'Claire Bennett',
    adminEmail: 'admin10@apexgroup.com',
    totalWorkers: 6,
    activeWorkers: 6,
    tasksDone: 1,
    tasksActive: 0,
    tasksPending: 1,
    lat: 19.0896,
    lng: 72.8656,
  },
];

const FIRST_NAMES = [
  'Karthik', 'Divya', 'Arjun', 'Sneha', 'Manoj', 'Kavya', 'Praveen', 'Revathi',
  'Siddharth', 'Ananya', 'Nikhil', 'Pooja', 'Gokul', 'Lavanya', 'Naveen', 'Swathi',
  'Vignesh', 'Pavithra', 'Sanjay', 'Aishwarya', 'Ramesh', 'Bhavani', 'Kiran', 'Sandhya',
  'Ajith', 'Janani', 'Madhan', 'Varsha', 'Harish', 'Keerthana', 'Bala', 'Shruthi',
];

const LAST_NAMES = [
  'Subramanian', 'Rao', 'Sharma', 'Pillai', 'Iyer', 'Verma', 'Patel', 'Gowda', 'Menon', 'Das',
];

const WORKER_ROLES = [
  { title: 'Senior Retail Associate', dept: 'Sales & Floor' },
  { title: 'Store Operations Specialist', dept: 'Operations' },
  { title: 'Inventory & Stock Lead', dept: 'Inventory' },
  { title: 'POS & Billing Executive', dept: 'Cashier & POS' },
  { title: 'Customer Experience Executive', dept: 'Customer Care' },
  { title: 'Visual Merchandiser', dept: 'Merchandising' },
  { title: 'Warehouse & Dispatch Associate', dept: 'Logistics' },
  { title: 'Assistant Floor Coordinator', dept: 'Sales & Floor' },
];

const TASK_TITLES = [
  'Complete weekly stock & barcode audit',
  'Update storefront display & promotional signage',
  'Reconcile POS cash drawer & digital settlement logs',
  'Organize incoming supplier shipment & shelf restock',
  'Verify customer loyalty enrollment & VIP queue',
  'Inspect fire safety & branch closing checklist',
];

// Consistent demo password across seeded accounts
export function getInitialCredentials(_employeeId) {
  return {
    initialPassword: 'password123',
    initialPin: '1234',
  };
}

export function createSeedDatabase() {
  const nowIso = new Date().toISOString();
  const sharedHash = bcrypt.hashSync('password123', 8);
  const sharedPinHash = bcrypt.hashSync('1234', 8);

  const shops = SHOP_SPECS.map((s, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    return {
      id: `shop-${num}`,
      shopId: s.shopCode,
      shopCode: s.shopCode,
      shopName: s.shopName,
      city: s.city,
      address: s.address,
      contactNumber: s.contactNumber,
      assignedAdmin: `user-admin-${num}`,
      openingDate: `2022-0${(idx % 9) + 1}-15`,
      status: 'Active',
      description: `${s.shopName} retail branch operating in ${s.city} under strict single-shop isolation.`,
      location: {
        lat: s.lat,
        lng: s.lng,
        formattedAddress: s.address,
        placeId: `ChIJ_APEX_${s.shopCode}`,
        geofenceRadiusMeters: 150,
      },
      isDemoData: true,
    };
  });

  const users = [];

  // Owner / Managing Director (MD)
  users.push({
    id: 'user-md-01',
    employeeId: 'EMP-MD01',
    fullName: 'Rajesh Malhotra',
    email: 'md@apexgroup.com',
    passwordHash: sharedHash,
    pinHash: sharedPinHash,
    mustChangePassword: false,
    failedAttempts: 0,
    lockedUntil: null,
    passwordChangedAt: null,
    role: 'md',
    jobTitle: 'Owner / Managing Director',
    department: 'Executive Leadership',
    assignedShop: null,
    reportingAdmin: null,
    phone: '+91 98400 00001',
    address: 'Apex Towers, Nungambakkam High Road, Chennai 600034',
    dob: '1978-05-14',
    emergencyContact: 'Meera Malhotra (+91 98400 00002)',
    salary: 285000,
    avatarUrl: '',
    status: 'Active',
    joinedAt: '2020-01-10',
    employmentHistory: [
      {
        date: '2020-01-10',
        event: 'Hired',
        details: 'Appointed Owner / Managing Director across all Apex Group branches.',
        by: 'System',
      },
    ],
    isDemoData: true,
  });

  // 10 Shop Admins (1 active per shop)
  SHOP_SPECS.forEach((s, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    const empId = `ADM-${num}`;
    users.push({
      id: `user-admin-${num}`,
      employeeId: empId,
      fullName: s.adminName,
      email: s.adminEmail,
      passwordHash: sharedHash,
      pinHash: sharedPinHash,
      mustChangePassword: false,
      failedAttempts: 0,
      lockedUntil: null,
      passwordChangedAt: null,
      role: 'admin',
      jobTitle: `Shop Admin (${s.shopCode})`,
      department: 'Branch Management',
      assignedShop: s.shopCode,
      reportingAdmin: 'user-md-01',
      phone: `+91 98401 100${num}`,
      address: `${10 + idx} Branch Residency, ${s.city}`,
      dob: `198${idx % 10}-0${(idx % 9) + 1}-12`,
      emergencyContact: `Family Contact (+91 98409 100${num})`,
      salary: 78000 + idx * 1500,
      avatarUrl: '',
      status: 'Active',
      joinedAt: '2022-06-01',
      employmentHistory: [
        {
          date: '2022-06-01',
          event: 'Admin Assigned',
          details: `Assigned as active Shop Admin for ${s.shopCode} (${s.shopName}).`,
          by: 'Rajesh Malhotra (MD)',
        },
      ],
      isDemoData: true,
    });
  });

  // 64 Employees (61 Active, 3 Inactive) distributed strictly per Section 04
  let nameIdx = 0;
  SHOP_SPECS.forEach((s, sIdx) => {
    const num = String(sIdx + 1).padStart(2, '0');
    const adminId = `user-admin-${num}`;
    for (let w = 1; w <= s.totalWorkers; w += 1) {
      const wNum = String(w).padStart(2, '0');
      const first = FIRST_NAMES[nameIdx % FIRST_NAMES.length];
      const last = LAST_NAMES[(nameIdx + sIdx) % LAST_NAMES.length];
      nameIdx += 1;

      const isActive = w <= s.activeWorkers;
      const roleSpec = WORKER_ROLES[(w - 1) % WORKER_ROLES.length];
      const empId = `EMP-${num}${wNum}`;

      users.push({
        id: `user-emp-${num}-${wNum}`,
        employeeId: empId,
        fullName: `${first} ${last}`,
        email: `emp${num}${wNum}@apexgroup.com`,
        passwordHash: sharedHash,
        pinHash: sharedPinHash,
        mustChangePassword: false,
        failedAttempts: 0,
        lockedUntil: null,
        passwordChangedAt: null,
        role: 'worker',
        jobTitle: roleSpec.title,
        department: roleSpec.dept,
        assignedShop: s.shopCode,
        reportingAdmin: adminId,
        phone: `+91 98${num}0 220${wNum}`,
        address: `${20 + w} Park Street, ${s.city}`,
        dob: `199${(w + sIdx) % 9}-0${(w % 9) + 1}-${String(10 + w).padStart(2, '0')}`,
        emergencyContact: `Guardian ${last} (+91 97${num}0 550${wNum})`,
        salary: 28000 + w * 2500 + sIdx * 400,
        avatarUrl: '',
        status: isActive ? 'Active' : 'Inactive',
        joinedAt: `2024-0${(w % 9) + 1}-10`,
        employmentHistory: [
          {
            date: `2024-0${(w % 9) + 1}-10`,
            event: 'Hired',
            details: `Joined ${s.shopCode} (${s.shopName}) as ${roleSpec.title}.`,
            by: s.adminName,
          },
          ...(!isActive
            ? [
                {
                  date: getLocalDateString(-14),
                  event: 'Status Changed',
                  details: 'Account marked Inactive by Shop Admin.',
                  by: s.adminName,
                },
              ]
            : []),
        ],
        isDemoData: true,
      });
    }
  });

  // 420 Daily Unique Attendance Logs (60 records/day across 7 days = exact 420)
  const attendances = [];
  const activeWorkers = users.filter((u) => u.role === 'worker' && u.status === 'Active');

  for (let offset = -6; offset <= 0; offset += 1) {
    const dateStr = getLocalDateString(offset);
    const skipIndex = Math.abs(offset) % activeWorkers.length;

    activeWorkers.forEach((worker, idx) => {
      if (idx === skipIndex) return;

      const shopSpec = SHOP_SPECS.find((s) => s.shopCode === worker.assignedShop);
      const shopNum = worker.assignedShop.split('-')[1];
      const adminId = `user-admin-${shopNum}`;
      const pattern = (idx + Math.abs(offset) * 2) % 12;

      let status = 'Present';
      let checkIn = `09:${String(15 + (idx % 15)).padStart(2, '0')}`;
      let checkOut = `18:${String(10 + (idx % 25)).padStart(2, '0')}`;
      let notes = 'Regular shift attendance verified.';

      if (pattern === 10) {
        status = 'Absent';
        checkIn = '';
        checkOut = '';
        notes = 'Marked Absent for the day.';
      } else if (pattern === 11) {
        status = 'Leave';
        checkIn = '';
        checkOut = '';
        notes = 'Approved planned leave.';
      } else if (pattern === 9) {
        status = 'Late';
        checkIn = `10:${String(10 + (idx % 20)).padStart(2, '0')}`;
        notes = 'Arrived late due to transit delay.';
      } else if (pattern === 8) {
        status = 'Half Day';
        checkOut = '13:45';
        notes = 'Half-day shift completed.';
      } else if (offset === 0 && (pattern === 6 || pattern === 7)) {
        checkOut = '';
        notes = pattern === 6 ? 'Mispunch: missed evening check-out scan.' : 'Shift currently active.';
      }

      const verifiedWithinShop = pattern !== 9;
      const checkInLocation = checkIn
        ? {
            lat: Number((shopSpec.lat + (verifiedWithinShop ? 0.0003 : 0.0045)).toFixed(6)),
            lng: Number((shopSpec.lng + (verifiedWithinShop ? 0.0002 : 0.004)).toFixed(6)),
            address: `${shopSpec.shopName}, ${shopSpec.city}`,
            distanceMeters: verifiedWithinShop ? 38 : 640,
            verifiedWithinShop,
          }
        : null;

      const checkOutLocation = checkOut
        ? {
            lat: Number((shopSpec.lat + 0.0002).toFixed(6)),
            lng: Number((shopSpec.lng - 0.0001).toFixed(6)),
            address: `${shopSpec.shopName}, ${shopSpec.city}`,
            distanceMeters: 25,
            verifiedWithinShop: true,
          }
        : null;

      attendances.push({
        id: `att-${worker.id}-${dateStr}`,
        employee: worker.id,
        shop: worker.assignedShop,
        date: dateStr,
        dateObj: new Date(`${dateStr}T00:00:00.000Z`).toISOString(),
        status,
        checkIn,
        checkOut,
        notes,
        markedBy: adminId,
        checkInLocation,
        checkOutLocation,
        updatedAt: nowIso,
        isDemoData: true,
      });
    });
  }

  // 20 Tasks (7 Completed, 6 In Progress, 7 Pending)
  const tasks = [];
  let taskCounter = 1;
  SHOP_SPECS.forEach((s, sIdx) => {
    const num = String(sIdx + 1).padStart(2, '0');
    const shopActive = activeWorkers.filter((w) => w.assignedShop === s.shopCode);
    const statuses = [
      ...Array(s.tasksDone).fill('Completed'),
      ...Array(s.tasksActive).fill('In Progress'),
      ...Array(s.tasksPending).fill('Pending'),
    ];
    const priorities = ['High', 'Medium', 'Urgent', 'Low'];

    statuses.forEach((st, tIdx) => {
      const assignee = shopActive[tIdx % shopActive.length];
      const taskCode = `TSK-${String(taskCounter).padStart(4, '0')}`;
      taskCounter += 1;
      tasks.push({
        id: `task-${String(taskCounter - 1).padStart(3, '0')}`,
        taskCode,
        title: `${TASK_TITLES[(sIdx + tIdx) % TASK_TITLES.length]} (${s.shopCode})`,
        description: `Operational deliverable assigned to ${assignee.fullName} inside ${s.shopName}.`,
        assignedTo: assignee.id,
        assignedBy: `user-admin-${num}`,
        shop: s.shopCode,
        priority: priorities[(sIdx + tIdx) % priorities.length],
        status: st,
        dueDate: getLocalDateString(tIdx === 0 ? 0 : 2),
        completedAt: st === 'Completed' ? nowIso : null,
        progressNotes:
          st === 'Completed'
            ? 'Verified and closed on schedule.'
            : st === 'In Progress'
            ? '60% complete; final check pending.'
            : 'Queued for shift start.',
        createdAt: nowIso,
        isDemoData: true,
      });
    });
  });

  // EmployeeRequests
  const todayStr = getLocalDateString(0);
  const yesterdayStr = getLocalDateString(-1);
  const tomorrowStr = getLocalDateString(1);
  const employeeRequests = [
    {
      id: 'req-0001',
      requestCode: 'REQ-0001',
      employee: 'user-emp-01-01',
      shop: 'SHOP-01',
      requestType: 'Mispunch',
      requestedDate: yesterdayStr,
      endDate: yesterdayStr,
      proposedCheckIn: '09:20',
      proposedCheckOut: '18:30',
      proposedStatus: 'Present',
      proposedChanges: null,
      reason: 'Forgot to scan biometric check-out while assisting closing delivery.',
      locationEvidence: {
        lat: 13.0421,
        lng: 80.2343,
        address: 'Downtown Flagship, Chennai',
        distanceMeters: 40,
        verifiedWithinShop: true,
      },
      status: 'Pending',
      reviewedBy: null,
      reviewedAt: null,
      adminRemarks: '',
      createdAt: nowIso,
      isDemoData: true,
    },
    {
      id: 'req-0002',
      requestCode: 'REQ-0002',
      employee: 'user-emp-01-02',
      shop: 'SHOP-01',
      requestType: 'Leave',
      requestedDate: tomorrowStr,
      endDate: tomorrowStr,
      proposedCheckIn: '',
      proposedCheckOut: '',
      proposedStatus: 'Leave',
      proposedChanges: null,
      reason: 'Family medical appointment; shift handover completed with Karthik.',
      locationEvidence: null,
      status: 'Pending',
      reviewedBy: null,
      reviewedAt: null,
      adminRemarks: '',
      createdAt: nowIso,
      isDemoData: true,
    },
    {
      id: 'req-0003',
      requestCode: 'REQ-0003',
      employee: 'user-emp-05-01',
      shop: 'SHOP-05',
      requestType: 'Mispunch',
      requestedDate: todayStr,
      endDate: todayStr,
      proposedCheckIn: '09:15',
      proposedCheckOut: '18:20',
      proposedStatus: 'Present',
      proposedChanges: null,
      reason: 'Morning terminal reboot caused missed check-in timestamp.',
      locationEvidence: {
        lat: 17.4329,
        lng: 78.4073,
        address: 'Eastgate Junction, Hyderabad',
        distanceMeters: 39,
        verifiedWithinShop: true,
      },
      status: 'Pending',
      reviewedBy: null,
      reviewedAt: null,
      adminRemarks: '',
      createdAt: nowIso,
      isDemoData: true,
    },
    {
      id: 'req-0004',
      requestCode: 'REQ-0004',
      employee: 'user-emp-05-02',
      shop: 'SHOP-05',
      requestType: 'Leave',
      requestedDate: tomorrowStr,
      endDate: tomorrowStr,
      proposedCheckIn: '',
      proposedCheckOut: '',
      proposedStatus: 'Leave',
      proposedChanges: null,
      reason: 'Out-of-station personal travel.',
      locationEvidence: null,
      status: 'Pending',
      reviewedBy: null,
      reviewedAt: null,
      adminRemarks: '',
      createdAt: nowIso,
      isDemoData: true,
    },
    {
      id: 'req-0005',
      requestCode: 'REQ-0005',
      employee: 'user-emp-05-03',
      shop: 'SHOP-05',
      requestType: 'Detail Change',
      requestedDate: todayStr,
      endDate: todayStr,
      proposedCheckIn: '',
      proposedCheckOut: '',
      proposedStatus: null,
      proposedChanges: {
        phone: '+91 98050 99881',
        address: '45 Madhapur Avenue, Hyderabad 500081',
      },
      reason: 'Updated personal phone number and relocated residence address.',
      locationEvidence: null,
      status: 'Pending',
      reviewedBy: null,
      reviewedAt: null,
      adminRemarks: '',
      createdAt: nowIso,
      isDemoData: true,
    },
    {
      id: 'req-0006',
      requestCode: 'REQ-0006',
      employee: 'user-emp-02-01',
      shop: 'SHOP-02',
      requestType: 'Shift Change',
      requestedDate: tomorrowStr,
      endDate: tomorrowStr,
      proposedCheckIn: '10:30',
      proposedCheckOut: '19:30',
      proposedStatus: 'Present',
      proposedChanges: null,
      reason: 'Swapped closing shift with store inventory lead.',
      locationEvidence: null,
      status: 'Approved',
      reviewedBy: 'user-admin-02',
      reviewedAt: nowIso,
      adminRemarks: 'Approved by Priya Nair for Westside Mall Hub.',
      createdAt: nowIso,
      isDemoData: true,
    },
  ];

  // 3 Announcements
  const announcements = [
    {
      id: 'ann-001',
      title: 'Year-End Inventory & Attendance Reconciliation',
      message:
        'All 10 Shop Admins must verify daily mispunches and approve pending Leave/Mispunch requests before monthly PDF & Excel export.',
      audience: 'all',
      targetShop: null,
      priority: 'Urgent',
      createdBy: 'user-md-01',
      createdByName: 'Rajesh Malhotra',
      expiresAt: getLocalDateString(14),
      isActive: true,
      createdAt: nowIso,
      isDemoData: true,
    },
    {
      id: 'ann-002',
      title: 'Shop Admin Monthly Compliance Review',
      message:
        'Shop Admins: Please ensure all active branch staff have updated emergency contacts and complete TSK assignments.',
      audience: 'admins',
      targetShop: null,
      priority: 'Important',
      createdBy: 'user-md-01',
      createdByName: 'Rajesh Malhotra',
      expiresAt: getLocalDateString(10),
      isActive: true,
      createdAt: nowIso,
      isDemoData: true,
    },
    {
      id: 'ann-003',
      title: 'Eastgate Junction Weekend Extended Hours',
      message:
        'SHOP-05 staff: Evening shift closes 30 mins later this weekend. Submit Shift Change requests if needed.',
      audience: 'workers',
      targetShop: 'SHOP-05',
      priority: 'Normal',
      createdBy: 'user-admin-05',
      createdByName: 'Rohan Kulkarni',
      expiresAt: getLocalDateString(7),
      isActive: true,
      createdAt: nowIso,
      isDemoData: true,
    },
  ];

  // 35 Audit Activity Logs
  const activityLogs = [];
  const sampleActions = [
    { action: 'LOGIN_SUCCESS', entityType: 'User', desc: 'Authenticated via JWT & role scope check' },
    { action: 'ATTENDANCE_MARKED', entityType: 'Attendance', desc: 'Daily attendance recorded for branch roster' },
    { action: 'MISPUNCH_FIXED', entityType: 'Attendance', desc: 'Corrected check-out timestamp and updated markedBy' },
    { action: 'TASK_ASSIGNED', entityType: 'Task', desc: 'Assigned operational task with auto-derived shop scope' },
    { action: 'REQUEST_SUBMITTED', entityType: 'EmployeeRequest', desc: 'Submitted Leave/Mispunch request for Admin review' },
    { action: 'EMPLOYEE_UPDATED', entityType: 'User', desc: 'Updated employee profile inside isolated shop' },
    { action: 'REPORT_EXPORTED', entityType: 'Report', desc: 'Generated live monthly export' },
  ];

  for (let i = 0; i < 35; i += 1) {
    const s = SHOP_SPECS[i % SHOP_SPECS.length];
    const num = String((i % 10) + 1).padStart(2, '0');
    const act = sampleActions[i % sampleActions.length];
    const isMdActor = i % 5 === 0;
    const ts = new Date(Date.now() - i * 1000 * 60 * 35).toISOString();

    activityLogs.push({
      id: `log-seed-${String(i + 1).padStart(3, '0')}`,
      actor: isMdActor ? 'user-md-01' : `user-admin-${num}`,
      actorName: isMdActor ? 'Rajesh Malhotra' : s.adminName,
      actorRole: isMdActor ? 'md' : 'admin',
      action: act.action,
      entityType: act.entityType,
      entityId: `${s.shopCode}-${String(i + 1).padStart(2, '0')}`,
      shop: isMdActor && act.action === 'REPORT_EXPORTED' ? null : s.shopCode,
      description: `${act.desc} (${isMdActor ? 'Organization Scope' : s.shopCode})`,
      metadata: { source: 'seed', seq: i + 1 },
      createdAt: ts,
      isDemoData: true,
    });
  }

  return ensureHrModules({
    schemaVersion: 'apex-hrms-v2',
    shops,
    users,
    attendances,
    employeeRequests,
    tasks,
    announcements,
    activityLogs,
  });
}
