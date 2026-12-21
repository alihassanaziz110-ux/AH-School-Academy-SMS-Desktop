# A.H. School & Academy SMS — Windows Desktop Application

Offline-first **School Management System** for **A.H. School & Academy (Kacha Khuh Campus)**. This repository contains the Windows desktop (Electron) application and the full system modules used by it (web/mobile client UI, backend API, sync engine, and database migrations).

## Overview

This system manages both:
- **Regular School** (Play Group to Matric)
- **Evening Academy / Tuition Batches**

It is designed as an **offline-first** app: users can work locally with fast response, then sync data to the cloud/backend when connectivity is available.

## Key features

- **Role-based access (RBAC):** Super Admin, Admin/Clerk, Teacher, Accountant, Student/Parent Portal
- **Student & campus management:** student records, classes/sections, campus/leadership info
- **Attendance & academics:** attendance records, homework, events/notifications
- **Fee management:** whole-class 3-part fee challan printing (A4/Legal), fee vouchers/payments tracking
- **Offline-first sync:** local outbox queue + push/pull sync with conflict handling
- **Auditability:** sync operations logged (including offline sync mode)
- **Windows desktop packaging:** Electron shell + NSIS installer build

## Project structure

```text
sms/
├── desktop-shell/        # Electron Windows desktop shell (packages client build into .exe installer)
├── client-web-mobile/    # React + TypeScript + Vite app (UI used by desktop/web/mobile)
├── backend-api/          # Node.js + Express + TypeScript API (auth, RBAC, sync endpoints)
├── sync-engine/          # Shared TypeScript offline sync/outbox engine
├── database-migrations/  # SQL schema and seed data
├── docs/                 # Architecture and sync protocol documentation
├── build-exe.ps1         # Windows build helper script
├── start-server.bat      # Local backend start helper
└── README.md
```

## Tech stack

- **Desktop:** Electron, electron-builder (NSIS)
- **Frontend:** React 18, TypeScript, Vite
- **Backend:** Node.js, Express, TypeScript, JWT auth
- **Sync:** Custom offline-first outbox + bidirectional push/pull sync
- **Database:** SQL migrations (schema/seed provided in `database-migrations/`)

## Run locally (development)

### 1) Start backend API
```powershell
cd backend-api
npm install
npm run dev
```
API runs at `http://localhost:4000`.

### 2) Start client app (web/dev)
```powershell
cd client-web-mobile
npm install
npm run dev
```
Open `http://localhost:5173`.

### 3) Run desktop shell (Electron)
```powershell
cd desktop-shell
npm install
npm start
```

## Build Windows installer (EXE)
```powershell
cd desktop-shell
npm install
npm run build:win
```

## Documentation
- See `docs/ARCHITECTURE_AND_SYNC.md` for offline-first sync protocol, conflict resolution, and RBAC details.

## Notes
- This repo is the **Windows desktop/full-system** version.
- The mobile Android app is published in a separate repository (mobile version of the same SMS client).
