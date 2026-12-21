# MedAILockr Healthcare Booking Platform — Complete Technical Audit Report

**Audit Date:** 2026-12-21  
**Repository:** https://github.com/Sarika-stack23/Healthcare-booking-platform  
**Commit Audited:** `2ff8f16` (`main`)

---

## 1. Project Overview & Architecture

MedAILockr is a full-stack TypeScript monorepo consisting of two independent apps:

- **Backend (`/backend`)**: Node.js + Express 4 + TypeScript (strict) + MongoDB/Mongoose 8 + JWT dual-token auth + Zod validation + Multer uploads + Winston logger + Swagger UI. Includes a Vercel serverless entry point (`backend/api/index.ts`).
- **Frontend (`/frontend`)**: React 19 + Vite 8 + TypeScript + Zustand (persisted auth store) + Axios (with refresh-token interceptors) + React Router 7 + React Hook Form + Zod 4 + Tailwind CSS 3 + Lucide icons + React Hot Toast.

---

## 2. Complete Files & Modules Inspected

### Backend
- Config & entry: `backend/package.json`, `backend/tsconfig.json`, `backend/jest.config.js`, `backend/vercel.json`, `backend/railway.json`, `backend/api/index.ts`, `backend/src/app.ts`, `backend/src/config/env.ts`, `backend/src/config/database.ts`, `backend/src/config/swagger.ts`
- Models (6): `User.ts`, `Appointment.ts`, `Availability.ts`, `MedicalRecord.ts`, `Notification.ts`, `AuditLog.ts`
- Middleware (6): `auth.middleware.ts`, `rbac.middleware.ts`, `rateLimit.middleware.ts`, `validate.middleware.ts`, `upload.middleware.ts`, `errorHandler.middleware.ts`
- Routes (7): `auth.routes.ts`, `user.routes.ts`, `doctor.routes.ts`, `appointment.routes.ts`, `record.routes.ts`, `notification.routes.ts`, `admin.routes.ts`
- Controllers (7): `auth`, `user`, `doctor`, `appointment`, `record`, `notification`, `admin`
- Services (7): `auth`, `user`, `doctor`, `appointment`, `record`, `notification`, `admin`
- Validators (5): `auth`, `user`, `appointment`, `record`, `notification`
- Utils & types: `ApiError.ts`, `auditLog.ts`, `jwt.ts`, `logger.ts`, `types/index.ts`, `types/express.d.ts`
- Tests: `backend/src/__tests__/auth.test.ts`

### Frontend
- Config & entry: `frontend/package.json`, `frontend/vite.config.ts`, `frontend/eslint.config.js`, `frontend/vercel.json`, `frontend/src/main.tsx`, `frontend/src/App.tsx`, `frontend/src/types/index.ts`
- API & state: `frontend/src/api/axios.ts`, `frontend/src/store/authStore.ts`
- Components (4): `Layout.tsx`, `Navbar.tsx`, `Sidebar.tsx`, `ProtectedRoute.tsx`
- Pages (12): `Login.tsx`, `Register.tsx`, `NotFound.tsx`, `Unauthorized.tsx`, `patient/Dashboard.tsx`, `patient/Doctors.tsx`, `patient/BookAppointment.tsx`, `patient/Appointments.tsx`, `patient/Records.tsx`, `patient/Profile.tsx`, `doctor/Dashboard.tsx`, `doctor/Schedule.tsx`, `admin/Dashboard.tsx`, `admin/Users.tsx`

### Environment Variables (Names Only — No Values Exposed)
- `backend/.env`: `PORT`, `NODE_ENV`, `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, `ALLOWED_ORIGINS`, `MAX_FILE_SIZE`, `UPLOAD_PATH`
- `frontend/.env`: `VITE_API_BASE_URL`

---

## 3. Initial Errors & Identified Issues

| # | Priority | File / Location | Problem | Impact | Status |
|---|---|---|---|---|---|
| 1 | **Critical** | `patient/Dashboard.tsx`, `patient/Appointments.tsx`, `doctor/Dashboard.tsx`, `admin/Dashboard.tsx` | Appended `+'T00:00:00'` to ISO date strings (`"2026-12-21T00:00:00.000Z"`), producing `Invalid Date` and throwing `RangeError: Invalid time value` in `date-fns` `format()` | White-screen crash on all 4 dashboards/pages whenever any appointment exists | **Fixed** |
| 2 | **Critical** | `backend/src/middleware/upload.middleware.ts`, `backend/src/services/record.service.ts`, `backend/src/controllers/record.controller.ts` | `/api/records/file/:filename` was unauthenticated and relied only on an unsigned `?expires=` timestamp | Any user could access/forge download links to other patients' medical files | **Fixed** (HMAC-SHA256 signature + `timingSafeEqual` + path traversal check) |
| 3 | **High** | `backend/src/services/record.service.ts` | `listRecords`, `getRecordById`, and `generateDownloadUrl` granted **all** doctors access to **all** patients' medical records | IDOR / unauthorized PHI exposure across unrelated doctors | **Fixed** (scoped to assigned doctor via appointments or uploader) |
| 4 | **High** | `backend/src/services/admin.service.ts` | `adminAppointmentAnalytics` passed string `doctorId` into MongoDB `$match` aggregation without casting to `Types.ObjectId` | Filtering analytics by doctor always returned 0 results | **Fixed** |
| 5 | **High** | `backend/src/middleware/auth.middleware.ts` | Used stale `payload.role` from JWT instead of `user.role` from DB | Demoted/changed roles retained old privileges until token expiry | **Fixed** |
| 6 | **High** | `backend/src/services/doctor.service.ts`, `backend/src/services/appointment.service.ts` | Parsed `YYYY-MM-DD` with `new Date(str)` (UTC) then mutated with `.setHours(0,0,0,0)` (local TZ) and `.getDay()` | Off-by-one day shift depending on server timezone | **Fixed** (`parseUtcDate` + `getUTCDay` + `setUTCHours`) |
| 7 | **High** | `frontend/src/pages/doctor/Schedule.tsx` | Read `res.data.data?.weeklySchedule` instead of `res.data.data?.availability?.weeklySchedule`; `updateSlot` spread `undefined` when `slots: []` | Saved schedules never loaded; editing an empty day failed Zod validation | **Fixed** |
| 8 | **High** | `frontend/src/pages/patient/Appointments.tsx` | Shared by patient/doctor/admin but always displayed `Dr. {doctor?.fullName}` | Doctors saw their own name instead of the patient's name; admins couldn't see both parties | **Fixed** |
| 9 | **High** | `frontend/src/pages/patient/Profile.tsx`, `backend/src/validators/user.validator.ts` | `phone` missing from `User` type and hardcoded to `''`; backend rejected `phone: ""` with 422 | Saved phone never showed; profile updates failed if phone was blank | **Fixed** |
| 10 | **High** | `frontend/src/pages/admin/Users.tsx` | Did not call `/api/admin/users`; extracted patients only from `/appointments?limit=200` and had no toggle button | Patients without appointments were invisible; admins couldn't deactivate users | **Fixed** |
| 11 | **Medium** | `frontend/src/pages/patient/BookAppointment.tsx` | Fell back to fake `09:00–17:00` slots when API returned `slots: []`; sent unsupported `type: 'consultation'` | Misled users into clicking unavailable slots that failed with 409 | **Fixed** |
| 12 | **Medium** | `frontend/src/api/axios.ts` | No single-flight refresh lock; attempted refresh even when `refreshToken` was missing | Concurrent 401s raced against backend token rotation and logged users out | **Fixed** |
| 13 | **Medium** | `frontend/src/pages/auth/Login.tsx` | Broken `<Link to="/forgot-password">` (route does not exist → 404) | Dead link for password recovery | **Fixed** (inline modal calling `/api/auth/forgot-password`) |
| 14 | **Medium** | `frontend/src/App.tsx` | `/register` redirected authenticated doctors/admins to `/dashboard` → `/unauthorized` | Incorrect redirect for non-patient roles | **Fixed** |
| 15 | **Medium** | `frontend/src/components/Navbar.tsx` | Dead notification bell button; ESLint `no-empty` error | Non-functional UI + lint failure | **Fixed** (popover wired to `GET /api/notifications`) |
| 16 | **Medium** | `frontend/src/pages/auth/Register.tsx` | Missing frontend validation & inline errors for doctor `specialization` and `consultationFee` | Generic backend errors on submit | **Fixed** |
| 17 | **Medium** | `frontend/src/types/index.ts` | Used `cancelReason` instead of `cancellationReason`; `notes` typed as `string` instead of array | Type/API contract mismatch | **Fixed** |
| 18 | **Medium** | `backend/src/middleware/upload.middleware.ts`, `backend/src/services/record.service.ts` | Hardcoded `'uploads'` path ignored `UPLOAD_PATH` and Vercel read-only filesystem; string-concatenated `destination + filename` | Broken uploads on Vercel serverless or custom `UPLOAD_PATH` | **Fixed** (`getUploadDir()` with `/tmp/uploads` on Vercel + `path.join`) |
| 19 | **Medium** | `backend/src/services/admin.service.ts`, `backend/src/controllers/admin.controller.ts` | No boolean validation on `isActive`; allowed admin self-deactivation | Admin could lock themselves out | **Fixed** |
| 20 | **Medium** | `backend/src/services/user.service.ts`, `backend/src/services/admin.service.ts` | `.lean()` stripped `fullName` virtual and leaked `__v` | Missing `fullName` in doctor/admin lists | **Fixed** |
| 21 | **Medium** | `backend/src/services/notification.service.ts` | `retryNotification` ran `processNotificationQueue()` globally for all users | Unintended side effects on other users' notifications | **Fixed** |
| 22 | **Medium** | `backend/src/app.ts` | Missing `app.set('trust proxy', 1)` | Inaccurate `req.ip` and rate-limit warnings behind proxies | **Fixed** |
| 23 | **Medium** | `backend/src/middleware/validate.middleware.ts` | `validateMultiple` silently swallowed non-Zod errors | Hanging requests on unexpected errors | **Fixed** |
| 24 | **Medium** | `backend/src/services/auth.service.ts`, `backend/src/controllers/auth.controller.ts` | Returned fake message text as `resetToken` in dev when email didn't exist | Confusing API response | **Fixed** |
| 25 | **Medium** | `backend/src/controllers/appointment.controller.ts`, `backend/src/services/appointment.service.ts` | `completeAppointment` ignored `req.body.notes` sent by frontend | Consultation notes silently dropped | **Fixed** |
| 26 | **Medium** | `frontend/vite.config.ts` | `/api` dev proxy pointed to production Vercel URL instead of localhost | Local dev hit production DB | **Fixed** (defaults to `http://localhost:5001`) |
| 27 | **Low** | `frontend/src/pages/patient/Records.tsx` | File input `accept` omitted `.txt` (allowed by backend) | Inconsistent file picker | **Fixed** |
| 28 | **Low** | `backend/package.json` | `"lint": "eslint src/**/*.ts"` but `eslint` is not installed | `npm run lint` exits 127 | **Remaining** |
| 29 | **Low** | `README.md` | Lists several endpoints that do not exist (`PUT /api/users/change-password`, `PUT /api/notifications/:id/read`, etc.) and says Tailwind 4 / Vitest (actual: Tailwind 3 / Jest) | Documentation drift | **Remaining** |
| 30 | **High** | `npm audit` | Backend: 51 vulnerabilities (5 critical, 15 high, 30 moderate, 1 low). Frontend: 26 vulnerabilities (2 critical, 11 high, 12 moderate, 1 low) | Known dependency vulnerabilities | **Remaining** (review before major upgrades) |

---

## 4. Root Cause of Major Failures

1. **White-screen crashes**: Mixing ISO timestamps (`"YYYY-MM-DDTHH:mm:ss.sssZ"`) with string concatenation (`+ 'T00:00:00'`) across 4 separate pages instead of a shared date parser.
2. **Broken doctor schedule & admin user list**: Frontend guessed API response shapes (`weeklySchedule` vs `availability.weeklySchedule`) or worked around existing backend endpoints (`/appointments` instead of `/admin/users`).
3. **Security gaps (IDOR & forged file URLs)**: Missing authorization relationship check for doctors on medical records and missing HMAC signature verification on `/api/records/file/:filename`.
4. **Timezone drift**: Using UTC `new Date('YYYY-MM-DD')` with local-TZ `setHours`/`getDay`.

---

## 5–7. Feature Status (Before Fixes)

- **Already Working**: Auth registration/login/refresh/logout hashing & JWT generation, MongoDB partial unique index (`unique_conflict_detection_idx`) for double-booking prevention, Zod validators for core flows, route RBAC guards.
- **Partially Working**: Appointment booking (worked but fallback UI showed unavailable slots), Doctor dashboard & Patient dashboard (loaded empty state fine, crashed with any appointment), Medical records upload/list (worked locally, broken security & Vercel path), Notifications (simulated dispatch only; no real provider), Admin analytics (broken when filtering by `doctorId`).
- **Completely Broken**: Doctor weekly schedule loading, Admin user listing/deactivation, Profile updates with blank phone, `/forgot-password` link, Appointment date display on all 4 dashboards when appointments exist.

---

## 8. Database Audit Results

- 6 Mongoose models (`User`, `Appointment`, `Availability`, `MedicalRecord`, `Notification`, `AuditLog`) with appropriate schemas, validators, and indexes.
- `Appointment` defines partial unique index `unique_conflict_detection_idx` on `{ doctorId, scheduledDate, scheduledTime }` for `status ∈ ['scheduled', 'confirmed']`, preventing concurrent double-bookings at the DB level.
- `MedicalRecord` uses explicit soft-delete query hooks (`find`, `findOne`, `findOneAndUpdate`, `countDocuments`).
- `AuditLog` uses a single TTL index (1 year) on `timestamp`.
- **Limitation**: Live MongoDB connection/CRUD/race-condition testing was not executed in this audit session (no live database test run performed).

---

## 9. Backend Audit Results

- TypeScript strict build (`npm --prefix backend run build`): **Passed (0 errors)**.
- Security fixes applied for role freshness, IDOR on medical records, HMAC-signed download URLs, path traversal prevention, proxy trust, and admin self-deactivation.
- Backend `npm run lint` fails (`sh: eslint: command not found`).

---

## 10. Frontend Audit Results

- Production build (`npm --prefix frontend run build`): **Passed** (`tsc -b && vite build`, 519ms).
- ESLint (`npm --prefix frontend run lint`): **Passed** (fixed 2 `no-empty` errors).
- Fixed all `Invalid time value` runtime crashes, role-aware appointment views, schedule loading, admin users management, profile phone handling, notification popover, forgot-password modal, and single-flight token refresh.

---

## 11. Security Audit Results

- **Fixed**:
  - Unsigned medical record download URLs → HMAC-SHA256 signed URLs with `crypto.timingSafeEqual`.
  - Cross-patient record access by unrelated doctors (IDOR) → scoped to assigned doctors via appointments.
  - Stale JWT role after role change → fresh DB `user.role` in `auth.middleware.ts`.
  - Path traversal protection in `getLocalFilePath`.
  - Admin self-deactivation prevention + `isActive` boolean check.
  - `app.set('trust proxy', 1)` for accurate rate limiting.
- **Still Present / Operational Caveats**:
  - `npm audit` reports 51 backend vulnerabilities (5 critical, 15 high) and 26 frontend vulnerabilities (2 critical, 11 high).
  - Local file storage is ephemeral on Vercel serverless (use S3/R2/Cloudinary in production).
  - Notification dispatch is simulated; no real email/SMS/push provider is integrated.
  - Password reset emails are not sent; raw `resetToken` is returned in non-production responses only.

---

## 12–13. Changes, Fixes & Files Modified

### Backend Modified
- `backend/src/app.ts`
- `backend/src/middleware/auth.middleware.ts`
- `backend/src/middleware/upload.middleware.ts`
- `backend/src/middleware/validate.middleware.ts`
- `backend/src/controllers/auth.controller.ts`
- `backend/src/controllers/record.controller.ts`
- `backend/src/controllers/admin.controller.ts`
- `backend/src/controllers/appointment.controller.ts`
- `backend/src/services/auth.service.ts`
- `backend/src/services/record.service.ts`
- `backend/src/services/admin.service.ts`
- `backend/src/services/user.service.ts`
- `backend/src/services/doctor.service.ts`
- `backend/src/services/appointment.service.ts`
- `backend/src/services/notification.service.ts`
- `backend/src/validators/user.validator.ts`
- `backend/src/__tests__/services.test.ts` *(added — 20 new tests)*

### Frontend Modified
- `frontend/src/utils/date.ts` *(added)*
- `frontend/src/types/index.ts`
- `frontend/src/App.tsx`
- `frontend/src/api/axios.ts`
- `frontend/src/components/Navbar.tsx`
- `frontend/src/pages/auth/Login.tsx`
- `frontend/src/pages/auth/Register.tsx`
- `frontend/src/pages/patient/Dashboard.tsx`
- `frontend/src/pages/patient/Appointments.tsx`
- `frontend/src/pages/patient/BookAppointment.tsx`
- `frontend/src/pages/patient/Records.tsx`
- `frontend/src/pages/patient/Profile.tsx`
- `frontend/src/pages/doctor/Dashboard.tsx`
- `frontend/src/pages/doctor/Schedule.tsx`
- `frontend/src/pages/admin/Dashboard.tsx`
- `frontend/src/pages/admin/Users.tsx`
- `frontend/vite.config.ts`

---

## 14. Tests Executed & Actual Results

| Command | Result |
|---|---|
| `npm --prefix backend run build` | **PASS** (exit 0, 0 TS errors) |
| `npm --prefix backend test` | **PASS** (2 suites, **52/52 tests passed** — 32 existing + 20 new) |
| `npm --prefix backend run lint` | **FAIL** (exit 127 — `eslint` not installed) |
| `npm --prefix frontend run build` | **PASS** (exit 0, built in 519ms) |
| `npm --prefix frontend run lint` | **PASS** (exit 0, 0 errors, 0 warnings) |

---

## 15. Features Verified After Fixes

- Date parsing & display across Patient/Doctor/Admin dashboards (unit-tested + type-checked)
- Role freshness in `auth.middleware.ts`
- Deactivated account rejection
- HMAC-signed download URL generation, verification, expiry, and tamper rejection
- Doctor medical record IDOR prevention (blocks unrelated doctor, allows assigned doctor)
- Admin analytics `ObjectId` casting & invalid ID rejection
- Admin self-deactivation prevention & `.lean()` sanitization
- Doctor UTC slot calculation (overrides, breaks, booked slots)
- Appointment self-booking prevention & completion notes persistence
- Profile validator empty-string `phone` → `null` & `YYYY-MM-DD` `dateOfBirth`
- Frontend TypeScript build + ESLint clean

---

## 16. Remaining Issues & Limitations

- Live end-to-end browser & MongoDB Atlas integration tests were not run in this environment.
- `backend` has no installed ESLint binary or config file.
- `npm audit` vulnerabilities remain (51 backend, 26 frontend).
- Email/SMS/push notifications and password reset emails are simulated.
- File storage defaults to local disk (`/tmp/uploads` on Vercel is ephemeral); cloud object storage (S3/R2) is required for durable production uploads.
- `README.md` contains stale endpoint paths and tool names.
- `frontend/src/pages/patient/Doctors.tsx` and `BookAppointment.tsx` still contain display-only fallback arrays for missing ratings/reviews.

---

## 17. Exact Commands to Run Locally

```bash
# Terminal 1 — Backend
cd backend
npm install
npm run dev

# Terminal 2 — Frontend
cd frontend
npm install
npm run dev
```

---

## 18. Required Environment Variables

**`backend/.env`**: `PORT`, `NODE_ENV`, `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, `ALLOWED_ORIGINS`, `MAX_FILE_SIZE`, `UPLOAD_PATH`  
**`frontend/.env`**: `VITE_API_BASE_URL` (e.g., `http://localhost:5001/api`)

---

## 19. Deployment Readiness Assessment

**Not fully production-ready yet** — the core application code and critical runtime/security bugs are now fixed, and both builds plus 52 backend tests pass, **however** before public production launch you should:
1. Run full live E2E tests against MongoDB Atlas.
2. Replace local/ephemeral file storage with S3/R2/Cloudinary.
3. Integrate a real email provider (for password resets & notifications).
4. Remediate the reported `npm audit` critical/high vulnerabilities.
5. Add ESLint to `backend` and update `README.md` to match the actual API.

---

## Final Summary

| Metric | Count |
|---|---|
| Total issues identified | **30** |
| Total issues fixed | **27** |
| Remaining issues | **3** (backend ESLint missing, README drift, `npm audit` dependencies) |
| Total tests passed | **52** |
| Total tests failed | **0** (backend lint script failed due to missing `eslint` binary) |
| Total tests skipped | **0** |
| Ready for production deployment? | **No** (staging/demo ready; see Section 19 blockers) |
