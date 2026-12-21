<div align="center">

# MedAILockr

### Full-Stack Healthcare Appointment Booking Platform

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-22_LTS-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![MongoDB](https://img.shields.io/badge/MongoDB-8.x-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Express](https://img.shields.io/badge/Express-4.x-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow?style=for-the-badge)](./LICENSE)

[![Tests](https://img.shields.io/badge/Tests-52%20Passing-brightgreen?style=flat-square&logo=jest)](./backend/src/__tests__)
[![API Endpoints](https://img.shields.io/badge/API_Endpoints-36-blue?style=flat-square)](./backend/src/routes)
[![Build](https://img.shields.io/badge/Build-Passing-brightgreen?style=flat-square&logo=vite)](./frontend)
[![Deployed](https://img.shields.io/badge/Backend-Vercel-black?style=flat-square&logo=vercel)](https://healthcare-booking-platform-tl1j.vercel.app/health)

A full-stack healthcare booking platform built end-to-end in TypeScript with conflict-free appointment scheduling, role-based access control (Patient / Doctor / Admin), HMAC-signed medical record downloads, and TTL-indexed audit logs.

### Live Links (Verified)

| Service | URL | Status |
|---|---|---|
| **Backend API** | [healthcare-booking-platform-tl1j.vercel.app/api](https://healthcare-booking-platform-tl1j.vercel.app/api) | `HTTP 200` |
| **Health Check** | [healthcare-booking-platform-tl1j.vercel.app/health](https://healthcare-booking-platform-tl1j.vercel.app/health) | `HTTP 200` |
| **Swagger Docs** | [healthcare-booking-platform-tl1j.vercel.app/api/docs](https://healthcare-booking-platform-tl1j.vercel.app/api/docs) | Available (`301` → `/api/docs/`) |
| **Frontend (Vercel)** | `https://healthcare-booking-platform-ten.vercel.app` | Currently returning `HTTP 451` (needs Vercel check/redeploy) |
| **GitHub Repo** | [Sarika-stack23/Healthcare-booking-platform](https://github.com/Sarika-stack23/Healthcare-booking-platform) | `HTTP 200` |

</div>

---

## Key Features

### Patients
- Browse and search doctors by name or specialization.
- View real open time slots (cross-checked against weekly schedule, date overrides, breaks, and existing bookings).
- Book, reschedule, and cancel appointments with reason tracking.
- Upload, list, download (via expiring HMAC-signed URLs), and soft-delete medical records.
- Manage profile details (including optional phone and health profile fields).

### Doctors
- Configure weekly working hours, slot durations, date overrides, and breaks.
- View assigned patient appointments and mark consultations completed with notes.
- Access medical records only for patients they have an appointment with (or records they uploaded).

### Administrators
- View and filter all registered users across roles (`GET /api/admin/users`).
- Activate or deactivate accounts (self-deactivation blocked).
- Inspect appointment/revenue analytics and TTL-indexed audit logs.

---

## Engineering Highlights

| Problem | Solution in MedAILockr |
|---|---|
| **Double-booking race conditions** | Partial unique MongoDB index (`unique_conflict_detection_idx`) on `(doctorId, scheduledDate, scheduledTime)` for active statuses (`scheduled`, `confirmed`). Duplicate requests fail with `E11000` → `409 Conflict`, and cancelled slots free up automatically. |
| **Forged/public medical record links** | Download URLs are signed with **HMAC-SHA256** + expiry timestamp, verified via `crypto.timingSafeEqual`, with path-traversal protection. |
| **Cross-patient data leaks (IDOR)** | Doctors can only list, view, or download records for patients they have an appointment with or records they uploaded. |
| **Stale role privileges in JWT** | Auth middleware checks `isActive` and reads the fresh `user.role` from MongoDB on every request. |
| **Parallel 401 refresh races** | Dual-token auth (15m access / 7d rotating refresh) paired with a single-flight Axios refresh lock so concurrent 401s wait for one refresh call. |
| **Timezone date shifting** | Backend normalizes calendar dates in UTC (`parseUtcDate` / `getUTCDay`), and frontend uses a shared safe parser ([date.ts](./frontend/src/utils/date.ts)). |
| **Accountability & compliance** | Sensitive operations are logged to an immutable, 1-year TTL-indexed `AuditLog` collection. |

---

## System Architecture

```mermaid
graph TB
    subgraph Client["Frontend — React 19 + Vite 8 + TypeScript"]
        UI[Pages & Role Dashboards]
        ZS[Zustand Auth Store]
        AX[Axios + Single-Flight Refresh Lock]
        UI --> ZS
        UI --> AX
    end

    subgraph Server["Backend — Node.js + Express 4 + TypeScript"]
        MW["Middleware<br/>Helmet · CORS · Rate Limit · JWT Auth (DB role) · RBAC · Zod"]
        RT["Routes & Controllers<br/>7 Domains · 36 API Endpoints"]
        SV["Services<br/>Slot Engine · Booking · HMAC Signing · Audit Log · Analytics"]
        DB[(MongoDB + Mongoose 8<br/>6 Models)]
        MW --> RT --> SV --> DB
    end

    AX -->|HTTPS + Bearer Token| MW
```

### Booking Conflict Flow

```mermaid
sequenceDiagram
    participant P1 as Patient A
    participant P2 as Patient B
    participant API as Express API
    participant DB as MongoDB

    P1->>API: POST /api/appointments (09:00)
    P2->>API: POST /api/appointments (09:00)
    API->>DB: Insert with partial unique index
    DB-->>API: Patient A inserted
    DB-->>API: Patient B E11000 duplicate key
    API-->>P1: 201 Appointment booked
    API-->>P2: 409 Conflict — slot already booked
```

---

## Project Structure

```text
Healthcare-booking-platform/
├── backend/
│   ├── api/index.ts                 # Vercel serverless entry point
│   ├── src/
│   │   ├── app.ts                   # Express app, middleware, health & root routes
│   │   ├── config/                  # env.ts, database.ts, swagger.ts
│   │   ├── controllers/             # 7 thin HTTP controllers
│   │   ├── middleware/              # auth, rbac, rateLimit, upload, validate, errorHandler
│   │   ├── models/                  # User, Appointment, Availability, MedicalRecord, Notification, AuditLog
│   │   ├── routes/                  # 7 Express routers (36 endpoints)
│   │   ├── services/                # Business logic layer
│   │   ├── validators/              # Zod request schemas
│   │   ├── utils/                   # ApiError, auditLog, jwt, logger
│   │   ├── types/                   # Shared TS interfaces & Express augmentation
│   │   └── __tests__/               # Jest tests (auth.test.ts, services.test.ts — 52 tests)
│   ├── vercel.json
│   ├── jest.config.js
│   └── tsconfig.json
├── frontend/
│   ├── src/
│   │   ├── api/axios.ts             # Axios client + single-flight token refresh
│   │   ├── store/authStore.ts       # Persisted Zustand auth store
│   │   ├── utils/date.ts            # Safe date parsing & display name helpers
│   │   ├── components/              # Layout, Navbar, Sidebar, ProtectedRoute
│   │   ├── pages/
│   │   │   ├── auth/                # Login (with forgot-password modal), Register
│   │   │   ├── patient/             # Dashboard, Doctors, BookAppointment, Appointments, Records, Profile
│   │   │   ├── doctor/              # Dashboard, Schedule
│   │   │   └── admin/               # Dashboard, Users
│   │   ├── types/index.ts
│   │   └── App.tsx
│   ├── vite.config.ts
│   └── vercel.json
├── PROJECT_AUDIT_REPORT.md          # Full audit findings & verification results
└── LICENSE
```

---

## API Reference (36 Endpoints)

All endpoints are prefixed with `/api`. Utility routes at root: `GET /`, `GET /health`, `GET /ready`, `GET /api`, `GET /api/docs`, `GET /api/docs.json`.

### Authentication (6)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/auth/register` | Public | Register patient or doctor |
| `POST` | `/auth/login` | Public | Login and get access + refresh tokens |
| `POST` | `/auth/refresh` | Public | Rotate refresh token and issue new pair |
| `POST` | `/auth/logout` | Auth | Increment `tokenVersion` to revoke tokens |
| `POST` | `/auth/forgot-password` | Public | Request password reset token |
| `POST` | `/auth/reset-password/:token` | Public | Reset password with token |

### Users (4)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/users/profile` | Auth | Get current user profile |
| `PUT` | `/users/profile` | Auth | Update current user profile |
| `GET` | `/users/doctors` | Auth | List active doctors (filter, search, sort) |
| `GET` | `/users/doctors/:id` | Auth | Get doctor details |

### Doctors & Availability (5)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/doctors/:doctorId/availability` | Auth | Get doctor availability config |
| `GET` | `/doctors/:doctorId/available-slots?date=YYYY-MM-DD` | Auth | Get open slots for a date |
| `POST` | `/doctors/:doctorId/availability/weekly` | Doctor / Admin (self) | Set weekly schedule & slot duration |
| `POST` | `/doctors/:doctorId/availability/overrides` | Doctor / Admin (self) | Add date-specific override |
| `PUT` | `/doctors/:doctorId/availability/breaks` | Doctor / Admin (self) | Replace break times |

### Appointments (6)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/appointments` | Auth | List appointments (role-scoped, paginated) |
| `POST` | `/appointments` | Patient | Book appointment |
| `GET` | `/appointments/:id` | Auth | Get appointment details |
| `PUT` | `/appointments/:id/reschedule` | Patient / Doctor / Admin | Reschedule appointment |
| `PUT` | `/appointments/:id/cancel` | Patient / Doctor / Admin | Cancel with reason |
| `PUT` | `/appointments/:id/complete` | Doctor | Mark completed (with optional notes) |

### Medical Records (6)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/records/file/:filename?expires=...&sig=...` | HMAC Signed | Download file (verified signature + expiry) |
| `POST` | `/records/upload` | Auth | Upload medical record (multipart, max 10MB) |
| `GET` | `/records` | Auth | List records (role & relationship scoped) |
| `GET` | `/records/:id` | Auth | Get record metadata |
| `GET` | `/records/:id/download` | Auth | Generate expiring HMAC-signed URL |
| `DELETE` | `/records/:id` | Uploader / Admin | Soft delete (hard delete for admin `?hard=true`) |

### Notifications (5)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/notifications/send` | Doctor / Admin | Queue a notification |
| `GET` | `/notifications` | Auth | List current user's notifications |
| `GET` | `/notifications/:id` | Auth | Get single notification |
| `POST` | `/notifications/:id/retry` | Auth | Retry a failed notification |
| `POST` | `/notifications/queue/process` | Admin | Manually process pending queue |

### Admin (4)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/admin/users` | Admin | List all users (filter, search, paginate) |
| `PATCH` | `/admin/users/:id/toggle` | Admin | Activate / deactivate user (not self) |
| `GET` | `/admin/analytics/appointments` | Admin | Status, doctor, daily volume & revenue stats |
| `GET` | `/admin/audit-logs` | Admin | Paginated audit logs |

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Backend** | Node.js 22, Express 4, TypeScript 5 (strict), MongoDB + Mongoose 8, JWT, bcryptjs (12 rounds), Zod 3, Multer, Winston, Helmet, CORS, express-rate-limit, Swagger UI, Jest + ts-jest |
| **Frontend** | React 19, Vite 8, TypeScript 5.9, React Router 7, Zustand 5, Axios, React Hook Form, Zod 4, Tailwind CSS 3, Lucide React, React Hot Toast, date-fns |
| **Hosting** | Vercel (serverless backend + SPA frontend), MongoDB Atlas |

---

## Local Setup

### Prerequisites
- Node.js 18+ (22 LTS recommended)
- MongoDB running locally (e.g. `mongod`) or a MongoDB Atlas URI

### 1. Clone & Install

```bash
git clone https://github.com/Sarika-stack23/Healthcare-booking-platform.git
cd Healthcare-booking-platform

cd backend && npm install
cd ../frontend && npm install
```

### 2. Environment Variables

`backend/.env`:
```env
PORT=5001
NODE_ENV=development
MONGODB_URI=mongodb://localhost:27017/medailockr
JWT_ACCESS_SECRET=your-long-random-access-secret
JWT_REFRESH_SECRET=your-long-random-refresh-secret
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d
ALLOWED_ORIGINS=http://localhost:5173
MAX_FILE_SIZE=10485760
UPLOAD_PATH=uploads/
```

`frontend/.env`:
```env
VITE_API_BASE_URL=http://localhost:5001/api
```

### 3. Run Locally

```bash
# Terminal 1 — Backend (http://localhost:5001)
cd backend && npm run dev

# Terminal 2 — Frontend (http://localhost:5173)
cd frontend && npm run dev
```

### 4. Verify Build, Tests & Lint

```bash
npm --prefix backend run build
npm --prefix backend test       # 52/52 Jest tests
npm --prefix frontend run build
npm --prefix frontend run lint
```

---

## Current Known Limitations

- Local file uploads are ephemeral on Vercel serverless — use S3/R2/Cloudinary for durable production storage.
- Notification dispatch and password-reset emails are simulated (no SendGrid/Twilio provider configured yet).
- `backend` defines a `lint` script but does not yet have `eslint` installed in `devDependencies`.
- The Vercel frontend URL (`healthcare-booking-platform-ten.vercel.app`) currently returns `HTTP 451` and needs review/redeployment in Vercel.
- See [PROJECT_AUDIT_REPORT.md](./PROJECT_AUDIT_REPORT.md) for the full audit history and `npm audit` findings.

---

## License

MIT — see [LICENSE](./LICENSE).
