import multer from 'multer';
import path from 'node:path';
import { authorize, ensureShopScope, hashPassword, requireAuth } from './auth.js';
import {
  appendActivityLog,
  computeHours,
  computeRecordHours,
  findShopByKey,
  getActiveAdminForShop,
  getLocalDateString,
  nextCode,
} from './helpers.js';
import { buildDefaultRolePermissions } from './hrSeed.js';
import { getUploadsDir, saveDb } from './store.js';

export function registerHrRoutes(app) {
  const docUpload = multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, getUploadsDir()),
      filename: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase() || '.pdf';
        cb(null, `doc-${req.user?.id || 'user'}-${Date.now()}${ext}`);
      },
    }),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const allowed = [
        'application/pdf',
        'image/jpeg',
        'image/png',
        'image/webp',
        'text/plain',
      ];
      if (!allowed.includes(file.mimetype)) {
        return cb(new Error('Only PDF, JPG, PNG, WEBP, or TXT files up to 5MB are allowed'));
      }
      cb(null, true);
    },
  });

  // ================= 1. DEPARTMENT MANAGEMENT =================
  app.get('/api/departments', requireAuthHelper(), ensureShopScope, (req, res) => {
    const shopFilter =
      req.user.role === 'md'
        ? req.query.shop
          ? String(req.query.shop).trim().toUpperCase()
          : null
        : req.user.assignedShop;

    const departments = (req.db.departments || [])
      .filter((d) => {
        if (!shopFilter) return true;
        return !d.shopCode || d.shopCode === shopFilter;
      })
      .map((d) => {
        const members = req.db.users.filter((u) => {
          const matchesDept =
            String(u.department || '').toLowerCase() === String(d.name || '').toLowerCase();
          if (!matchesDept) return false;
          if (shopFilter) return u.assignedShop === shopFilter;
          return d.shopCode ? u.assignedShop === d.shopCode : true;
        });
        return {
          ...d,
          employeeCount: members.length,
          activeCount: members.filter((m) => m.status === 'Active').length,
          monthlyPayroll: members.reduce((acc, m) => acc + Number(m.salary || 0), 0),
        };
      });

    res.json({ departments });
  });

  app.post(
    '/api/departments',
    requireAuthHelper(),
    authorize('md', 'admin'),
    ensureShopScope,
    async (req, res) => {
      const { name, shopCode, headId, budget, description } = req.body || {};
      if (!name) return res.status(400).json({ error: 'Department name is required' });

      const resolvedShop =
        req.user.role === 'admin'
          ? req.user.assignedShop
          : shopCode
          ? findShopByKey(req.db, shopCode)?.shopCode || null
          : null;

      if (
        req.db.departments.some(
          (d) =>
            d.name.toLowerCase() === String(name).trim().toLowerCase() &&
            (d.shopCode || null) === resolvedShop
        )
      ) {
        return res.status(409).json({ error: 'Department already exists for this scope' });
      }

      const headUser = headId ? req.db.users.find((u) => u.id === headId) : null;
      const code = nextCode(req.db.departments, 'code', 'DEPT');
      const dept = {
        id: `dept-${Date.now().toString(36)}`,
        code,
        name: String(name).trim(),
        shopCode: resolvedShop,
        headId: headUser?.id || req.user.id,
        headName: headUser?.fullName || req.user.fullName,
        budget: Number(budget || 250000),
        status: 'Active',
        description: description ? String(description).trim() : '',
        createdAt: new Date().toISOString(),
      };

      req.db.departments.push(dept);
      appendActivityLog(req.db, {
        actor: req.user,
        action: 'DEPARTMENT_CREATED',
        entityType: 'Department',
        entityId: dept.code,
        shop: resolvedShop,
        description: `${req.user.fullName} created department ${dept.name} (${dept.code}).`,
      });
      await saveDb(req.db);
      res.status(201).json({ department: { ...dept, employeeCount: 0, activeCount: 0, monthlyPayroll: 0 } });
    }
  );

  app.patch(
    '/api/departments/:id',
    requireAuthHelper(),
    authorize('md', 'admin'),
    ensureShopScope,
    async (req, res) => {
      const dept = req.db.departments.find((d) => d.id === req.params.id);
      if (!dept) return res.status(404).json({ error: 'Department not found' });

      if (req.user.role === 'admin' && dept.shopCode !== req.user.assignedShop) {
        return res.status(403).json({
          error: '403 Forbidden: HR Manager can only edit departments created for their own shop.',
        });
      }

      const { name, headId, budget, status, description } = req.body || {};
      if (name !== undefined) dept.name = String(name).trim();
      if (headId !== undefined) {
        const h = req.db.users.find((u) => u.id === headId);
        if (h) {
          dept.headId = h.id;
          dept.headName = h.fullName;
        }
      }
      if (budget !== undefined) dept.budget = Number(budget);
      if (status !== undefined && ['Active', 'Inactive'].includes(status)) dept.status = status;
      if (description !== undefined) dept.description = String(description).trim();

      appendActivityLog(req.db, {
        actor: req.user,
        action: 'DEPARTMENT_UPDATED',
        entityType: 'Department',
        entityId: dept.code,
        shop: dept.shopCode,
        description: `${req.user.fullName} updated department ${dept.name}.`,
      });
      await saveDb(req.db);
      res.json({ department: dept });
    }
  );

  app.delete('/api/departments/:id', requireAuthHelper(), authorize('md'), async (req, res) => {
    const idx = req.db.departments.findIndex((d) => d.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Department not found' });
    const [removed] = req.db.departments.splice(idx, 1);
    appendActivityLog(req.db, {
      actor: req.user,
      action: 'DEPARTMENT_DELETED',
      entityType: 'Department',
      entityId: removed.code,
      shop: removed.shopCode,
      description: `Owner removed department ${removed.name}.`,
    });
    await saveDb(req.db);
    res.json({ deleted: true, id: removed.id });
  });

  // ================= 2. SHIFT MANAGEMENT =================
  app.get('/api/shifts', requireAuthHelper(), ensureShopScope, (req, res) => {
    const shopFilter =
      req.user.role === 'md'
        ? req.query.shop
          ? String(req.query.shop).trim().toUpperCase()
          : null
        : req.user.assignedShop;

    const shifts = (req.db.shifts || []).filter(
      (s) => !shopFilter || !s.shopCode || s.shopCode === shopFilter
    );

    const assignments = (req.db.shiftAssignments || [])
      .filter((a) => {
        if (req.user.role === 'worker') return a.employeeId === req.user.id;
        return !shopFilter || a.shopCode === shopFilter;
      })
      .map((a) => {
        const tmpl = req.db.shifts.find((s) => s.id === a.shiftId);
        return {
          ...a,
          shiftName: tmpl?.name || 'General Shift',
          shiftCode: tmpl?.code || 'SHF',
          startTime: tmpl?.startTime || '09:00',
          endTime: tmpl?.endTime || '18:00',
          graceMinutes: Number(tmpl?.graceMinutes ?? 15),
          breakMinutes: Number(tmpl?.breakMinutes ?? 45),
          color: tmpl?.color || '#10b981',
        };
      });

    res.json({ shifts, assignments });
  });

  app.post(
    '/api/shifts',
    requireAuthHelper(),
    authorize('md', 'admin'),
    ensureShopScope,
    async (req, res) => {
      const { name, startTime, endTime, graceMinutes, breakMinutes, shopCode, color } =
        req.body || {};
      if (!name || !startTime || !endTime) {
        return res.status(400).json({ error: 'Shift name, startTime, and endTime are required' });
      }
      const resolvedShop =
        req.user.role === 'admin'
          ? req.user.assignedShop
          : shopCode
          ? findShopByKey(req.db, shopCode)?.shopCode || null
          : null;

      const shift = {
        id: `shift-${Date.now().toString(36)}`,
        code: nextCode(req.db.shifts, 'code', 'SHF'),
        name: String(name).trim(),
        startTime: String(startTime).trim(),
        endTime: String(endTime).trim(),
        graceMinutes: Number(graceMinutes ?? 15),
        breakMinutes: Number(breakMinutes ?? 45),
        shopCode: resolvedShop,
        color: color || '#10b981',
        status: 'Active',
      };
      req.db.shifts.push(shift);
      appendActivityLog(req.db, {
        actor: req.user,
        action: 'SHIFT_CREATED',
        entityType: 'Shift',
        entityId: shift.code,
        shop: resolvedShop,
        description: `${req.user.fullName} created shift ${shift.name} (${shift.startTime}-${shift.endTime}).`,
      });
      await saveDb(req.db);
      res.status(201).json({ shift });
    }
  );

  app.patch(
    '/api/shifts/:id',
    requireAuthHelper(),
    authorize('md', 'admin'),
    ensureShopScope,
    async (req, res) => {
      const shift = req.db.shifts.find((s) => s.id === req.params.id);
      if (!shift) return res.status(404).json({ error: 'Shift not found' });
      if (req.user.role === 'admin' && shift.shopCode !== req.user.assignedShop) {
        return res.status(403).json({
          error: '403 Forbidden: HR Manager can only edit shifts belonging to their own shop.',
        });
      }
      const { name, startTime, endTime, graceMinutes, breakMinutes, status, color } =
        req.body || {};
      if (name !== undefined) shift.name = String(name).trim();
      if (startTime !== undefined) shift.startTime = String(startTime).trim();
      if (endTime !== undefined) shift.endTime = String(endTime).trim();
      if (graceMinutes !== undefined) shift.graceMinutes = Number(graceMinutes);
      if (breakMinutes !== undefined) shift.breakMinutes = Number(breakMinutes);
      if (status !== undefined && ['Active', 'Inactive'].includes(status)) shift.status = status;
      if (color !== undefined) shift.color = String(color);

      await saveDb(req.db);
      res.json({ shift });
    }
  );

  app.post(
    '/api/shifts/assign',
    requireAuthHelper(),
    authorize('md', 'admin'),
    ensureShopScope,
    async (req, res) => {
      const { employeeId, employeeIds, shiftId, days, effectiveFrom } = req.body || {};
      const targetIds = Array.isArray(employeeIds)
        ? employeeIds
        : employeeId
        ? [employeeId]
        : [];
      if (!targetIds.length || !shiftId) {
        return res.status(400).json({ error: 'employeeId(s) and shiftId are required' });
      }
      const shift = req.db.shifts.find((s) => s.id === shiftId);
      if (!shift) return res.status(404).json({ error: 'Shift template not found' });

      const updated = [];
      for (const id of targetIds) {
        const emp = req.db.users.find((u) => u.id === id && u.role === 'worker');
        if (!emp) continue;
        if (req.user.role === 'admin' && emp.assignedShop !== req.user.assignedShop) {
          return res.status(403).json({
            error: `403 Forbidden: Cannot assign shifts to staff in ${emp.assignedShop}.`,
          });
        }
        let existing = req.db.shiftAssignments.find((a) => a.employeeId === emp.id);
        if (existing) {
          existing.shiftId = shift.id;
          existing.days = days || existing.days || 'Mon–Sat';
          existing.effectiveFrom = effectiveFrom || getLocalDateString(0);
          existing.assignedBy = req.user.id;
          existing.updatedAt = new Date().toISOString();
          updated.push(existing);
        } else {
          const item = {
            id: `sa-${emp.id}`,
            employeeId: emp.id,
            employeeCode: emp.employeeId,
            employeeName: emp.fullName,
            shopCode: emp.assignedShop,
            shiftId: shift.id,
            effectiveFrom: effectiveFrom || getLocalDateString(0),
            days: days || 'Mon–Sat',
            assignedBy: req.user.id,
            updatedAt: new Date().toISOString(),
          };
          req.db.shiftAssignments.push(item);
          updated.push(item);
        }
      }

      appendActivityLog(req.db, {
        actor: req.user,
        action: 'SHIFT_ASSIGNED',
        entityType: 'ShiftAssignment',
        entityId: shift.code,
        shop: req.user.role === 'admin' ? req.user.assignedShop : null,
        description: `${req.user.fullName} assigned ${updated.length} employee(s) to ${shift.name}.`,
      });
      await saveDb(req.db);
      res.json({ count: updated.length, assignments: updated });
    }
  );

  // ================= 3. RECRUITMENT (ATS) =================
  app.get(
    '/api/recruitment/jobs',
    requireAuthHelper(),
    authorize('md', 'admin'),
    ensureShopScope,
    (req, res) => {
      const shopFilter =
        req.user.role === 'md'
          ? req.query.shop
            ? String(req.query.shop).trim().toUpperCase()
            : null
          : req.user.assignedShop;

      const jobs = (req.db.jobPostings || [])
        .filter((j) => !shopFilter || j.shopCode === shopFilter)
        .map((j) => ({
          ...j,
          applicantCount: (req.db.candidates || []).filter((c) => c.jobId === j.id).length,
        }));
      res.json({ jobs });
    }
  );

  app.post(
    '/api/recruitment/jobs',
    requireAuthHelper(),
    authorize('md', 'admin'),
    ensureShopScope,
    async (req, res) => {
      const { title, department, shopCode, employmentType, salaryRange, openingsCount, description } =
        req.body || {};
      const resolvedShop =
        req.user.role === 'admin'
          ? req.user.assignedShop
          : findShopByKey(req.db, shopCode)?.shopCode;
      if (!title || !resolvedShop) {
        return res.status(400).json({ error: 'Job title and valid shopCode are required' });
      }
      const job = {
        id: `job-${Date.now().toString(36)}`,
        jobCode: nextCode(req.db.jobPostings, 'jobCode', 'JOB'),
        title: String(title).trim(),
        department: department ? String(department).trim() : 'Sales & Floor',
        shopCode: resolvedShop,
        employmentType: employmentType || 'Full-Time',
        salaryRange: salaryRange ? String(salaryRange).trim() : '₹25,000 – ₹35,000 / mo',
        openingsCount: Number(openingsCount || 1),
        status: 'Open',
        description: description ? String(description).trim() : '',
        postedBy: req.user.fullName,
        createdAt: getLocalDateString(0),
      };
      req.db.jobPostings.unshift(job);
      appendActivityLog(req.db, {
        actor: req.user,
        action: 'JOB_POSTED',
        entityType: 'JobPosting',
        entityId: job.jobCode,
        shop: resolvedShop,
        description: `${req.user.fullName} opened job ${job.title} (${resolvedShop}).`,
      });
      await saveDb(req.db);
      res.status(201).json({ job: { ...job, applicantCount: 0 } });
    }
  );

  app.patch(
    '/api/recruitment/jobs/:id',
    requireAuthHelper(),
    authorize('md', 'admin'),
    ensureShopScope,
    async (req, res) => {
      const job = req.db.jobPostings.find((j) => j.id === req.params.id);
      if (!job) return res.status(404).json({ error: 'Job posting not found' });
      if (req.user.role === 'admin' && job.shopCode !== req.user.assignedShop) {
        return res.status(403).json({ error: '403 Forbidden: Cannot modify another shop job posting.' });
      }
      const { title, department, status, openingsCount, salaryRange, description } = req.body || {};
      if (title !== undefined) job.title = String(title).trim();
      if (department !== undefined) job.department = String(department).trim();
      if (status !== undefined && ['Open', 'Paused', 'Closed'].includes(status)) job.status = status;
      if (openingsCount !== undefined) job.openingsCount = Number(openingsCount);
      if (salaryRange !== undefined) job.salaryRange = String(salaryRange).trim();
      if (description !== undefined) job.description = String(description).trim();

      await saveDb(req.db);
      res.json({ job });
    }
  );

  app.get(
    '/api/recruitment/candidates',
    requireAuthHelper(),
    authorize('md', 'admin'),
    ensureShopScope,
    (req, res) => {
      const shopFilter =
        req.user.role === 'md'
          ? req.query.shop
            ? String(req.query.shop).trim().toUpperCase()
            : null
          : req.user.assignedShop;
      const candidates = (req.db.candidates || []).filter(
        (c) => !shopFilter || c.shopCode === shopFilter
      );
      res.json({ candidates });
    }
  );

  app.post(
    '/api/recruitment/candidates',
    requireAuthHelper(),
    authorize('md', 'admin'),
    ensureShopScope,
    async (req, res) => {
      const { fullName, email, phone, jobId, stage, interviewDate, rating, experienceYears, notes } =
        req.body || {};
      const job = req.db.jobPostings.find((j) => j.id === jobId);
      if (!fullName || !email || !job) {
        return res.status(400).json({ error: 'fullName, email, and valid jobId are required' });
      }
      if (req.user.role === 'admin' && job.shopCode !== req.user.assignedShop) {
        return res.status(403).json({
          error: `403 Forbidden: Cannot add candidates to ${job.shopCode}.`,
        });
      }
      const candidate = {
        id: `can-${Date.now().toString(36)}`,
        candidateCode: nextCode(req.db.candidates, 'candidateCode', 'CAN'),
        fullName: String(fullName).trim(),
        email: String(email).trim().toLowerCase(),
        phone: phone ? String(phone).trim() : '',
        jobId: job.id,
        jobTitle: job.title,
        shopCode: job.shopCode,
        department: job.department,
        stage: stage || 'Applied',
        interviewDate: interviewDate || '',
        interviewer: req.user.fullName,
        rating: Number(rating || 4),
        experienceYears: Number(experienceYears || 1),
        notes: notes ? String(notes).trim() : '',
        hiredUserId: null,
        createdAt: getLocalDateString(0),
      };
      req.db.candidates.unshift(candidate);
      appendActivityLog(req.db, {
        actor: req.user,
        action: 'CANDIDATE_ADDED',
        entityType: 'Candidate',
        entityId: candidate.candidateCode,
        shop: job.shopCode,
        description: `${req.user.fullName} added applicant ${candidate.fullName} for ${job.title}.`,
      });
      await saveDb(req.db);
      res.status(201).json({ candidate });
    }
  );

  app.patch(
    '/api/recruitment/candidates/:id',
    requireAuthHelper(),
    authorize('md', 'admin'),
    ensureShopScope,
    async (req, res) => {
      const candidate = req.db.candidates.find((c) => c.id === req.params.id);
      if (!candidate) return res.status(404).json({ error: 'Candidate not found' });
      if (req.user.role === 'admin' && candidate.shopCode !== req.user.assignedShop) {
        return res.status(403).json({ error: '403 Forbidden: Cross-shop candidate access denied.' });
      }
      const { stage, rating, interviewDate, interviewer, notes } = req.body || {};
      const validStages = ['Applied', 'Screening', 'Interview', 'Offer', 'Hired', 'Rejected'];
      if (stage !== undefined) {
        if (!validStages.includes(stage)) return res.status(400).json({ error: 'Invalid stage' });
        candidate.stage = stage;
      }
      if (rating !== undefined) candidate.rating = Number(rating);
      if (interviewDate !== undefined) candidate.interviewDate = String(interviewDate);
      if (interviewer !== undefined) candidate.interviewer = String(interviewer).trim();
      if (notes !== undefined) candidate.notes = String(notes).trim();

      await saveDb(req.db);
      res.json({ candidate });
    }
  );

  app.post(
    '/api/recruitment/candidates/:id/hire',
    requireAuthHelper(),
    authorize('md', 'admin'),
    ensureShopScope,
    async (req, res) => {
      const candidate = req.db.candidates.find((c) => c.id === req.params.id);
      if (!candidate) return res.status(404).json({ error: 'Candidate not found' });
      if (req.user.role === 'admin' && candidate.shopCode !== req.user.assignedShop) {
        return res.status(403).json({ error: '403 Forbidden: Cross-shop hire denied.' });
      }

      candidate.stage = 'Hired';
      let createdEmployee = null;
      const createEmployeeAccount = req.body?.createEmployeeAccount !== false;
      const salary = Number(req.body?.salary || 28000);

      if (
        createEmployeeAccount &&
        !req.db.users.some((u) => u.email.toLowerCase() === candidate.email.toLowerCase())
      ) {
        const shopNum = candidate.shopCode.split('-')[1] || '01';
        const existingCount = req.db.users.filter(
          (u) => u.role === 'worker' && u.assignedShop === candidate.shopCode
        ).length;
        const empId = `EMP-${shopNum}${String(existingCount + 1).padStart(2, '0')}`;
        const activeAdmin = getActiveAdminForShop(req.db, candidate.shopCode);

        createdEmployee = {
          id: `user-emp-${shopNum}-${Date.now().toString(36)}`,
          employeeId: empId,
          fullName: candidate.fullName,
          email: candidate.email,
          passwordHash: hashPassword('password123'),
          pinHash: hashPassword('1234', 8),
          mustChangePassword: false,
          passwordChangedAt: null,
          role: 'worker',
          jobTitle: candidate.jobTitle,
          department: candidate.department || 'Sales & Floor',
          assignedShop: candidate.shopCode,
          reportingAdmin: activeAdmin ? activeAdmin.id : null,
          phone: candidate.phone || '',
          address: '',
          dob: '',
          emergencyContact: '',
          salary,
          avatarUrl: '',
          status: 'Active',
          joinedAt: getLocalDateString(0),
          employmentHistory: [
            {
              date: getLocalDateString(0),
              event: 'Hired via ATS',
              details: `Hired from recruitment pipeline (${candidate.candidateCode}) for ${candidate.shopCode}.`,
              by: req.user.fullName,
            },
          ],
          isDemoData: false,
        };
        req.db.users.push(createdEmployee);
        candidate.hiredUserId = createdEmployee.id;
      }

      // Create onboarding record if not already present
      let onboarding = req.db.onboardingRecords.find((o) => o.candidateId === candidate.id);
      if (!onboarding) {
        onboarding = {
          id: `onb-${Date.now().toString(36)}`,
          onboardingCode: nextCode(req.db.onboardingRecords, 'onboardingCode', 'ONB'),
          employeeId: createdEmployee?.id || candidate.hiredUserId || null,
          candidateId: candidate.id,
          fullName: candidate.fullName,
          email: candidate.email,
          shopCode: candidate.shopCode,
          department: candidate.department,
          jobTitle: candidate.jobTitle,
          startDate: getLocalDateString(0),
          mentorName: req.user.fullName,
          checklist: [
            { id: 'chk-1', title: 'Signed Offer Letter & Policy Acknowledgment', category: 'HR', completed: true },
            { id: 'chk-2', title: 'Aadhaar / PAN KYC Document Verification', category: 'Compliance', completed: false },
            { id: 'chk-3', title: 'Bank Account & Salary Payroll Setup', category: 'Payroll', completed: false },
            { id: 'chk-4', title: 'Store Uniform, Locker & Access Badge Issued', category: 'Facilities', completed: false },
            { id: 'chk-5', title: 'POS Billing & Geofence Punch-In Orientation', category: 'Training', completed: false },
            { id: 'chk-6', title: 'Assigned Shift Schedule & Buddy Handover', category: 'Operations', completed: false },
          ],
          progressPct: 17,
          status: 'In Progress',
          updatedAt: new Date().toISOString(),
        };
        req.db.onboardingRecords.unshift(onboarding);
      }

      appendActivityLog(req.db, {
        actor: req.user,
        action: 'CANDIDATE_HIRED',
        entityType: 'Candidate',
        entityId: candidate.candidateCode,
        shop: candidate.shopCode,
        description: `${req.user.fullName} hired ${candidate.fullName} and created onboarding ${onboarding.onboardingCode}.`,
      });
      await saveDb(req.db);
      res.json({ candidate, onboarding, createdEmployeeId: createdEmployee?.employeeId || null });
    }
  );

  // ================= 4. EMPLOYEE ONBOARDING =================
  app.get('/api/onboarding', requireAuthHelper(), ensureShopScope, (req, res) => {
    const shopFilter =
      req.user.role === 'md'
        ? req.query.shop
          ? String(req.query.shop).trim().toUpperCase()
          : null
        : req.user.assignedShop;

    const records = (req.db.onboardingRecords || []).filter((o) => {
      if (req.user.role === 'worker') {
        return o.employeeId === req.user.id || o.email.toLowerCase() === req.user.email.toLowerCase();
      }
      return !shopFilter || o.shopCode === shopFilter;
    });
    res.json({ onboardingRecords: records });
  });

  app.post(
    '/api/onboarding',
    requireAuthHelper(),
    authorize('md', 'admin'),
    ensureShopScope,
    async (req, res) => {
      const { employeeId, fullName, email, shopCode, department, jobTitle, startDate, mentorName } =
        req.body || {};
      const emp = employeeId ? req.db.users.find((u) => u.id === employeeId) : null;
      const targetShop =
        req.user.role === 'admin'
          ? req.user.assignedShop
          : emp?.assignedShop || findShopByKey(req.db, shopCode)?.shopCode;

      if (!targetShop || (!emp && !fullName)) {
        return res.status(400).json({ error: 'Employee or fullName + shopCode are required' });
      }
      if (req.user.role === 'admin' && emp && emp.assignedShop !== req.user.assignedShop) {
        return res.status(403).json({ error: '403 Forbidden: Cross-shop onboarding creation denied.' });
      }

      const record = {
        id: `onb-${Date.now().toString(36)}`,
        onboardingCode: nextCode(req.db.onboardingRecords, 'onboardingCode', 'ONB'),
        employeeId: emp?.id || null,
        candidateId: null,
        fullName: emp?.fullName || String(fullName).trim(),
        email: emp?.email || String(email || '').trim().toLowerCase(),
        shopCode: targetShop,
        department: emp?.department || department || 'Sales & Floor',
        jobTitle: emp?.jobTitle || jobTitle || 'Retail Associate',
        startDate: startDate || getLocalDateString(0),
        mentorName: mentorName || req.user.fullName,
        checklist: [
          { id: 'chk-1', title: 'Signed Offer Letter & Policy Acknowledgment', category: 'HR', completed: false },
          { id: 'chk-2', title: 'Aadhaar / PAN KYC Document Verification', category: 'Compliance', completed: false },
          { id: 'chk-3', title: 'Bank Account & Salary Payroll Setup', category: 'Payroll', completed: false },
          { id: 'chk-4', title: 'Store Uniform, Locker & Access Badge Issued', category: 'Facilities', completed: false },
          { id: 'chk-5', title: 'POS Billing & Geofence Punch-In Orientation', category: 'Training', completed: false },
          { id: 'chk-6', title: 'Assigned Shift Schedule & Buddy Handover', category: 'Operations', completed: false },
        ],
        progressPct: 0,
        status: 'Not Started',
        updatedAt: new Date().toISOString(),
      };
      req.db.onboardingRecords.unshift(record);
      await saveDb(req.db);
      res.status(201).json({ onboarding: record });
    }
  );

  app.patch(
    '/api/onboarding/:id',
    requireAuthHelper(),
    authorize('md', 'admin'),
    ensureShopScope,
    async (req, res) => {
      const record = req.db.onboardingRecords.find((o) => o.id === req.params.id);
      if (!record) return res.status(404).json({ error: 'Onboarding record not found' });
      if (req.user.role === 'admin' && record.shopCode !== req.user.assignedShop) {
        return res.status(403).json({ error: '403 Forbidden: Cross-shop onboarding update denied.' });
      }
      const { toggleItemId, checklist, mentorName } = req.body || {};
      if (toggleItemId) {
        record.checklist = record.checklist.map((item) =>
          item.id === toggleItemId ? { ...item, completed: !item.completed } : item
        );
      } else if (Array.isArray(checklist)) {
        record.checklist = checklist;
      }
      if (mentorName !== undefined) record.mentorName = String(mentorName).trim();

      const done = record.checklist.filter((c) => c.completed).length;
      record.progressPct =
        record.checklist.length > 0 ? Math.round((done / record.checklist.length) * 100) : 0;
      record.status =
        record.progressPct === 100
          ? 'Completed'
          : record.progressPct > 0
          ? 'In Progress'
          : 'Not Started';
      record.updatedAt = new Date().toISOString();

      await saveDb(req.db);
      res.json({ onboarding: record });
    }
  );

  // ================= 5. PERFORMANCE MANAGEMENT =================
  app.get('/api/performance', requireAuthHelper(), ensureShopScope, (req, res) => {
    const shopFilter =
      req.user.role === 'md'
        ? req.query.shop
          ? String(req.query.shop).trim().toUpperCase()
          : null
        : req.user.assignedShop;

    const reviews = (req.db.performanceReviews || [])
      .filter((r) => {
        if (req.user.role === 'worker') return r.employeeId === req.user.id;
        return !shopFilter || r.shopCode === shopFilter;
      })
      .map((r) => {
        const wAtts = req.db.attendances.filter((a) => a.employee === r.employeeId);
        const presentCnt = wAtts.filter((a) => a.status === 'Present' || a.status === 'Late').length;
        const attRate = wAtts.length > 0 ? Math.round((presentCnt / wAtts.length) * 100) : 90;
        const wTasks = req.db.tasks.filter((t) => t.assignedTo === r.employeeId);
        const doneTasks = wTasks.filter((t) => t.status === 'Completed').length;
        const taskRate = wTasks.length > 0 ? Math.round((doneTasks / wTasks.length) * 100) : 85;
        const avgHours =
          wAtts.length > 0
            ? Number(
                (
                  wAtts.reduce((acc, a) => acc + computeHours(a.checkIn, a.checkOut), 0) /
                  wAtts.length
                ).toFixed(1)
              )
            : 8.4;

        return {
          ...r,
          kpiSummary: {
            attendanceScore: attRate,
            taskCompletionScore: taskRate,
            avgDailyHours: avgHours,
          },
        };
      });

    res.json({ reviews });
  });

  app.post(
    '/api/performance',
    requireAuthHelper(),
    authorize('md', 'admin'),
    ensureShopScope,
    async (req, res) => {
      const { employeeId, cycle, goals } = req.body || {};
      const emp = req.db.users.find((u) => u.id === employeeId && u.role === 'worker');
      if (!emp) return res.status(404).json({ error: 'Employee not found' });
      if (req.user.role === 'admin' && emp.assignedShop !== req.user.assignedShop) {
        return res.status(403).json({ error: '403 Forbidden: Cross-shop review creation denied.' });
      }
      const review = {
        id: `perf-${Date.now().toString(36)}`,
        reviewCode: nextCode(req.db.performanceReviews, 'reviewCode', 'PRF'),
        employeeId: emp.id,
        employeeCode: emp.employeeId,
        employeeName: emp.fullName,
        shopCode: emp.assignedShop,
        department: emp.department,
        cycle: cycle || 'Q4 2026',
        kpiSummary: { attendanceScore: 95, taskCompletionScore: 90, avgDailyHours: 8.5 },
        goals: Array.isArray(goals) && goals.length ? goals : ['Maintain >= 95% shift punctuality', 'Complete assigned branch tasks'],
        selfRating: 0,
        selfComments: '',
        managerRating: 0,
        managerFeedback: '',
        reviewerName: req.user.fullName,
        status: 'Draft',
        updatedAt: new Date().toISOString(),
      };
      req.db.performanceReviews.unshift(review);
      await saveDb(req.db);
      res.status(201).json({ review });
    }
  );

  app.patch('/api/performance/:id', requireAuthHelper(), ensureShopScope, async (req, res) => {
    const review = req.db.performanceReviews.find((r) => r.id === req.params.id);
    if (!review) return res.status(404).json({ error: 'Performance review not found' });

    if (req.user.role === 'worker') {
      if (review.employeeId !== req.user.id) {
        return res.status(403).json({ error: '403 Forbidden: Cannot modify another employee review.' });
      }
      if (req.body?.managerRating !== undefined || req.body?.managerFeedback !== undefined) {
        return res.status(403).json({ error: '403 Forbidden: Employees cannot alter manager ratings.' });
      }
      if (req.body?.selfRating !== undefined) review.selfRating = Number(req.body.selfRating);
      if (req.body?.selfComments !== undefined) review.selfComments = String(req.body.selfComments).trim();
      if (review.status === 'Draft') review.status = 'Self-Submitted';
      review.updatedAt = new Date().toISOString();
      await saveDb(req.db);
      return res.json({ review });
    }

    if (req.user.role === 'admin' && review.shopCode !== req.user.assignedShop) {
      return res.status(403).json({ error: '403 Forbidden: Cross-shop review denied.' });
    }

    const { managerRating, managerFeedback, goals, status } = req.body || {};
    if (managerRating !== undefined) review.managerRating = Number(managerRating);
    if (managerFeedback !== undefined) review.managerFeedback = String(managerFeedback).trim();
    if (Array.isArray(goals)) review.goals = goals;
    if (status !== undefined && ['Draft', 'Self-Submitted', 'Reviewed', 'Finalized'].includes(status)) {
      review.status = status;
    } else if (managerRating !== undefined) {
      review.status = 'Reviewed';
    }
    review.reviewerName = req.user.fullName;
    review.updatedAt = new Date().toISOString();
    await saveDb(req.db);
    res.json({ review });
  });

  // ================= 6. DOCUMENT MANAGEMENT =================
  app.get('/api/documents', requireAuthHelper(), ensureShopScope, (req, res) => {
    const shopFilter =
      req.user.role === 'md'
        ? req.query.shop
          ? String(req.query.shop).trim().toUpperCase()
          : null
        : req.user.assignedShop;

    const documents = (req.db.documents || []).filter((doc) => {
      if (req.user.role === 'worker') {
        return doc.ownerUserId === req.user.id || !doc.shopCode;
      }
      return !shopFilter || !doc.shopCode || doc.shopCode === shopFilter;
    });
    res.json({ documents });
  });

  app.post('/api/documents', requireAuthHelper(), ensureShopScope, async (req, res) => {
    const { title, category, ownerUserId, fileName, notes, expiryDate, isCompanyPolicy } =
      req.body || {};
    if (!title || !category) {
      return res.status(400).json({ error: 'title and category are required' });
    }

    let targetOwner = req.user;
    let targetShop = req.user.assignedShop;
    if (req.user.role !== 'worker' && ownerUserId) {
      const found = req.db.users.find((u) => u.id === ownerUserId);
      if (!found) return res.status(404).json({ error: 'Target user not found' });
      if (req.user.role === 'admin' && found.assignedShop !== req.user.assignedShop) {
        return res.status(403).json({ error: '403 Forbidden: Cannot upload documents for another shop.' });
      }
      targetOwner = found;
      targetShop = found.assignedShop;
    }
    if (req.user.role === 'md' && isCompanyPolicy) {
      targetShop = null;
    }

    const doc = {
      id: `doc-${Date.now().toString(36)}`,
      docCode: nextCode(req.db.documents, 'docCode', 'DOC'),
      title: String(title).trim(),
      category: String(category).trim(),
      ownerUserId: targetOwner.id,
      ownerName: isCompanyPolicy && req.user.role === 'md' ? 'Organization-Wide Policy' : targetOwner.fullName,
      shopCode: targetShop,
      fileName: fileName ? String(fileName).trim() : `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`,
      fileType: 'application/pdf',
      fileSizeKb: 120,
      fileUrl: '',
      notes: notes ? String(notes).trim() : '',
      verificationStatus: req.user.role === 'worker' ? 'Pending Review' : 'Verified',
      verifiedBy: req.user.role === 'worker' ? '' : req.user.fullName,
      expiryDate: expiryDate || '',
      uploadedAt: getLocalDateString(0),
    };
    req.db.documents.unshift(doc);
    appendActivityLog(req.db, {
      actor: req.user,
      action: 'DOCUMENT_CREATED',
      entityType: 'Document',
      entityId: doc.docCode,
      shop: targetShop,
      description: `${req.user.fullName} added document "${doc.title}".`,
    });
    await saveDb(req.db);
    res.status(201).json({ document: doc });
  });

  app.post('/api/documents/upload', requireAuthHelper(), (req, res) => {
    docUpload.single('file')(req, res, async (err) => {
      if (err) return res.status(400).json({ error: err.message });
      if (!req.file) return res.status(400).json({ error: 'No document file uploaded' });

      const { title, category, ownerUserId, notes, expiryDate } = req.body || {};
      let targetOwner = req.user;
      if (req.user.role !== 'worker' && ownerUserId) {
        const found = req.db.users.find((u) => u.id === ownerUserId);
        if (found && (req.user.role === 'md' || found.assignedShop === req.user.assignedShop)) {
          targetOwner = found;
        }
      }

      const doc = {
        id: `doc-${Date.now().toString(36)}`,
        docCode: nextCode(req.db.documents, 'docCode', 'DOC'),
        title: String(title || req.file.originalname).trim(),
        category: String(category || 'ID Proof / KYC').trim(),
        ownerUserId: targetOwner.id,
        ownerName: targetOwner.fullName,
        shopCode: targetOwner.assignedShop,
        fileName: req.file.originalname,
        fileType: req.file.mimetype,
        fileSizeKb: Math.max(1, Math.round(req.file.size / 1024)),
        fileUrl: `/uploads/${req.file.filename}`,
        notes: notes ? String(notes).trim() : '',
        verificationStatus: req.user.role === 'worker' ? 'Pending Review' : 'Verified',
        verifiedBy: req.user.role === 'worker' ? '' : req.user.fullName,
        expiryDate: expiryDate || '',
        uploadedAt: getLocalDateString(0),
      };
      req.db.documents.unshift(doc);
      await saveDb(req.db);
      res.status(201).json({ document: doc });
    });
  });

  app.patch(
    '/api/documents/:id',
    requireAuthHelper(),
    authorize('md', 'admin'),
    ensureShopScope,
    async (req, res) => {
      const doc = req.db.documents.find((d) => d.id === req.params.id);
      if (!doc) return res.status(404).json({ error: 'Document not found' });
      if (req.user.role === 'admin' && doc.shopCode !== req.user.assignedShop) {
        return res.status(403).json({ error: '403 Forbidden: Cannot verify another shop document.' });
      }
      const { verificationStatus, notes } = req.body || {};
      if (verificationStatus && ['Verified', 'Pending Review', 'Rejected'].includes(verificationStatus)) {
        doc.verificationStatus = verificationStatus;
        doc.verifiedBy = req.user.fullName;
      }
      if (notes !== undefined) doc.notes = String(notes).trim();
      await saveDb(req.db);
      res.json({ document: doc });
    }
  );

  app.delete('/api/documents/:id', requireAuthHelper(), ensureShopScope, async (req, res) => {
    const idx = req.db.documents.findIndex((d) => d.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Document not found' });
    const doc = req.db.documents[idx];

    if (req.user.role === 'worker') {
      if (doc.ownerUserId !== req.user.id || doc.verificationStatus === 'Verified') {
        return res.status(403).json({ error: '403 Forbidden: Cannot delete verified or others documents.' });
      }
    } else if (req.user.role === 'admin' && doc.shopCode !== req.user.assignedShop) {
      return res.status(403).json({ error: '403 Forbidden: Cannot delete another shop document.' });
    }

    req.db.documents.splice(idx, 1);
    await saveDb(req.db);
    res.json({ deleted: true, id: doc.id });
  });

  // ================= 7. ROLE & PERMISSION MANAGEMENT =================
  app.get('/api/permissions', requireAuthHelper(), (req, res) => {
    res.json({
      permissions: req.db.rolePermissions || buildDefaultRolePermissions(),
    });
  });

  app.patch('/api/permissions', requireAuthHelper(), authorize('md'), async (req, res) => {
    const incoming = req.body?.permissions;
    if (!incoming || typeof incoming !== 'object') {
      return res.status(400).json({ error: 'permissions object is required' });
    }
    const base = req.db.rolePermissions || buildDefaultRolePermissions();
    // Preserve core RBAC invariants: MD always full; admin always own_shop; worker never manages payroll/others
    if (incoming.admin) {
      for (const mod of Object.keys(base.admin)) {
        if (incoming.admin[mod]) {
          base.admin[mod] = {
            ...base.admin[mod],
            ...incoming.admin[mod],
            scope: 'own_shop',
          };
        }
      }
      base.admin.permissions = { view: true, manage: false, scope: 'own_shop' };
      base.admin.reports.exportOrg = false;
      base.admin.employees.transfer = false;
    }
    if (incoming.worker) {
      for (const mod of Object.keys(base.worker)) {
        if (incoming.worker[mod]) {
          base.worker[mod] = {
            ...base.worker[mod],
            ...incoming.worker[mod],
            scope: base.worker[mod].scope,
          };
        }
      }
      base.worker.employees = { view: false, create: false, edit: false, delete: false, transfer: false, scope: 'self' };
      base.worker.payroll.manage = false;
      base.worker.attendance.fix = false;
      base.worker.leaveRequests.approve = false;
    }

    req.db.rolePermissions = base;
    appendActivityLog(req.db, {
      actor: req.user,
      action: 'PERMISSIONS_UPDATED',
      entityType: 'Permissions',
      entityId: 'RBAC-MATRIX',
      shop: null,
      description: `Owner updated enterprise role & module permission matrix.`,
    });
    await saveDb(req.db);
    res.json({ permissions: req.db.rolePermissions });
  });

  // ================= 8. LIVE ANALYTICS OVERVIEW =================
  app.get('/api/analytics/overview', requireAuthHelper(), ensureShopScope, (req, res) => {
    const shopFilter =
      req.user.role === 'md'
        ? req.query.shop
          ? String(req.query.shop).trim().toUpperCase()
          : null
        : req.user.assignedShop;

    // 7-day attendance trend derived from real attendance logs
    const trend = [];
    for (let offset = -6; offset <= 0; offset += 1) {
      const dStr = getLocalDateString(offset);
      const dayLogs = req.db.attendances.filter((a) => {
        if (req.user.role === 'worker') return a.employee === req.user.id && a.date === dStr;
        return a.date === dStr && (!shopFilter || a.shop === shopFilter);
      });
      trend.push({
        date: dStr,
        label: dStr.slice(5),
        present: dayLogs.filter((a) => a.status === 'Present').length,
        late: dayLogs.filter((a) => a.status === 'Late').length,
        leave: dayLogs.filter((a) => a.status === 'Leave').length,
        absent: dayLogs.filter((a) => a.status === 'Absent').length,
        total: dayLogs.length,
      });
    }

    // Department headcount breakdown
    const scopedUsers = req.db.users.filter((u) => {
      if (u.role === 'md') return !shopFilter;
      return !shopFilter || u.assignedShop === shopFilter;
    });
    const deptMap = new Map();
    for (const u of scopedUsers) {
      const name = u.department || 'Operations';
      deptMap.set(name, (deptMap.get(name) || 0) + 1);
    }
    const departmentBreakdown = Array.from(deptMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    // Recruitment funnel
    const scopedCandidates = (req.db.candidates || []).filter(
      (c) => !shopFilter || c.shopCode === shopFilter
    );
    const stages = ['Applied', 'Screening', 'Interview', 'Offer', 'Hired', 'Rejected'];
    const recruitmentFunnel = stages.map((stage) => ({
      stage,
      count: scopedCandidates.filter((c) => c.stage === stage).length,
    }));

    // Onboarding & Performance summary
    const scopedOnboarding = (req.db.onboardingRecords || []).filter(
      (o) => !shopFilter || o.shopCode === shopFilter
    );
    const avgOnboardingPct =
      scopedOnboarding.length > 0
        ? Math.round(
            scopedOnboarding.reduce((acc, o) => acc + Number(o.progressPct || 0), 0) /
              scopedOnboarding.length
          )
        : 0;

    const scopedReviews = (req.db.performanceReviews || []).filter(
      (r) => !shopFilter || r.shopCode === shopFilter
    );
    const rated = scopedReviews.filter((r) => r.managerRating > 0);
    const avgPerformanceRating =
      rated.length > 0
        ? Number((rated.reduce((acc, r) => acc + r.managerRating, 0) / rated.length).toFixed(1))
        : 0;

    res.json({
      trend,
      departmentBreakdown,
      recruitmentFunnel,
      summary: {
        totalDepartments: (req.db.departments || []).length,
        openJobs: (req.db.jobPostings || []).filter(
          (j) => j.status === 'Open' && (!shopFilter || j.shopCode === shopFilter)
        ).length,
        totalCandidates: scopedCandidates.length,
        avgOnboardingPct,
        avgPerformanceRating,
        pendingDocs: (req.db.documents || []).filter(
          (d) => d.verificationStatus === 'Pending Review' && (!shopFilter || !d.shopCode || d.shopCode === shopFilter)
        ).length,
      },
    });
  });

  // ================= 9. COMPANY HOLIDAYS =================
  app.get('/api/holidays', requireAuth, ensureShopScope, (req, res) => {
    const shopFilter =
      req.user.role === 'md'
        ? req.query.shop
          ? String(req.query.shop).trim().toUpperCase()
          : null
        : req.user.assignedShop;

    const year = req.query.year ? String(req.query.year).trim() : null;
    const holidays = (req.db.holidays || [])
      .filter((h) => (!shopFilter || !h.shopCode || h.shopCode === shopFilter) && (!year || h.date.startsWith(year)))
      .sort((a, b) => (a.date > b.date ? 1 : -1));

    res.json({ holidays });
  });

  app.post('/api/holidays', requireAuth, authorize('md', 'admin'), ensureShopScope, async (req, res) => {
    const { date, name, type, shopCode, description } = req.body || {};
    if (!date || !name) {
      return res.status(400).json({ error: 'Holiday date and name are required' });
    }
    const resolvedShop =
      req.user.role === 'admin'
        ? req.user.assignedShop
        : shopCode
        ? findShopByKey(req.db, shopCode)?.shopCode || null
        : null;

    const holiday = {
      id: `hol-${Date.now().toString(36)}`,
      date: String(date).trim(),
      name: String(name).trim(),
      type: type || 'Company Holiday',
      shopCode: resolvedShop,
      description: description ? String(description).trim() : '',
    };
    if (!Array.isArray(req.db.holidays)) req.db.holidays = [];
    req.db.holidays.push(holiday);
    await saveDb(req.db);
    res.status(201).json({ holiday });
  });

  app.delete('/api/holidays/:id', requireAuth, authorize('md', 'admin'), ensureShopScope, async (req, res) => {
    const idx = (req.db.holidays || []).findIndex((h) => h.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Holiday not found' });
    const h = req.db.holidays[idx];
    if (req.user.role === 'admin' && h.shopCode !== req.user.assignedShop) {
      return res.status(403).json({ error: '403 Forbidden: Cannot delete organization or other shop holidays.' });
    }
    req.db.holidays.splice(idx, 1);
    await saveDb(req.db);
    res.json({ deleted: true, id: h.id });
  });

  // ================= 10. EMPLOYEE PORTAL LIVE SUMMARY =================
  app.get('/api/portal/summary', requireAuth, (req, res) => {
    const monthStr = String(req.query.month || getLocalDateString(0).slice(0, 7));
    const userId = req.user.id;
    const todayStr = getLocalDateString(0);

    // Monthly attendance stats from real DB
    const monthLogs = req.db.attendances.filter(
      (a) => a.employee === userId && String(a.date || '').startsWith(monthStr)
    );
    const present = monthLogs.filter((a) => a.status === 'Present').length;
    const late = monthLogs.filter((a) => a.status === 'Late').length;
    const halfDay = monthLogs.filter((a) => a.status === 'Half Day').length;
    const leave = monthLogs.filter((a) => a.status === 'Leave').length;
    const absent = monthLogs.filter((a) => a.status === 'Absent').length;
    const mispunches = monthLogs.filter((a) => !a.checkOut && a.checkIn && a.status !== 'Leave').length;
    const totalHours = Number(
      monthLogs.reduce((acc, a) => acc + computeRecordHours(a, req.db), 0).toFixed(2)
    );
    const attendancePct =
      monthLogs.length > 0
        ? Math.round(((present + late + halfDay * 0.5) / monthLogs.length) * 100)
        : 0;

    // Leave Balance calculation (annual quotas minus Approved & Pending days in DB)
    const workerReqs = req.db.employeeRequests.filter(
      (r) => r.employee === userId && r.requestType === 'Leave'
    );
    const countLeaveDays = (r) => {
      if (r.isHalfDay) return 0.5;
      const s = new Date(`${r.requestedDate}T00:00:00Z`);
      const e = new Date(`${r.endDate || r.requestedDate}T00:00:00Z`);
      const diff = Math.round((e - s) / 86400000) + 1;
      return Math.max(1, Number.isNaN(diff) ? 1 : diff);
    };

    const quotas = [
      { code: 'CL', name: 'Casual Leave', total: 12 },
      { code: 'EL', name: 'Earned Leave', total: 15 },
      { code: 'SL', name: 'Sick Leave', total: 8 },
      { code: 'LOP', name: 'Loss of Pay', total: 365 },
    ].map((q) => {
      const matching = workerReqs.filter(
        (r) => (r.leaveCategory || 'Casual Leave') === q.name
      );
      const used = matching
        .filter((r) => r.status === 'Approved')
        .reduce((acc, r) => acc + countLeaveDays(r), 0);
      const pending = matching
        .filter((r) => r.status === 'Pending')
        .reduce((acc, r) => acc + countLeaveDays(r), 0);
      const available = Math.max(0, q.total - used - pending);
      return { ...q, used, pending, available };
    });

    // Upcoming holidays
    const holidays = (req.db.holidays || [])
      .filter(
        (h) =>
          h.date >= todayStr &&
          (!h.shopCode || h.shopCode === req.user.assignedShop)
      )
      .sort((a, b) => (a.date > b.date ? 1 : -1));

    // Recent employee activity feed
    const updates = (req.db.activityLogs || [])
      .filter(
        (l) =>
          l.actor === userId ||
          l.entityId === req.user.employeeId ||
          (l.shop === req.user.assignedShop && l.entityType === 'EmployeeRequest')
      )
      .slice(0, 8);

    res.json({
      serverTime: new Date().toISOString(),
      month: monthStr,
      monthStats: {
        totalLogs: monthLogs.length,
        present,
        late,
        halfDay,
        leave,
        absent,
        mispunches,
        totalHours,
        attendancePct,
      },
      leaveBalances: quotas,
      upcomingHolidays: holidays,
      updates,
    });
  });
}

function requireAuthHelper() {
  return requireAuth;
}
