<<<<<<< HEAD
# Tech HRMS — Multi-Branch Workforce System (`MD → HR → Developer`)

A responsive, role-based Human Resource Management System built with a **3-tier hierarchy (`MD → HR → Developer`)** across 10 branches and **strict `branch_id` shop-only isolation**.

## Organization Hierarchy
1. **Level 1 — Managing Director (`MD`):** Top-level executive (`md@techhrms.com`) viewing the interactive `MD → HR → Developer` org tree and consolidated metrics across all 10 branches.
2. **Level 2 — HR Managers (`HR 01` – `HR 10`):** Assigned one per branch (`hr01@techhrms.com` … `hr10@techhrms.com`), reporting to MD. Manage only their own shop's Developers, attendance, daily work reviews, and Individual Shop PDF Report.
3. **Level 3 — Developers (`dev0101@techhrms.com` … `dev1009@techhrms.com`):** Report to their shop's HR. Log into their assigned shop only, submit daily tasks/hours, and view their own history.

## Strict Shop-Only Login & Data Isolation
- **Shop 02 HR or Developers CANNOT log into Shop 01** (and vice versa): `POST /api/auth/login` validates both role and exact `branch_id`, returning `403 Forbidden` on any cross-shop attempt.
- All backend queries (`SELECT`, `UPDATE`, `DELETE`, attendance, reviews, PDF exports) filter strictly by `req.user.branch_id` from the verified JWT token.

## Demo Credentials (Password: `password123`)
- **MD (Top Level):** `md@techhrms.com`
- **Shop 01 HR (`branch-01`):** `hr01@techhrms.com`
- **Shop 02 HR (`branch-02`):** `hr02@techhrms.com` (through `hr10@techhrms.com`)
- **Shop 01 Developer (`branch-01`):** `dev0101@techhrms.com`
- **Shop 02 Developer (`branch-02`):** `dev0201@techhrms.com`

## Setup & Running Locally
```powershell
cd "c:\Users\rpjee\Downloads\valar tech\tech-hrms"
npm run install:all
npm run dev
```
- Frontend: `http://localhost:5173`
- API: `http://localhost:5000`
=======
# valar-project
>>>>>>> 5cce37c8f993fe500ceb5830c64e30799b0447ff
