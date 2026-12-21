# A.H. School & Academy (Kacha Khuh Campus) — Architecture & Offline-First Sync Protocol

## 1. System Architecture Overview

The system is an **Offline-First Desktop & Mobile School Management System** supporting both **Regular School (Play Group to Matric)** and **Evening Academy / Tuition Batches** under one unified campus platform.

```
+-------------------------------------------------------------------+
|                     Clients (Desktop & Mobile)                    |
|  - Electron Desktop Shell (Windows / Linux)                       |
|  - Capacitor Mobile App (Android / iOS)                           |
|  - React + TypeScript UI + @media print A4/Legal PDF Engine       |
|                                                                   |
|  [Local Embedded DB (SQLite / IndexedDB)] <---> [Sync Engine]     |
|        ^ reads/writes instantaneously                |            |
+------------------------------------------------------|------------+
                                                       | HTTPS / JWT
                                                       | (When Online)
                                                       v
+-------------------------------------------------------------------+
|                     Cloud Backend API (Node.js / Express)         |
|  - JWT Auth & Strict RBAC Middleware                              |
|  - Bidirectional Sync Endpoint (/api/sync/push & /api/sync/pull)  |
|  - Conflict Resolver & Audit Logger                               |
|  - PostgreSQL / SQLite Cloud Database + Daily Automated Backups   |
+-------------------------------------------------------------------+
```

## 2. Offline-First Bidirectional Sync Protocol

### 2.1 Local Write & Outbox Queue
Every create, update, or delete on a client:
1. Writes immediately to the **local embedded database** (`local_store`), updating the UI with zero latency.
2. Appends an operation record to `sync_outbox`:
   - `idempotency_key`: UUID v4 (prevents duplicate processing on retries)
   - `entity_type`: e.g. `students`, `fee_vouchers`, `fee_payments`, `attendance_records`, `notifications`, `events`, `campus_about_leadership`
   - `entity_id`: UUID v4 of the target record
   - `operation`: `CREATE` | `UPDATE` | `DELETE`
   - `payload`: JSON snapshot of changed fields
   - `base_version`: integer version of the record when edited locally
   - `client_timestamp`: ISO-8601 UTC timestamp
   - `sync_status`: `PENDING` | `SYNCED` | `CONFLICT`

### 2.2 Push Phase (`POST /api/sync/push`)
When connectivity is detected (or user clicks **Sync Now**):
1. Client sends all `PENDING` outbox items in chronological order.
2. Server checks `idempotency_key` in `sync_processed_keys`:
   - If already processed, returns `SYNCED` immediately (idempotent).
3. Server validates RBAC permissions for the authenticated user's role.
4. Server compares `base_version` with current server `version` and applies conflict rules:
   - **Financial Ledgers (`fee_payments`, `fee_vouchers`, `expenses`, `payroll_records`):** Server-authoritative. Deletions of paid records by non-Super-Admin are rejected. Concurrent edits to the same voucher/payment are flagged as `CONFLICT` for Super Admin review.
   - **Non-Financial Records (`students`, `attendance_records`, `notifications`, `events`, `homework`, `campus_about_leadership`):** Last-Write-Wins (LWW) using server-verified timestamps, with every overwrite recorded in `audit_logs`. True simultaneous conflicting updates on critical fields can be flagged as `CONFLICT`.
5. Server increments `version`, updates `updated_at`, writes an `audit_logs` entry with `sync_mode = 'OFFLINE_SYNC'` (or `'ONLINE_DIRECT'`), and returns per-item results (`SYNCED` or `CONFLICT`).

### 2.3 Pull Phase (`GET /api/sync/pull?since=<last_synced_at>`)
1. Client requests all records across entities where `updated_at > last_synced_at`.
2. Client merges remote records into its local embedded DB (skipping any record that currently has a local `PENDING` or `CONFLICT` outbox entry so local unsynced work is never silently overwritten).
3. Client updates `last_synced_at` to the server's `server_time`.

### 2.4 Collision-Free Offline Identifiers
- Every record uses a **UUID v4** as its primary key (`id`), generated locally with zero server dependency.
- Human-readable codes (e.g., Roll Numbers `2026-9A-014` or Receipt Numbers `RCP-2026-0042`) are generated locally with a temporary device-prefixed suffix if offline (e.g., `2026-9A-T042`) and reconciled/verified to a sequential campus code on sync.

## 3. Role-Based Access Control (RBAC) Matrix

| Module / Action | Super Admin | Admin / Clerk | Teacher | Student / Parent | Accountant |
|---|---|---|---|---|---|
| Admissions & Student Profiles | Full | Create / Edit | View Assigned | View Own | View |
| Fee Structures & Payroll | Full | View | View Own Slip | View Own Fees | Full |
| Fee Collection & Batch Vouchers | Full | Collect / Print | None | View / Print Own | Full |
| Delete Paid Fee Records | Full | Blocked | Blocked | Blocked | Blocked |
| Attendance (Students) | Full | View / Edit | Mark / Edit | View Own | None |
| Notifications & Events | Full | Create / Edit | Class Alerts | View | View |
| About Us (CEO & Principal Vision) | Full | Edit | View | View | View |
| Conflict Resolution & Audit Logs | Full | None | None | None | View Reports |
