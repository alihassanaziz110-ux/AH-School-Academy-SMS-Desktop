import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { loadDb, saveDb, Role } from './db';

const app = express();
const PORT = process.env.PORT ? Number(process.env.PORT) : 4000;
const JWT_SECRET = process.env.JWT_SECRET || 'ah-school-kacha-khuh-dev-secret';

app.use(cors());
app.use(express.json({ limit: '5mb' }));

interface AuthUser {
  id: string;
  username: string;
  full_name: string;
  role: Role;
  student_id?: string;
}

interface AuthedRequest extends Request {
  user?: AuthUser;
}

function authenticate(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Bearer token' });
    return;
  }
  try {
    const decoded = jwt.verify(header.slice(7), JWT_SECRET) as AuthUser;
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', campus: 'A.H. School & Academy (Kacha Khuh Campus)', time: new Date().toISOString() });
});

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body as { username?: string; password?: string };
  if (!username || !password) {
    res.status(400).json({ error: 'Login ID and password are required' });
    return;
  }
  const db = loadDb();
  const user = db.users.find((u) => u.username.toLowerCase() === username.toLowerCase());
  if (user && bcrypt.compareSync(password, user.password_hash)) {
    const payload: AuthUser = {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
      student_id: user.student_id,
    };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: payload });
    return;
  }

  // Also allow logging in with any staff member's login_id created in Admin portal
  const staffMember = (db.entities.staff || []).find(
    (st) => st.login_id && String(st.login_id).toLowerCase() === username.toLowerCase()
  );
  if (staffMember && String(staffMember.login_password || '123') === password) {
    const mappedRole: Role =
      staffMember.staff_type === 'ADMIN_CLERK'
        ? 'ADMIN_CLERK'
        : staffMember.staff_type === 'ACCOUNTANT'
        ? 'ACCOUNTANT'
        : 'TEACHER';
    const payload: AuthUser = {
      id: `u-${staffMember.id}`,
      username: String(staffMember.login_id),
      full_name: String(staffMember.full_name),
      role: mappedRole,
    };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: payload });
    return;
  }

  // Also allow logging in with any student's unique login_id created in Admin/Clerk portal
  const student = (db.entities.students || []).find(
    (s) => String(s.login_id || '').toLowerCase() === username.toLowerCase()
  );
  if (student && String(student.login_password || '123') === password) {
    const payload: AuthUser = {
      id: `u-${student.id}`,
      username: String(student.login_id),
      full_name: `${student.full_name} (Student/Parent)`,
      role: 'STUDENT_PARENT',
      student_id: student.id,
    };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: payload });
    return;
  }

  res.status(401).json({ error: 'Invalid Login ID or password' });
});

const FINANCIAL_ENTITIES = new Set(['fee_vouchers', 'fee_payments', 'fee_structures', 'expenses', 'payroll_records']);

function isRoleAllowed(role: Role, entityType: string, operation: string): boolean {
  if (role === 'SUPER_ADMIN') return true;
  if (role === 'STUDENT_PARENT') return false;
  if (operation === 'DELETE' && FINANCIAL_ENTITIES.has(entityType)) return false;
  if (role === 'TEACHER') {
    return ['attendance_records', 'notifications', 'homework', 'exam_marks'].includes(entityType);
  }
  if (role === 'ADMIN_CLERK') {
    return ['classes', 'students', 'families', 'fee_vouchers', 'fee_payments', 'notifications', 'events', 'campus_about_leadership', 'attendance_records'].includes(entityType);
  }
  if (role === 'ACCOUNTANT') {
    return ['fee_structures', 'fee_vouchers', 'fee_payments', 'expenses', 'payroll_records'].includes(entityType);
  }
  return false;
}

app.post('/api/sync/push', authenticate, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const { items } = req.body as {
    items: Array<{
      idempotency_key: string;
      entity_type: string;
      entity_id: string;
      operation: 'CREATE' | 'UPDATE' | 'DELETE';
      payload: Record<string, unknown>;
      base_version: number;
      client_timestamp: string;
    }>;
  };

  if (!Array.isArray(items)) {
    res.status(400).json({ error: 'items array required' });
    return;
  }

  const db = loadDb();
  const results: Array<{ idempotency_key: string; status: 'SYNCED' | 'CONFLICT' | 'REJECTED'; server_version?: number; reason?: string }> = [];
  const now = new Date().toISOString();

  for (const item of items) {
    if (db.processed_keys.includes(item.idempotency_key)) {
      results.push({ idempotency_key: item.idempotency_key, status: 'SYNCED' });
      continue;
    }

    if (!isRoleAllowed(user.role, item.entity_type, item.operation)) {
      results.push({
        idempotency_key: item.idempotency_key,
        status: 'REJECTED',
        reason: `Role ${user.role} is not permitted to ${item.operation} ${item.entity_type}`,
      });
      continue;
    }

    if (!db.entities[item.entity_type]) {
      db.entities[item.entity_type] = [];
    }
    const collection = db.entities[item.entity_type];
    const idx = collection.findIndex((r) => r.id === item.entity_id);
    const existing = idx >= 0 ? collection[idx] : undefined;

    if (item.operation === 'UPDATE' && existing && existing.version > item.base_version && FINANCIAL_ENTITIES.has(item.entity_type)) {
      results.push({
        idempotency_key: item.idempotency_key,
        status: 'CONFLICT',
        reason: `Financial record version mismatch (server v${existing.version} vs client v${item.base_version}). Flagged for Super Admin.`,
      });
      continue;
    }

    let nextVersion = 1;
    if (item.operation === 'DELETE') {
      if (idx >= 0) collection.splice(idx, 1);
    } else if (existing) {
      nextVersion = existing.version + 1;
      collection[idx] = { ...existing, ...item.payload, id: item.entity_id, version: nextVersion, updated_at: now };
    } else {
      collection.push({ ...item.payload, id: item.entity_id, version: 1, updated_at: now });
    }

    db.processed_keys.push(item.idempotency_key);
    db.audit_logs.unshift({
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      actor_id: user.id,
      actor_role: user.role,
      entity_type: item.entity_type,
      entity_id: item.entity_id,
      action: item.operation,
      sync_mode: 'OFFLINE_SYNC',
      details: `Synced ${item.operation} on ${item.entity_type}:${item.entity_id}`,
      created_at: now,
    });

    results.push({ idempotency_key: item.idempotency_key, status: 'SYNCED', server_version: nextVersion });
  }

  saveDb(db);
  res.json({ results, server_time: now });
});

app.get('/api/sync/pull', authenticate, (req: AuthedRequest, res: Response) => {
  const since = typeof req.query.since === 'string' ? req.query.since : '';
  const db = loadDb();
  const changes: Record<string, unknown[]> = {};

  for (const [entityType, records] of Object.entries(db.entities)) {
    changes[entityType] = since ? records.filter((r) => r.updated_at > since) : records;
  }

  res.json({ server_time: new Date().toISOString(), changes });
});

app.get('/api/audit-logs', authenticate, (req: AuthedRequest, res: Response) => {
  if (req.user!.role !== 'SUPER_ADMIN' && req.user!.role !== 'ACCOUNTANT') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const db = loadDb();
  res.json({ logs: db.audit_logs.slice(0, 100) });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`A.H. School & Academy Backend API running on http://0.0.0.0:${PORT}`);
});
