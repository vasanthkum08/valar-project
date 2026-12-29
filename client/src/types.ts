export type Role = 'md' | 'admin' | 'worker';
export type Lang = 'en' | 'ta';

export type AttendanceStatus = 'Present' | 'Absent' | 'Late' | 'Half Day' | 'Leave';
export type RequestType =
  | 'Leave'
  | 'Mispunch'
  | 'Permission'
  | 'Week Off'
  | 'Shift Change'
  | 'Detail Change';
export type RequestStatus = 'Pending' | 'Approved' | 'Rejected' | 'Edited';
export type TaskStatus = 'Pending' | 'In Progress' | 'Completed';
export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Urgent';
export type AnnouncementPriority = 'Normal' | 'Important' | 'Urgent';

export interface GeoLocationData {
  lat: number;
  lng: number;
  address?: string;
  formattedAddress?: string;
  placeId?: string;
  geofenceRadiusMeters?: number;
  distanceMeters?: number | null;
  verifiedWithinShop?: boolean;
}

export interface EmploymentHistoryItem {
  date: string;
  event: string;
  details: string;
  by: string;
}

export interface User {
  id: string;
  employeeId: string;
  fullName: string;
  email: string;
  role: Role;
  jobTitle: string;
  department: string;
  assignedShop: string | null;
  reportingAdmin: string | null;
  shopName?: string | null;
  shopLocation?: GeoLocationData | null;
  phone: string;
  address?: string;
  dob?: string;
  emergencyContact?: string;
  salary?: number;
  avatarUrl?: string;
  status: 'Active' | 'Inactive';
  mustChangePassword?: boolean;
  joinedAt: string;
  employmentHistory?: EmploymentHistoryItem[];
}

export interface ShopAggregates {
  totalWorkers: number;
  activeWorkers: number;
  inactiveWorkers: number;
  presentToday: number;
  absentToday: number;
  leaveToday: number;
  mispunchesToday: number;
  tasksTotal: number;
  tasksDone: number;
  tasksActive: number;
  tasksPending: number;
  pendingRequests: number;
  admin: {
    id: string;
    employeeId: string;
    fullName: string;
    email: string;
    phone: string;
    status: string;
  } | null;
}

export interface Shop {
  id: string;
  shopId: string;
  shopCode: string;
  shopName: string;
  city: string;
  address: string;
  contactNumber: string;
  assignedAdmin: string | null;
  openingDate: string;
  status: 'Active' | 'Inactive';
  description: string;
  location: GeoLocationData;
  aggregates?: ShopAggregates;
}

export interface AttendanceRecord {
  id: string;
  employee: string;
  shop: string;
  date: string;
  status: AttendanceStatus;
  checkIn: string;
  checkOut: string;
  checkInTimestamp?: string | null;
  checkOutTimestamp?: string | null;
  checkInTime12?: string;
  checkOutTime12?: string;
  checkInDisplay?: string;
  checkOutDisplay?: string;
  approvedBreakMinutes?: number;
  shiftBreakMinutes?: number;
  requiredWorkingMinutes?: number;
  grossSeconds?: number;
  workedSeconds?: number;
  workedMinutes?: number;
  remainingMinutes?: number;
  remainingSeconds?: number;
  notes: string;
  markedBy: string;
  markedByName?: string;
  employeeId?: string;
  employeeName?: string;
  jobTitle?: string;
  hoursWorked?: number;
  isMispunch?: boolean;
  checkInLocation?: GeoLocationData | null;
  checkOutLocation?: GeoLocationData | null;
  updatedAt: string;
}

export interface EmployeeRequest {
  id: string;
  requestCode: string;
  employee: string;
  shop: string;
  requestType: RequestType;
  leaveCategory?: string | null;
  isHalfDay?: boolean;
  punchDirection?: 'IN' | 'OUT' | null;
  requestedDate: string;
  endDate: string;
  proposedCheckIn: string;
  proposedCheckOut: string;
  proposedStatus: AttendanceStatus | null;
  proposedChanges: Record<string, string> | null;
  reason: string;
  locationEvidence?: GeoLocationData | null;
  status: RequestStatus;
  reviewedBy: string | null;
  reviewedByName?: string | null;
  reviewedAt: string | null;
  adminRemarks: string;
  createdAt: string;
  employeeId?: string;
  employeeName?: string;
  jobTitle?: string;
}

export interface TaskItem {
  id: string;
  taskCode: string;
  title: string;
  description: string;
  assignedTo: string;
  assignedBy: string;
  assigneeName?: string;
  assigneeEmployeeId?: string;
  assignedByName?: string;
  shop: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string;
  completedAt: string | null;
  progressNotes: string;
  createdAt: string;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  audience: 'all' | 'admins' | 'workers';
  targetShop: string | null;
  priority: AnnouncementPriority;
  createdBy: string;
  createdByName: string;
  expiresAt: string;
  isActive: boolean;
  createdAt: string;
}

export interface ActivityLogItem {
  id: string;
  actor: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string | null;
  shop: string | null;
  description: string;
  createdAt: string;
}

export interface DemoAccountsResponse {
  defaultPassword: string;
  shops: Array<{
    id: string;
    shopCode: string;
    shopName: string;
    city: string;
    status: string;
  }>;
  md: User | null;
  admins: Array<User & { shopName: string }>;
  workers: Array<User & { shopName: string }>;
}

export interface ShopRosterReportRow {
  id: string;
  employeeId: string;
  fullName: string;
  email: string;
  jobTitle: string;
  department: string;
  status: 'Active' | 'Inactive';
  present: number;
  late: number;
  halfDay: number;
  leave: number;
  absent: number;
  mispunches: number;
  hoursWorked: number;
  tasksAssigned: number;
  tasksDone: number;
}

export interface ShopMonthlyReport {
  month: string;
  generatedAt: string;
  shop: Shop;
  admin: {
    id: string;
    employeeId: string;
    fullName: string;
    email: string;
    phone: string;
  } | null;
  summary: {
    totalWorkers: number;
    activeWorkers: number;
    inactiveWorkers: number;
    totalPresent: number;
    totalLate: number;
    totalHalfDay: number;
    totalLeave: number;
    totalAbsent: number;
    mispunches: number;
    totalHours: number;
    pendingRequests: number;
    tasks: {
      total: number;
      completed: number;
      inProgress: number;
      pending: number;
    };
  };
  roster: ShopRosterReportRow[];
  tasks: TaskItem[];
}

export interface OrganizationMonthlyReport {
  month: string;
  generatedAt: string;
  md: {
    id: string;
    employeeId: string;
    fullName: string;
    email: string;
  } | null;
  summary: {
    totalShops: number;
    activeShops: number;
    activeAdmins: number;
    totalWorkers: number;
    activeWorkers: number;
    inactiveWorkers: number;
    totalPresent: number;
    totalLate: number;
    totalHalfDay: number;
    totalLeave: number;
    totalAbsent: number;
    mispunches: number;
    totalHours: number;
    pendingRequests: number;
    tasks: {
      total: number;
      completed: number;
      inProgress: number;
      pending: number;
    };
  };
  departmentBreakdown: Array<{ department: string; total: number; active: number }>;
  shopDistribution: Array<{
    shopCode: string;
    shopName: string;
    city: string;
    status: string;
    adminName: string;
    adminEmail: string;
    totalWorkers: number;
    activeWorkers: number;
    totalPresent: number;
    totalLate: number;
    totalLeave: number;
    totalAbsent: number;
    tasksDone: number;
    tasksTotal: number;
    pendingRequests: number;
  }>;
  employeesRoster: Array<ShopRosterReportRow & { shopCode: string; shopName: string }>;
  tasks: Array<TaskItem & { shopName: string }>;
}

export interface OrgHierarchyTreeResponse {
  date: string;
  md: {
    id: string;
    employeeId: string;
    fullName: string;
    email: string;
    jobTitle: string;
  } | null;
  shops: Array<{
    shopCode: string;
    shopName: string;
    city: string;
    status: string;
    admin: {
      id: string;
      employeeId: string;
      fullName: string;
      email: string;
    } | null;
    workers: Array<{
      id: string;
      employeeId: string;
      fullName: string;
      jobTitle: string;
      department: string;
      status: string;
      todayStatus: string;
      checkIn: string;
      checkOut: string;
    }>;
  }>;
}

export interface PayrollSlip {
  employee: string;
  employeeId: string;
  fullName: string;
  email: string;
  jobTitle: string;
  department: string;
  shopCode: string;
  shopName: string;
  month: string;
  status: string;
  baseSalary: number;
  basicPay: number;
  hra: number;
  specialAllowance: number;
  present: number;
  late: number;
  halfDay: number;
  leave: number;
  absent: number;
  hoursWorked: number;
  lopDeduction: number;
  latePenalty: number;
  totalDeductions: number;
  netPay: number;
}

export interface PayrollResponse {
  month: string;
  count: number;
  totals: {
    totalGross: number;
    totalDeductions: number;
    totalNet: number;
  };
  slips: PayrollSlip[];
}

export interface DepartmentItem {
  id: string;
  code: string;
  name: string;
  shopCode: string | null;
  headId: string;
  headName: string;
  budget: number;
  status: 'Active' | 'Inactive';
  description: string;
  employeeCount?: number;
  activeCount?: number;
  monthlyPayroll?: number;
  createdAt: string;
}

export interface ShiftTemplate {
  id: string;
  code: string;
  name: string;
  startTime: string;
  endTime: string;
  graceMinutes: number;
  breakMinutes: number;
  shopCode: string | null;
  color: string;
  status: 'Active' | 'Inactive';
}

export interface ShiftAssignment {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  shopCode: string;
  shiftId: string;
  shiftName?: string;
  shiftCode?: string;
  startTime?: string;
  endTime?: string;
  graceMinutes?: number;
  breakMinutes?: number;
  color?: string;
  effectiveFrom: string;
  days: string;
  assignedBy: string;
  updatedAt: string;
}

export interface JobPosting {
  id: string;
  jobCode: string;
  title: string;
  department: string;
  shopCode: string;
  employmentType: 'Full-Time' | 'Part-Time' | 'Contract';
  salaryRange: string;
  openingsCount: number;
  status: 'Open' | 'Paused' | 'Closed';
  description: string;
  postedBy: string;
  applicantCount?: number;
  createdAt: string;
}

export type CandidateStage = 'Applied' | 'Screening' | 'Interview' | 'Offer' | 'Hired' | 'Rejected';

export interface CandidateItem {
  id: string;
  candidateCode: string;
  fullName: string;
  email: string;
  phone: string;
  jobId: string;
  jobTitle: string;
  shopCode: string;
  department: string;
  stage: CandidateStage;
  interviewDate: string;
  interviewer: string;
  rating: number;
  experienceYears: number;
  notes: string;
  hiredUserId: string | null;
  createdAt: string;
}

export interface OnboardingChecklistItem {
  id: string;
  title: string;
  category: string;
  completed: boolean;
}

export interface OnboardingRecord {
  id: string;
  onboardingCode: string;
  employeeId: string | null;
  candidateId: string | null;
  fullName: string;
  email: string;
  shopCode: string;
  department: string;
  jobTitle: string;
  startDate: string;
  mentorName: string;
  checklist: OnboardingChecklistItem[];
  progressPct: number;
  status: 'Not Started' | 'In Progress' | 'Completed';
  updatedAt: string;
}

export interface PerformanceReview {
  id: string;
  reviewCode: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  shopCode: string;
  department: string;
  cycle: string;
  kpiSummary: {
    attendanceScore: number;
    taskCompletionScore: number;
    avgDailyHours: number;
  };
  goals: string[];
  selfRating: number;
  selfComments: string;
  managerRating: number;
  managerFeedback: string;
  reviewerName: string;
  status: 'Draft' | 'Self-Submitted' | 'Reviewed' | 'Finalized';
  updatedAt: string;
}

export interface HrDocument {
  id: string;
  docCode: string;
  title: string;
  category: string;
  ownerUserId: string;
  ownerName: string;
  shopCode: string | null;
  fileName: string;
  fileType: string;
  fileSizeKb: number;
  fileUrl: string;
  notes: string;
  verificationStatus: 'Verified' | 'Pending Review' | 'Rejected';
  verifiedBy: string;
  expiryDate: string;
  uploadedAt: string;
}

export type RolePermissionMatrix = Record<
  Role,
  Record<string, Record<string, boolean | string>>
>;

export interface AnalyticsOverview {
  trend: Array<{
    date: string;
    label: string;
    present: number;
    late: number;
    leave: number;
    absent: number;
    total: number;
  }>;
  departmentBreakdown: Array<{ name: string; count: number }>;
  recruitmentFunnel: Array<{ stage: string; count: number }>;
  summary: {
    totalDepartments: number;
    openJobs: number;
    totalCandidates: number;
    avgOnboardingPct: number;
    avgPerformanceRating: number;
    pendingDocs: number;
  };
}

export interface HolidayItem {
  id: string;
  date: string;
  name: string;
  type: string;
  shopCode: string | null;
  description: string;
}

export interface LeaveBalanceItem {
  code: string;
  name: string;
  total: number;
  used: number;
  pending: number;
  available: number;
}

export interface PortalSummary {
  month: string;
  monthStats: {
    totalLogs: number;
    present: number;
    late: number;
    halfDay: number;
    leave: number;
    absent: number;
    mispunches: number;
    totalHours: number;
    attendancePct: number;
  };
  leaveBalances: LeaveBalanceItem[];
  upcomingHolidays: HolidayItem[];
  updates: ActivityLogItem[];
}

export interface AttendanceNotificationItem {
  id: string;
  recipientUserId: string;
  recipientRole: 'md' | 'admin';
  employeeUserId: string;
  employeeName: string;
  employeeCode: string;
  department: string;
  shopCode: string | null;
  shopName: string;
  attendanceId: string;
  eventType: 'check-in' | 'check-out';
  date: string;
  time: string;
  time24: string;
  hoursWorked: number | null;
  attendanceStatus: AttendanceStatus;
  message: string;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

