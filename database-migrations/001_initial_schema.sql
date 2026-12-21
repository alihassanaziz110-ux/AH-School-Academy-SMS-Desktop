-- A.H. School & Academy (Kacha Khuh Campus)
-- Core Database Schema (PostgreSQL & SQLite compatible)

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('SUPER_ADMIN', 'ADMIN_CLERK', 'TEACHER', 'STUDENT_PARENT', 'ACCOUNTANT')),
  phone TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS families (
  id TEXT PRIMARY KEY,
  guardian_name TEXT NOT NULL,
  guardian_cnic TEXT,
  primary_phone TEXT NOT NULL,
  secondary_phone TEXT,
  whatsapp_enabled INTEGER NOT NULL DEFAULT 1,
  address TEXT,
  sibling_discount_percent REAL NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS students (
  id TEXT PRIMARY KEY,
  family_id TEXT REFERENCES families(id),
  registration_id TEXT UNIQUE NOT NULL,
  roll_number TEXT NOT NULL,
  full_name TEXT NOT NULL,
  b_form_cnic TEXT,
  date_of_birth TEXT,
  gender TEXT CHECK (gender IN ('Male', 'Female', 'Other')),
  track TEXT NOT NULL CHECK (track IN ('REGULAR_SCHOOL', 'EVENING_ACADEMY', 'BOTH')),
  session_year TEXT NOT NULL,
  class_name TEXT NOT NULL,
  section TEXT NOT NULL,
  academy_batch TEXT,
  previous_school TEXT,
  photo_url TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'TRANSFERRED', 'DROPPED', 'ALUMNI')),
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS fee_structures (
  id TEXT PRIMARY KEY,
  session_year TEXT NOT NULL,
  track TEXT NOT NULL CHECK (track IN ('REGULAR_SCHOOL', 'EVENING_ACADEMY')),
  class_name TEXT NOT NULL,
  tuition_fee REAL NOT NULL DEFAULT 0,
  admission_fee REAL NOT NULL DEFAULT 0,
  exam_fee REAL NOT NULL DEFAULT 0,
  lab_computer_fee REAL NOT NULL DEFAULT 0,
  annual_charges REAL NOT NULL DEFAULT 0,
  late_fee_per_day REAL NOT NULL DEFAULT 50,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS fee_vouchers (
  id TEXT PRIMARY KEY,
  voucher_number TEXT UNIQUE NOT NULL,
  student_id TEXT NOT NULL REFERENCES students(id),
  session_year TEXT NOT NULL,
  track TEXT NOT NULL,
  class_name TEXT NOT NULL,
  section TEXT NOT NULL,
  billing_month TEXT NOT NULL,
  due_date TEXT NOT NULL,
  tuition_amount REAL NOT NULL DEFAULT 0,
  other_charges REAL NOT NULL DEFAULT 0,
  arrears_carried_forward REAL NOT NULL DEFAULT 0,
  discount_amount REAL NOT NULL DEFAULT 0,
  late_fee REAL NOT NULL DEFAULT 0,
  total_payable REAL NOT NULL,
  paid_amount REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'UNPAID' CHECK (status IN ('UNPAID', 'PARTIAL', 'PAID')),
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS fee_payments (
  id TEXT PRIMARY KEY,
  receipt_number TEXT UNIQUE NOT NULL,
  voucher_id TEXT NOT NULL REFERENCES fee_vouchers(id),
  student_id TEXT NOT NULL REFERENCES students(id),
  amount_paid REAL NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'CASH',
  collected_by TEXT NOT NULL,
  notes TEXT,
  paid_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  amount REAL NOT NULL,
  expense_date TEXT NOT NULL,
  recorded_by TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS attendance_records (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(id),
  attendance_date TEXT NOT NULL,
  track TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PRESENT', 'ABSENT', 'LEAVE', 'LATE')),
  marked_by TEXT NOT NULL,
  whatsapp_alert_queued INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('ADMIN', 'TEACHER')),
  sender_name TEXT NOT NULL,
  target_audience TEXT NOT NULL, -- 'ALL', 'CLASS:9A', or 'STUDENT:<id>'
  priority TEXT NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('NORMAL', 'URGENT')),
  is_read INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  event_date TEXT NOT NULL,
  event_time TEXT NOT NULL,
  venue TEXT NOT NULL,
  description TEXT NOT NULL,
  poster_url TEXT,
  category TEXT NOT NULL DEFAULT 'ACADEMIC',
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS campus_about_leadership (
  id TEXT PRIMARY KEY,
  campus_name TEXT NOT NULL,
  campus_address TEXT NOT NULL,
  campus_phone TEXT NOT NULL,
  mission_statement TEXT NOT NULL,
  ceo_name TEXT NOT NULL,
  ceo_title TEXT NOT NULL,
  ceo_vision TEXT NOT NULL,
  ceo_photo_url TEXT,
  principal_name TEXT NOT NULL,
  principal_title TEXT NOT NULL,
  principal_vision TEXT NOT NULL,
  principal_photo_url TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS homework (
  id TEXT PRIMARY KEY,
  class_name TEXT NOT NULL,
  section TEXT NOT NULL,
  subject TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  due_date TEXT NOT NULL,
  assigned_by TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS exam_marks (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(id),
  exam_name TEXT NOT NULL,
  subject_en TEXT NOT NULL,
  subject_ur TEXT,
  total_marks REAL NOT NULL,
  obtained_marks REAL NOT NULL,
  grade TEXT NOT NULL,
  remarks TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  sync_mode TEXT NOT NULL CHECK (sync_mode IN ('ONLINE_DIRECT', 'OFFLINE_SYNC')),
  details TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_outbox (
  idempotency_key TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  operation TEXT NOT NULL CHECK (operation IN ('CREATE', 'UPDATE', 'DELETE')),
  payload TEXT NOT NULL,
  base_version INTEGER NOT NULL DEFAULT 1,
  client_timestamp TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (sync_status IN ('PENDING', 'SYNCED', 'CONFLICT'))
);
