import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';

export type Role = 'SUPER_ADMIN' | 'ADMIN_CLERK' | 'TEACHER' | 'STUDENT_PARENT' | 'ACCOUNTANT';

export interface UserRecord {
  id: string;
  username: string;
  password_hash: string;
  full_name: string;
  role: Role;
  student_id?: string;
}

export interface DbState {
  users: UserRecord[];
  processed_keys: string[];
  audit_logs: Array<Record<string, unknown>>;
  entities: Record<string, Array<Record<string, unknown> & { id: string; version: number; updated_at: string }>>;
}

const DATA_FILE = path.join(__dirname, '..', 'data', 'db.json');

function createSeedState(): DbState {
  const now = new Date().toISOString();
  const adminHash = bcrypt.hashSync('admin51214', 8);

  return {
    users: [
      { id: 'u-super', username: 'abdulaziz@admin', password_hash: adminHash, full_name: 'Abdul Aziz (Super Admin)', role: 'SUPER_ADMIN' },
    ],
    processed_keys: [],
    audit_logs: [],
    entities: {
      staff: [],
      classes: [],
      families: [],
      students: [],
      fee_structures: [],
      fee_vouchers: [],
      fee_payments: [],
      expenses: [],
      payroll_records: [],
      timetable: [],
      attendance_records: [],
      notifications: [],
      events: [],
      homework: [],
      exam_marks: [],
      campus_about_leadership: [
        {
          id: 'campus-kacha-khuh-01',
          campus_name: 'A.H. School & Academy (Kacha Khuh Campus)',
          campus_address: 'Main GT Road, Kacha Khuh, District Khanewal',
          campus_phone: '+92-300-1234567',
          mission_statement:
            'To deliver disciplined, modern, and character-driven education from Play Group to Matric alongside focused Evening Academy coaching for every learner in Kacha Khuh.',
          ceo_name: 'Ch. Amir Hussain',
          ceo_title: 'Chief Executive Officer (CEO)',
          ceo_vision:
            'Our vision is to bridge quality urban-standard education with Kacha Khuh through technology, strong moral values, and dedicated mentorship so every child can compete nationally.',
          principal_name: 'Prof. Tariq Mehmood',
          principal_title: 'Principal',
          principal_vision:
            'At A.H. School & Academy, we believe in consistent daily effort, conceptual clarity, and close partnership with parents to nurture confident, responsible citizens.',
          version: 1,
          updated_at: now,
        },
      ],
    },
  };
}

export function loadDb(): DbState {
  if (!fs.existsSync(DATA_FILE)) {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    const seed = createSeedState();
    fs.writeFileSync(DATA_FILE, JSON.stringify(seed, null, 2));
    return seed;
  }
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) as DbState;
}

export function saveDb(db: DbState): void {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
}
