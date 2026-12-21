import React, { useEffect, useState } from 'react';
import {
  Printer, Users, CreditCard, Bell, Calendar,
  Info, BookOpen, CheckCircle, AlertTriangle, LogOut, Plus, Edit3, DollarSign, Layers, Briefcase, Award, ClipboardList, Clock, Trash2, Key, Menu, X, User as UserIcon
} from 'lucide-react';
import { generateUUID, Role, EntityType, SyncOperation } from '../../sync-engine/src';
import { localAdapter, syncEngine, getSavedApiUrl, saveApiUrl } from './localStore';
import {
  clearFirebaseConfig,
  firebaseSignIn,
  firebaseSignOutUser,
  getSavedFirebaseConfig,
  isFirebaseEnabled,
  provisionFirebaseAccount,
  saveFirebaseConfig,
  subscribeFirestoreCollections,
  writeEntityToFirestore,
} from './firebaseService';
import { FeeChallanPrint, FeeVoucher } from './components/FeeChallanPrint';
import { IdCardPrint, IdCardPerson } from './components/IdCardPrint';
import { QrAttendanceScanner } from './components/QrAttendanceScanner';
import { printElementById } from './utils/printHelper';

interface User {
  id: string;
  username: string;
  full_name: string;
  role: Role;
  student_id?: string;
  photo_url?: string;
}

const OFFLINE_STAFF_USERS: Record<string, { user: User; pass: string }> = {
  'abdulaziz@admin': { user: { id: 'u-super', username: 'abdulaziz@admin', full_name: 'Abdul Aziz (Super Admin)', role: 'SUPER_ADMIN' }, pass: 'admin51214' },
};

function generateUniquePassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'AH';
  for (let i = 0; i < 5; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

function ensureOfflineSeed() {
  if (!localStorage.getItem('ah_sms_prod_clean_v1')) {
    const keysToClear = [
      'staff', 'classes', 'families', 'students', 'fee_structures',
      'fee_vouchers', 'fee_payments', 'expenses', 'payroll_records',
      'timetable', 'attendance_records', 'notifications', 'events',
      'homework', 'exam_marks',
    ];
    keysToClear.forEach((k) => localAdapter.setEntityCollection(k as any, []));
    localAdapter.saveOutbox([]);
    localStorage.setItem('ah_sms_prod_clean_v1', '1');
  }

  if (localAdapter.getEntityCollection('campus_about_leadership').length === 0) {
    localAdapter.setEntityCollection('campus_about_leadership', [
      {
        id: 'campus-kacha-khuh-01',
        campus_name: 'A.H. School & Academy (Kacha Khuh Campus)',
        campus_address: 'Main GT Road, Kacha Khuh, District Khanewal',
        campus_phone: '+92-300-1234567',
        mission_statement: 'To deliver disciplined, modern, and character-driven education from Play Group to Matric alongside focused Evening Academy coaching for every learner in Kacha Khuh.',
        ceo_name: 'Ch. Amir Hussain',
        ceo_title: 'Chief Executive Officer (CEO)',
        ceo_vision: 'Our vision is to bridge quality urban-standard education with Kacha Khuh through technology, strong moral values, and dedicated mentorship so every child can compete nationally.',
        principal_name: 'Prof. Tariq Mehmood',
        principal_title: 'Principal',
        principal_vision: 'At A.H. School & Academy, we believe in consistent daily effort, conceptual clarity, and close partnership with parents to nurture confident, responsible citizens.',
      },
    ]);
  }
}

const AUTH_USER_KEY = 'ah_sms_auth_user';
const AUTH_TOKEN_KEY = 'ah_sms_auth_token';

export function App() {
  ensureOfflineSeed();

  const [user, setUser] = useState<User | null>(() => {
    const raw = localStorage.getItem(AUTH_USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  });
  const [token, setToken] = useState<string>(() => localStorage.getItem(AUTH_TOKEN_KEY) || '');
  const [apiUrl, setApiUrl] = useState<string>(() => getSavedApiUrl());
  const [showSyncSettings, setShowSyncSettings] = useState<boolean>(false);
  const [serverStatusMsg, setServerStatusMsg] = useState<string>('');
  const [firebaseConnected, setFirebaseConnected] = useState<boolean>(() => isFirebaseEnabled());
  const [fbConfigJson, setFbConfigJson] = useState<string>(() => {
    const cfg = getSavedFirebaseConfig();
    return cfg ? JSON.stringify(cfg, null, 2) : '';
  });
  const [fbMsg, setFbMsg] = useState<string>('');
  const [loginId, setLoginId] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginError, setLoginError] = useState('');

  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [pendingCount, setPendingCount] = useState<number>(syncEngine.getPendingCount());
  const [conflictCount, setConflictCount] = useState<number>(syncEngine.getConflictCount());
  const [activeTab, setActiveTab] = useState<string>(() => {
    const raw = localStorage.getItem(AUTH_USER_KEY);
    if (!raw) return 'dashboard';
    const parsed = JSON.parse(raw) as User;
    return parsed.role === 'STUDENT_PARENT' ? 'portal-fees' : 'dashboard';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const navigateTab = (tab: string) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  // Local-first collections
  const [classes, setClasses] = useState<any[]>(() => localAdapter.getEntityCollection('classes'));
  const [students, setStudents] = useState<any[]>(() => localAdapter.getEntityCollection('students'));
  const [staffList, setStaffList] = useState<any[]>(() => localAdapter.getEntityCollection('staff'));
  const [vouchers, setVouchers] = useState<FeeVoucher[]>(() => localAdapter.getEntityCollection('fee_vouchers'));
  const [payments, setPayments] = useState<any[]>(() => localAdapter.getEntityCollection('fee_payments'));
  const [expenses, setExpenses] = useState<any[]>(() => localAdapter.getEntityCollection('expenses'));
  const [notifications, setNotifications] = useState<any[]>(() => localAdapter.getEntityCollection('notifications'));
  const [events, setEvents] = useState<any[]>(() => localAdapter.getEntityCollection('events'));
  const [aboutList, setAboutList] = useState<any[]>(() => localAdapter.getEntityCollection('campus_about_leadership'));
  const [homework, setHomework] = useState<any[]>(() => localAdapter.getEntityCollection('homework'));
  const [marks, setMarks] = useState<any[]>(() => localAdapter.getEntityCollection('exam_marks'));
  const [attendance, setAttendance] = useState<any[]>(() => localAdapter.getEntityCollection('attendance_records'));
  const [timetable, setTimetable] = useState<any[]>(() => localAdapter.getEntityCollection('timetable'));
  const [payrollRecords, setPayrollRecords] = useState<any[]>(() => localAdapter.getEntityCollection('payroll_records'));

  // Selected class filter for Class-wise view
  const [selectedClassKey, setSelectedClassKey] = useState<string>('9th|A|REGULAR_SCHOOL');

  // Add Class state
  const [newClassName, setNewClassName] = useState('');
  const [newClassSection, setNewClassSection] = useState('A');
  const [newClassTrack, setNewClassTrack] = useState('REGULAR_SCHOOL');
  const [newClassTuition, setNewClassTuition] = useState('3500');

  // Student Admission / Edit state (full student + father info)
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [stuForm, setStuForm] = useState({
    full_name: '', b_form_cnic: '', date_of_birth: '', gender: 'Male',
    father_name: '', father_cnic: '', father_phone: '', father_secondary_phone: '',
    whatsapp_enabled: true, address: '', previous_school: '', default_discount: '0',
    login_password: '', blood_group: 'B+', photo_url: '', track: 'REGULAR_SCHOOL', class_name: '9th', section: 'A',
  });

  // Credentials PDF filter
  const [credFilter, setCredFilter] = useState<'ALL' | 'STUDENTS' | 'STAFF'>('ALL');

  // ID Cards state (custom uploaded design picture + filter)
  const [idCardDesign, setIdCardDesign] = useState<string>(() => localStorage.getItem('ah_sms_id_card_design') || '');
  const [idCardFilter, setIdCardFilter] = useState<'ALL' | 'ADMIN' | 'STAFF' | 'STUDENTS'>('ALL');

  // Whole-Class Fee Generation state
  const [feeMonth, setFeeMonth] = useState('December 2026');
  const [feeDueDate, setFeeDueDate] = useState('2026-12-15');
  const [feeTuition, setFeeTuition] = useState('3500');
  const [feeOther, setFeeOther] = useState('500');
  const [batchUnpaidOnly, setBatchUnpaidOnly] = useState(false);

  // Fee Payment Collection state
  const [payVoucherId, setPayVoucherId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('CASH');

  // Editable Teacher / Admin content states
  const [hwClassTarget, setHwClassTarget] = useState('9th|A');
  const [hwSubject, setHwSubject] = useState('Physics');
  const [hwTitle, setHwTitle] = useState('');
  const [hwDesc, setHwDesc] = useState('');
  const [hwDue, setHwDue] = useState('2026-12-20');

  const [markClassTarget, setMarkClassTarget] = useState('9th|A');
  const [markExam, setMarkExam] = useState('December Monthly Test');
  const [markSubjectEn, setMarkSubjectEn] = useState('Physics');
  const [markSubjectUr, setMarkSubjectUr] = useState('');
  const [markTotal, setMarkTotal] = useState('50');
  const [batchMarksInput, setBatchMarksInput] = useState<Record<string, string>>({});

  // Admin quick class+subject assigner for teachers
  const [assignClsChoice, setAssignClsChoice] = useState('9th-A');
  const [assignSubChoice, setAssignSubChoice] = useState('');

  const [notifTitle, setNotifTitle] = useState('');
  const [notifMsg, setNotifMsg] = useState('');
  const [notifPriority, setNotifPriority] = useState<'NORMAL' | 'URGENT'>('NORMAL');

  const [evtTitle, setEvtTitle] = useState('');
  const [evtDate, setEvtDate] = useState('2026-12-25');
  const [evtTime, setEvtTime] = useState('09:00 AM');
  const [evtVenue, setEvtVenue] = useState('Main Ground');
  const [evtDesc, setEvtDesc] = useState('');

  // Teachers & School Workers state (Super Admin Add/Edit)
  const [staffFilter, setStaffFilter] = useState<string>('ALL');
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [staffForm, setStaffForm] = useState({
    full_name: '', staff_type: 'TEACHER', designation: '', cnic: '', phone: '',
    qualification: '', assigned_classes: '', base_salary: '30000', joining_date: '2026-12-01',
    login_id: '', login_password: '', blood_group: 'O+', photo_url: '', status: 'ACTIVE',
  });

  // Timetable state (Admin only Add/Edit/Delete; All roles View)
  const [ttFilterClass, setTtFilterClass] = useState('ALL');
  const [editingTtId, setEditingTtId] = useState<string | null>(null);
  const [ttForm, setTtForm] = useState({
    class_name: '9th', section: 'A', day: 'Mon - Sat', period: 'Period 1 (08:15 - 08:55)',
    subject: '', teacher_name: 'Sir Kamran Ali', room: 'Room 101',
  });

  // Salary Expenses state (Admin / Accountant)
  const [salaryMonth, setSalaryMonth] = useState('December 2026');
  const [salaryBonus, setSalaryBonus] = useState<Record<string, string>>({});
  const [salaryDeduct, setSalaryDeduct] = useState<Record<string, string>>({});

  // Expenses state
  const [expCategory, setExpCategory] = useState('Utilities / Bills');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');

  const refreshLocalState = () => {
    setClasses(localAdapter.getEntityCollection('classes'));
    setStudents(localAdapter.getEntityCollection('students'));
    setStaffList(localAdapter.getEntityCollection('staff'));
    setVouchers(localAdapter.getEntityCollection('fee_vouchers'));
    setPayments(localAdapter.getEntityCollection('fee_payments'));
    setExpenses(localAdapter.getEntityCollection('expenses'));
    setNotifications(localAdapter.getEntityCollection('notifications'));
    setEvents(localAdapter.getEntityCollection('events'));
    setAboutList(localAdapter.getEntityCollection('campus_about_leadership'));
    setHomework(localAdapter.getEntityCollection('homework'));
    setMarks(localAdapter.getEntityCollection('exam_marks'));
    setAttendance(localAdapter.getEntityCollection('attendance_records'));
    setTimetable(localAdapter.getEntityCollection('timetable'));
    setPayrollRecords(localAdapter.getEntityCollection('payroll_records'));
    setPendingCount(syncEngine.getPendingCount());
    setConflictCount(syncEngine.getConflictCount());
    if (isOnline && token && syncEngine.getPendingCount() > 0 && !syncing) {
      setTimeout(() => { void handleSync(token); }, 120);
    }
  };

  const testServerConnection = async () => {
    setServerStatusMsg('Checking...');
    try {
      const res = await fetch(`${syncEngine.getApiBaseUrl()}/api/health`);
      if (!res.ok) throw new Error('Server error');
      const data = await res.json();
      setServerStatusMsg(`Connected (${data.campus || 'OK'})`);
      setIsOnline(true);
    } catch {
      setServerStatusMsg('Cannot reach server. Check URL & Wi-Fi.');
    }
  };

  const pushChange = (
    entity: EntityType,
    id: string,
    op: SyncOperation,
    payload: Record<string, unknown>,
    baseVersion = 1
  ) => {
    if (isFirebaseEnabled()) {
      void writeEntityToFirestore(entity, id, op, payload);
    } else {
      syncEngine.enqueue(entity, id, op, payload, baseVersion);
    }
  };

  const handleSaveFirebaseJson = () => {
    setFbMsg('');
    try {
      const parsed = JSON.parse(fbConfigJson.trim());
      if (!parsed.apiKey || !parsed.projectId || !parsed.appId) {
        setFbMsg('Invalid config: apiKey, projectId, and appId are required.');
        return;
      }
      saveFirebaseConfig(parsed);
      setFirebaseConnected(true);
      setFbMsg('Firebase connected! Real-time Firestore & Auth active.');
    } catch {
      setFbMsg('Invalid JSON. Paste the firebaseConfig JSON object from Firebase Console.');
    }
  };

  const handleSync = async (authToken = token) => {
    if (isFirebaseEnabled()) {
      refreshLocalState();
      return;
    }
    if (!isOnline || !authToken) return;
    setSyncing(true);
    try {
      await syncEngine.syncNow(authToken);
      refreshLocalState();
    } catch (err) {
      console.error(err);
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      if (token) void handleSync(token);
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [token]);

  // Real-time Firestore listener (instant updates across all Desktop & Mobile portals)
  useEffect(() => {
    if (!user || !firebaseConnected) return;
    const unsub = subscribeFirestoreCollections((entity, items) => {
      localAdapter.setEntityCollection(entity, items);
      refreshLocalState();
    });
    return () => unsub();
  }, [user, firebaseConnected]);

  // Auto-sync every 5 seconds when using local/LAN backend & Firebase is not active
  useEffect(() => {
    if (!user || !token || !isOnline || firebaseConnected) return;
    void handleSync(token);
    const timer = setInterval(() => {
      void handleSync(token);
    }, 5000);
    return () => clearInterval(timer);
  }, [user, token, isOnline, apiUrl, firebaseConnected]);

  const persistSession = (u: User, t: string) => {
    setUser(u);
    setToken(t);
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(u));
    localStorage.setItem(AUTH_TOKEN_KEY, t);
  };

  const handleLogout = () => {
    void firebaseSignOutUser();
    localStorage.removeItem(AUTH_USER_KEY);
    localStorage.removeItem(AUTH_TOKEN_KEY);
    setUser(null);
    setToken('');
    setLoginPass('');
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    const idTrim = loginId.trim();
    if (!idTrim || !loginPass) {
      setLoginError('Please enter your Unique Login ID and Password.');
      return;
    }

    if (isFirebaseEnabled()) {
      try {
        const fbProfile = await firebaseSignIn(idTrim, loginPass, students, staffList);
        persistSession(fbProfile, 'firebase');
        setActiveTab(fbProfile.role === 'STUDENT_PARENT' ? 'portal-fees' : 'dashboard');
        return;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Firebase login failed';
        setLoginError(msg);
        return;
      }
    }

    try {
      const res = await fetch(`${syncEngine.getApiBaseUrl()}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: idTrim, password: loginPass }),
      });
      if (res.ok) {
        const data = await res.json();
        persistSession(data.user, data.token);
        setActiveTab(data.user.role === 'STUDENT_PARENT' ? 'portal-fees' : 'dashboard');
        await handleSync(data.token);
        return;
      }
    } catch {
      // Offline fallback below
    }

    // Offline authentication against staff & local admitted students
    const staff = OFFLINE_STAFF_USERS[idTrim.toLowerCase()];
    if (staff && staff.pass === loginPass) {
      setIsOnline(false);
      persistSession(staff.user, '');
      setActiveTab('dashboard');
      return;
    }

    const dynamicStaff = staffList.find((st) => st.login_id && String(st.login_id).toLowerCase() === idTrim.toLowerCase());
    if (dynamicStaff && String(dynamicStaff.login_password || '123') === loginPass) {
      const mappedRole: Role =
        dynamicStaff.staff_type === 'ADMIN_CLERK'
          ? 'ADMIN_CLERK'
          : dynamicStaff.staff_type === 'ACCOUNTANT'
          ? 'ACCOUNTANT'
          : 'TEACHER';
      setIsOnline(false);
      persistSession({ id: `u-${dynamicStaff.id}`, username: dynamicStaff.login_id, full_name: dynamicStaff.full_name, role: mappedRole }, '');
      setActiveTab('dashboard');
      return;
    }

    const stu = students.find((s) => String(s.login_id || '').toLowerCase() === idTrim.toLowerCase());
    if (stu && String(stu.login_password || '123') === loginPass) {
      setIsOnline(false);
      persistSession({
        id: `u-${stu.id}`,
        username: stu.login_id,
        full_name: `${stu.full_name} (Student/Parent)`,
        role: 'STUDENT_PARENT',
        student_id: stu.id,
      }, '');
      setActiveTab('portal-fees');
      return;
    }

    setLoginError('Invalid Unique ID or Password.');
  };

  // Class Management
  const handleAddClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassName.trim()) return;
    const id = generateUUID();
    const rec = {
      id,
      name: newClassName.trim(),
      section: newClassSection.trim() || 'A',
      track: newClassTrack,
      default_tuition: Number(newClassTuition) || 3000,
      version: 1,
      updated_at: new Date().toISOString(),
    };
    localAdapter.setEntityCollection('classes', [...classes, rec]);
    pushChange('classes', id, 'CREATE', rec, 1);
    setSelectedClassKey(`${rec.name}|${rec.section}|${rec.track}`);
    setNewClassName('');
    refreshLocalState();
  };

  // Admit or Edit Student (Class-wise)
  const [selClsName, selClsSec, selClsTrack] = selectedClassKey.split('|');
  const classStudents = students.filter(
    (s) => s.class_name === selClsName && s.section === selClsSec && (s.track === selClsTrack || s.track === 'BOTH')
  );

  const handleSaveStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!stuForm.full_name.trim() || !stuForm.father_name.trim()) return;

    if (editingStudentId) {
      const updated = students.map((s) => {
        if (s.id !== editingStudentId) return s;
        const next = {
          ...s,
          ...stuForm,
          default_discount: Number(stuForm.default_discount) || 0,
          version: (s.version || 1) + 1,
          updated_at: new Date().toISOString(),
        };
        pushChange('students', s.id, 'UPDATE', next, s.version || 1);
        return next;
      });
      localAdapter.setEntityCollection('students', updated);
      setEditingStudentId(null);
    } else {
      const id = generateUUID();
      const seq = String(students.length + 1).padStart(3, '0');
      const assignedPass = stuForm.login_password.trim() || generateUniquePassword();
      const record = {
        id,
        registration_id: `REG-2026-${seq}`,
        roll_number: `2026-${selClsName}-${seq}`,
        login_id: `STU-2026-${seq}`,
        ...stuForm,
        login_password: assignedPass,
        class_name: stuForm.class_name || selClsName,
        section: stuForm.section || selClsSec,
        track: stuForm.track || selClsTrack,
        default_discount: Number(stuForm.default_discount) || 0,
        session_year: '2026-2027',
        status: 'ACTIVE',
        version: 1,
        updated_at: new Date().toISOString(),
      };
      localAdapter.setEntityCollection('students', [...students, record]);
      pushChange('students', id, 'CREATE', record, 1);
      if (isFirebaseEnabled()) {
        void provisionFirebaseAccount(record.login_id, record.login_password, {
          username: record.login_id,
          full_name: `${record.full_name} (Student/Parent)`,
          role: 'STUDENT_PARENT',
          student_id: record.id,
        });
      }
    }

    setStuForm({
      full_name: '', b_form_cnic: '', date_of_birth: '', gender: 'Male',
      father_name: '', father_cnic: '', father_phone: '', father_secondary_phone: '',
      whatsapp_enabled: true, address: '', previous_school: '', default_discount: '0',
      login_password: '', blood_group: 'B+', photo_url: '', track: selClsTrack, class_name: selClsName, section: selClsSec,
    });
    refreshLocalState();
  };

  const startEditStudent = (s: any) => {
    setEditingStudentId(s.id);
    setStuForm({
      full_name: s.full_name || '',
      b_form_cnic: s.b_form_cnic || '',
      date_of_birth: s.date_of_birth || '',
      gender: s.gender || 'Male',
      father_name: s.father_name || '',
      father_cnic: s.father_cnic || '',
      father_phone: s.father_phone || '',
      father_secondary_phone: s.father_secondary_phone || '',
      whatsapp_enabled: s.whatsapp_enabled ?? true,
      address: s.address || '',
      previous_school: s.previous_school || '',
      default_discount: String(s.default_discount ?? 0),
      login_password: s.login_password || '',
      blood_group: s.blood_group || 'B+',
      photo_url: s.photo_url || '',
      track: s.track || selClsTrack,
      class_name: s.class_name || selClsName,
      section: s.section || selClsSec,
    });
  };

  // Whole-Class Fee Generation
  const handleGenerateClassFees = () => {
    const tuition = Number(feeTuition) || 0;
    const other = Number(feeOther) || 0;
    const newVouchers: FeeVoucher[] = [...vouchers];

    classStudents.forEach((stu) => {
      const exists = newVouchers.some(
        (v) => v.student_id === stu.id && v.billing_month === feeMonth && v.class_name === selClsName
      );
      if (exists) return;

      const discount = Number(stu.default_discount) || 0;
      const total = Math.max(0, tuition + other - discount);
      const id = generateUUID();
      const voucher: any = {
        id,
        voucher_number: `AH-${Date.now().toString().slice(-5)}-${stu.roll_number.slice(-3)}`,
        student_id: stu.id,
        student_name: stu.full_name,
        father_name: stu.father_name || '',
        roll_number: stu.roll_number,
        session_year: '2026-2027',
        track: selClsTrack,
        class_name: selClsName,
        section: selClsSec,
        billing_month: feeMonth,
        due_date: feeDueDate,
        tuition_amount: tuition,
        other_charges: other,
        arrears_carried_forward: 0,
        discount_amount: discount,
        late_fee: 0,
        total_payable: total,
        paid_amount: 0,
        status: 'UNPAID',
        version: 1,
        updated_at: new Date().toISOString(),
      };
      newVouchers.push(voucher);
      pushChange('fee_vouchers', id, 'CREATE', voucher, 1);
    });

    localAdapter.setEntityCollection('fee_vouchers', newVouchers);
    refreshLocalState();
  };

  // Edit Discount on Individual Voucher
  const updateVoucherDiscount = (voucherId: string, newDiscount: number) => {
    const updated = vouchers.map((v: any) => {
      if (v.id !== voucherId) return v;
      const disc = Math.max(0, newDiscount);
      const total = Math.max(0, v.tuition_amount + v.other_charges + v.arrears_carried_forward + v.late_fee - disc);
      const status = v.paid_amount >= total ? 'PAID' : v.paid_amount > 0 ? 'PARTIAL' : 'UNPAID';
      const next = { ...v, discount_amount: disc, total_payable: total, status, version: (v.version || 1) + 1, updated_at: new Date().toISOString() };
      pushChange('fee_vouchers', v.id, 'UPDATE', next, v.version || 1);
      return next;
    });
    localAdapter.setEntityCollection('fee_vouchers', updated);
    refreshLocalState();
  };

  // Fee Payment / Collection Section
  const handleCollectFee = (e: React.FormEvent) => {
    e.preventDefault();
    const target = vouchers.find((v) => v.id === payVoucherId) as any;
    const amt = Number(payAmount);
    if (!target || !amt || amt <= 0) return;

    const newPaid = Math.min(target.total_payable, (target.paid_amount || 0) + amt);
    const newStatus = newPaid >= target.total_payable ? 'PAID' : 'PARTIAL';
    const now = new Date().toISOString();

    const updatedVouchers = vouchers.map((v: any) => {
      if (v.id !== target.id) return v;
      const next = { ...v, paid_amount: newPaid, status: newStatus, version: (v.version || 1) + 1, updated_at: now };
      pushChange('fee_vouchers', v.id, 'UPDATE', next, v.version || 1);
      return next;
    });

    const payId = generateUUID();
    const paymentRec = {
      id: payId,
      receipt_number: `RCP-${Date.now().toString().slice(-6)}`,
      voucher_id: target.id,
      student_id: target.student_id,
      student_name: target.student_name,
      amount_paid: amt,
      payment_method: payMethod,
      collected_by: user?.full_name || 'Staff',
      paid_at: now,
      version: 1,
      updated_at: now,
    };

    localAdapter.setEntityCollection('fee_vouchers', updatedVouchers);
    localAdapter.setEntityCollection('fee_payments', [paymentRec, ...payments]);
    pushChange('fee_payments', payId, 'CREATE', paymentRec, 1);

    setPayAmount('');
    setPayVoucherId('');
    refreshLocalState();
  };

  // Attendance
  const markAttendanceOffline = (studentId: string, status: 'PRESENT' | 'ABSENT' | 'LEAVE' | 'LATE') => {
    const id = generateUUID();
    const record = {
      id,
      student_id: studentId,
      attendance_date: new Date().toISOString().slice(0, 10),
      track: selClsTrack,
      status,
      marked_by: user?.full_name || 'Teacher',
      whatsapp_alert_queued: status === 'ABSENT',
      version: 1,
      updated_at: new Date().toISOString(),
    };
    localAdapter.setEntityCollection('attendance_records', [...attendance, record]);
    pushChange('attendance_records', id, 'CREATE', record, 1);
    refreshLocalState();
  };

  // Teacher / Admin Edit Handlers
  const handleAddHomework = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hwSubject || !hwTitle) return;
    const [hwCls, hwSec] = hwClassTarget.split('|');
    const id = generateUUID();
    const rec = {
      id,
      class_name: hwCls || selClsName,
      section: hwSec || selClsSec,
      subject: hwSubject,
      title: hwTitle,
      description: hwDesc,
      due_date: hwDue,
      assigned_by: user?.full_name || 'Teacher',
      version: 1,
      updated_at: new Date().toISOString(),
    };
    localAdapter.setEntityCollection('homework', [rec, ...homework]);
    pushChange('homework', id, 'CREATE', rec, 1);
    setHwTitle(''); setHwDesc('');
    refreshLocalState();
  };

  const handleSaveClassMarks = (e: React.FormEvent) => {
    e.preventDefault();
    const [mCls, mSec] = markClassTarget.split('|');
    const tot = Number(markTotal) || 50;
    const targetStudents = students.filter((s) => s.class_name === mCls && s.section === mSec);
    const updatedMarks = [...marks];
    const now = new Date().toISOString();

    targetStudents.forEach((stu) => {
      const rawVal = batchMarksInput[stu.id];
      if (rawVal === undefined || rawVal === '') return;
      const obt = Number(rawVal);
      if (Number.isNaN(obt)) return;
      const pct = (obt / tot) * 100;
      const grade = pct >= 85 ? 'A+' : pct >= 75 ? 'A' : pct >= 60 ? 'B' : pct >= 45 ? 'C' : 'F';
      const remarks = pct >= 85 ? 'Excellent' : pct >= 75 ? 'Very Good' : pct >= 60 ? 'Good' : pct >= 45 ? 'Pass' : 'Needs Improvement';

      const existingIdx = updatedMarks.findIndex(
        (m) => m.student_id === stu.id && m.exam_name === markExam && m.subject_en === markSubjectEn
      );
      if (existingIdx >= 0) {
        const existing = updatedMarks[existingIdx];
        const next = {
          ...existing,
          class_name: mCls,
          section: mSec,
          subject_ur: markSubjectUr || existing.subject_ur || '',
          total_marks: tot,
          obtained_marks: obt,
          grade,
          remarks,
          teacher_name: user?.full_name || 'Teacher',
          version: (existing.version || 1) + 1,
          updated_at: now,
        };
        updatedMarks[existingIdx] = next;
        pushChange('exam_marks', existing.id, 'UPDATE', next, existing.version || 1);
      } else {
        const id = generateUUID();
        const rec = {
          id,
          student_id: stu.id,
          class_name: mCls,
          section: mSec,
          exam_name: markExam,
          subject_en: markSubjectEn,
          subject_ur: markSubjectUr,
          total_marks: tot,
          obtained_marks: obt,
          grade,
          remarks,
          teacher_name: user?.full_name || 'Teacher',
          version: 1,
          updated_at: now,
        };
        updatedMarks.unshift(rec);
        pushChange('exam_marks', id, 'CREATE', rec, 1);
      }
    });

    localAdapter.setEntityCollection('exam_marks', updatedMarks);
    setBatchMarksInput({});
    refreshLocalState();
  };

  const handleAddNotification = (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifTitle || !notifMsg) return;
    const id = generateUUID();
    const rec = {
      id,
      title: notifTitle,
      message: notifMsg,
      sender_role: user?.role === 'TEACHER' ? 'TEACHER' : 'ADMIN',
      sender_name: user?.full_name || 'Staff',
      target_audience: 'ALL',
      priority: notifPriority,
      version: 1,
      updated_at: new Date().toISOString(),
    };
    localAdapter.setEntityCollection('notifications', [rec, ...notifications]);
    pushChange('notifications', id, 'CREATE', rec, 1);
    setNotifTitle(''); setNotifMsg('');
    refreshLocalState();
  };

  const handleAddEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evtTitle) return;
    const id = generateUUID();
    const rec = { id, title: evtTitle, event_date: evtDate, event_time: evtTime, venue: evtVenue, description: evtDesc, category: 'ACADEMIC', version: 1, updated_at: new Date().toISOString() };
    localAdapter.setEntityCollection('events', [rec, ...events]);
    pushChange('events', id, 'CREATE', rec, 1);
    setEvtTitle(''); setEvtDesc('');
    refreshLocalState();
  };

  const updateAboutField = (field: string, value: string) => {
    const updated = aboutList.map((a, idx) => {
      if (idx !== 0) return a;
      const next = { ...a, [field]: value, version: (a.version || 1) + 1, updated_at: new Date().toISOString() };
      pushChange('campus_about_leadership', a.id, 'UPDATE', next, a.version || 1);
      return next;
    });
    localAdapter.setEntityCollection('campus_about_leadership', updated);
    refreshLocalState();
  };

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expAmount);
    if (!expDesc.trim() || !amt || amt <= 0) return;
    const id = generateUUID();
    const now = new Date().toISOString();
    const rec = {
      id,
      category: expCategory,
      description: expDesc.trim(),
      amount: amt,
      expense_date: now.slice(0, 10),
      recorded_by: user?.full_name || 'Staff',
      version: 1,
      updated_at: now,
    };
    localAdapter.setEntityCollection('expenses', [rec, ...expenses]);
    pushChange('expenses', id, 'CREATE', rec, 1);
    setExpDesc('');
    setExpAmount('');
    refreshLocalState();
  };

  // Pay Staff Salary & Record Salary Expense (Admin / Accountant)
  const handlePayStaffSalary = (st: any) => {
    const base = Number(st.base_salary) || 0;
    const allowance = Number(salaryBonus[st.id] || 0);
    const deduction = Number(salaryDeduct[st.id] || 0);
    const net = Math.max(0, base + allowance - deduction);
    const now = new Date().toISOString();

    const payrId = generateUUID();
    const payrRec = {
      id: payrId,
      staff_id: st.id,
      staff_name: st.full_name,
      staff_type: st.staff_type,
      salary_month: salaryMonth,
      base_salary: base,
      allowance,
      deduction,
      net_salary: net,
      paid_at: now,
      paid_by: user?.full_name || 'Admin',
      status: 'PAID',
      version: 1,
      updated_at: now,
    };

    const expId = generateUUID();
    const expRec = {
      id: expId,
      category: 'Staff Salary Expense',
      description: `${st.full_name} (${st.designation || st.staff_type}) - ${salaryMonth}`,
      amount: net,
      expense_date: now.slice(0, 10),
      recorded_by: user?.full_name || 'Admin',
      version: 1,
      updated_at: now,
    };

    localAdapter.setEntityCollection('payroll_records', [payrRec, ...payrollRecords]);
    localAdapter.setEntityCollection('expenses', [expRec, ...expenses]);
    pushChange('payroll_records', payrId, 'CREATE', payrRec, 1);
    pushChange('expenses', expId, 'CREATE', expRec, 1);
    refreshLocalState();
  };

  // Timetable CRUD (Super Admin Only)
  const handleSaveTimetable = (e: React.FormEvent) => {
    e.preventDefault();
    if (user?.role !== 'SUPER_ADMIN' || !ttForm.subject.trim()) return;
    const now = new Date().toISOString();
    if (editingTtId) {
      const updated = timetable.map((t) => {
        if (t.id !== editingTtId) return t;
        const next = { ...t, ...ttForm, version: (t.version || 1) + 1, updated_at: now };
        pushChange('timetable', t.id, 'UPDATE', next, t.version || 1);
        return next;
      });
      localAdapter.setEntityCollection('timetable', updated);
      setEditingTtId(null);
    } else {
      const id = generateUUID();
      const rec = { id, ...ttForm, version: 1, updated_at: now };
      localAdapter.setEntityCollection('timetable', [...timetable, rec]);
      pushChange('timetable', id, 'CREATE', rec, 1);
    }
    setTtForm({ ...ttForm, subject: '' });
    refreshLocalState();
  };

  const handleDeleteTimetable = (id: string) => {
    if (user?.role !== 'SUPER_ADMIN') return;
    const updated = timetable.filter((t) => t.id !== id);
    localAdapter.setEntityCollection('timetable', updated);
    pushChange('timetable', id, 'DELETE', { id }, 1);
    refreshLocalState();
  };

  // Teachers & School Workers Save / Edit (Admin)
  const handleSaveStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffForm.full_name.trim()) return;
    const now = new Date().toISOString();
    if (editingStaffId) {
      const updated = staffList.map((st) => {
        if (st.id !== editingStaffId) return st;
        const next = { ...st, ...staffForm, base_salary: Number(staffForm.base_salary) || 0, version: (st.version || 1) + 1, updated_at: now };
        pushChange('staff', st.id, 'UPDATE', next, st.version || 1);
        return next;
      });
      localAdapter.setEntityCollection('staff', updated);
      setEditingStaffId(null);
    } else {
      const id = generateUUID();
      const seq = String(staffList.length + 1).padStart(3, '0');
      const autoLoginId = staffForm.login_id.trim() || (staffForm.staff_type !== 'SUPPORT_STAFF' ? `EMP-${seq}` : '');
      const autoPass = staffForm.login_password.trim() || (autoLoginId ? generateUniquePassword() : '');
      const rec = {
        id,
        staff_code: `EMP-${seq}`,
        ...staffForm,
        login_id: autoLoginId,
        login_password: autoPass,
        base_salary: Number(staffForm.base_salary) || 0,
        version: 1,
        updated_at: now,
      };
      localAdapter.setEntityCollection('staff', [...staffList, rec]);
      pushChange('staff', id, 'CREATE', rec, 1);
      if (isFirebaseEnabled() && rec.login_id && rec.login_password) {
        const mappedRole: Role =
          rec.staff_type === 'ADMIN_CLERK'
            ? 'ADMIN_CLERK'
            : rec.staff_type === 'ACCOUNTANT'
            ? 'ACCOUNTANT'
            : 'TEACHER';
        void provisionFirebaseAccount(rec.login_id, rec.login_password, {
          username: rec.login_id,
          full_name: rec.full_name,
          role: mappedRole,
        });
      }
    }
    setStaffForm({
      full_name: '', staff_type: 'TEACHER', designation: '', cnic: '', phone: '',
      qualification: '', assigned_classes: '', base_salary: '30000', joining_date: '2026-12-01',
      login_id: '', login_password: '', blood_group: 'O+', photo_url: '', status: 'ACTIVE',
    });
    refreshLocalState();
  };

  const startEditStaff = (st: any) => {
    setEditingStaffId(st.id);
    setStaffForm({
      full_name: st.full_name || '',
      staff_type: st.staff_type || 'TEACHER',
      designation: st.designation || '',
      cnic: st.cnic || '',
      phone: st.phone || '',
      qualification: st.qualification || '',
      assigned_classes: st.assigned_classes || '',
      base_salary: String(st.base_salary ?? 30000),
      joining_date: st.joining_date || '2026-12-01',
      login_id: st.login_id || '',
      login_password: st.login_password || '',
      blood_group: st.blood_group || 'O+',
      photo_url: st.photo_url || '',
      status: st.status || 'ACTIVE',
    });
  };

  // LOGIN SCREEN
  if (!user) {
    return (
      <div className="login-hero">
        <div className="login-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
            <img src="./logo.jpg" alt="AH Schools Logo" style={{ width: 62, height: 62, borderRadius: 12, objectFit: 'cover', border: '2px solid var(--border)' }} />
            <div>
              <h2 style={{ margin: '0 0 2px', color: 'var(--primary)' }}>A.H. School &amp; Academy</h2>
              <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.86rem' }}>
                Kacha Khuh Campus Ã¢â‚¬Â¢ Sign in with your Unique ID &amp; Password
              </p>
            </div>
          </div>
          <form onSubmit={handleLoginSubmit} style={{ display: 'grid', gap: 12 }}>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Unique Login ID</label>
              <input
                placeholder="Enter your assigned Login ID"
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                required
              />
            </div>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Password</label>
              <input
                type="password"
                placeholder="Enter your password"
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
                required
              />
            </div>
            {loginError && <div style={{ color: 'var(--danger)', fontSize: '0.85rem' }}>{loginError}</div>}
            <button type="submit" className="btn btn-primary" style={{ justifyContent: 'center' }}>Sign In</button>
          </form>
          <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <label style={{ fontSize: '0.78rem', fontWeight: 700, color: firebaseConnected ? 'var(--success)' : 'var(--primary)' }}>
                {firebaseConnected ? 'Firebase Cloud Connected (Real-Time Sync)' : 'Connect Firebase Cloud (Firestore + Auth)'}
              </label>
              <button type="button" className="btn btn-outline" style={{ padding: '4px 8px', fontSize: '0.74rem' }} onClick={() => setShowSyncSettings(!showSyncSettings)}>
                {showSyncSettings ? 'Hide Setup' : 'Configure Firebase'}
              </button>
            </div>
            {showSyncSettings && (
              <div style={{ display: 'grid', gap: 8 }}>
                <textarea
                  rows={4}
                  placeholder='Paste firebaseConfig JSON: {"apiKey":"...","authDomain":"...","projectId":"...","appId":"..."}'
                  value={fbConfigJson}
                  onChange={(e) => setFbConfigJson(e.target.value)}
                />
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-success" onClick={handleSaveFirebaseJson}>Save &amp; Connect Firebase</button>
                  {firebaseConnected && (
                    <button type="button" className="btn btn-danger" onClick={() => { clearFirebaseConfig(); setFirebaseConnected(false); setFbConfigJson(''); setFbMsg('Firebase disconnected.'); }}>Disconnect</button>
                  )}
                </div>
                {fbMsg && <div style={{ fontSize: '0.78rem', fontWeight: 600, color: fbMsg.includes('connected') ? 'var(--success)' : 'var(--danger)' }}>{fbMsg}</div>}
                <div style={{ borderTop: '1px dashed var(--border)', paddingTop: 6 }}>
                  <label style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>Or Local Wi-Fi Server URL:</label>
                  <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                    <input value={apiUrl} onChange={(e) => { setApiUrl(e.target.value); saveApiUrl(e.target.value); }} placeholder="http://192.168.100.150:4000" />
                    <button type="button" className="btn btn-outline" onClick={() => void testServerConnection()}>Test</button>
                  </div>
                  {serverStatusMsg && <div style={{ marginTop: 4, fontSize: '0.76rem', fontWeight: 600, color: serverStatusMsg.startsWith('Connected') ? 'var(--success)' : 'var(--danger)' }}>{serverStatusMsg}</div>}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const about = aboutList[0];
  const canPrintAndManageFees = ['SUPER_ADMIN', 'ADMIN_CLERK', 'ACCOUNTANT'].includes(user.role);
  const canManageClassesAndStudents = ['SUPER_ADMIN', 'ADMIN_CLERK'].includes(user.role);
  const canEditAcademics = ['SUPER_ADMIN', 'ADMIN_CLERK', 'TEACHER'].includes(user.role);

  const filteredBatchVouchers = vouchers.filter(
    (v) =>
      v.class_name === selClsName &&
      v.section === selClsSec &&
      v.track === selClsTrack &&
      (!batchUnpaidOnly || v.status !== 'PAID')
  );

  // Defaulters after 1 month (due_date > 30 days ago & unpaid balance > 0)
  const nowMs = Date.now();
  const oneMonthDefaulters = vouchers
    .map((v) => {
      const dueMs = Date.parse(v.due_date || '');
      const daysOverdue = Number.isFinite(dueMs) ? Math.floor((nowMs - dueMs) / (1000 * 60 * 60 * 24)) : 0;
      const balance = Math.max(0, (Number(v.total_payable) || 0) - (Number(v.paid_amount) || 0));
      return { ...v, daysOverdue, balance };
    })
    .filter((v) => v.balance > 0 && v.daysOverdue > 30);

  const getUserAvatar = (): string => {
    if (user?.photo_url) return user.photo_url;
    const saved = localStorage.getItem(`ah_sms_avatar_${user?.username}`);
    if (saved) return saved;
    if (user?.role === 'STUDENT_PARENT') {
      const stu = students.find((s) => s.id === user.student_id || String(s.login_id || '').toLowerCase() === user.username.toLowerCase());
      if (stu?.photo_url) return stu.photo_url;
    } else if (user) {
      const stf = staffList.find((st) => st.login_id && String(st.login_id).toLowerCase() === user.username.toLowerCase());
      if (stf?.photo_url) return stf.photo_url;
    }
    return './logo.jpg';
  };

  const handleProfilePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      localStorage.setItem(`ah_sms_avatar_${user.username}`, dataUrl);
      const updatedUser = { ...user, photo_url: dataUrl };
      persistSession(updatedUser, token);
      if (user.role === 'STUDENT_PARENT') {
        const stu = students.find((s) => s.id === user.student_id);
        if (stu) {
          const nextStu = { ...stu, photo_url: dataUrl, version: (stu.version || 1) + 1, updated_at: new Date().toISOString() };
          localAdapter.setEntityCollection('students', students.map((s) => (s.id === stu.id ? nextStu : s)));
          pushChange('students', stu.id, 'UPDATE', nextStu, stu.version || 1);
          refreshLocalState();
        }
      } else {
        const stf = staffList.find((st) => st.login_id && String(st.login_id).toLowerCase() === user.username.toLowerCase());
        if (stf) {
          const nextStf = { ...stf, photo_url: dataUrl, version: (stf.version || 1) + 1, updated_at: new Date().toISOString() };
          localAdapter.setEntityCollection('staff', staffList.map((s) => (s.id === stf.id ? nextStf : s)));
          pushChange('staff', stf.id, 'UPDATE', nextStf, stf.version || 1);
          refreshLocalState();
        }
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div>
      <header className="topbar no-print">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className="mobile-menu-btn"
            aria-label="Toggle Menu"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <img src="./logo.jpg" alt="AH Schools" style={{ width: 40, height: 40, borderRadius: 8, objectFit: 'cover', border: '1px solid rgba(255,255,255,0.4)' }} />
          <div>
            <div className="brand-title">A.H. School &amp; Academy (Kacha Khuh Campus)</div>
            <div className="brand-sub">{user.full_name} â€¢ {user.role}</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className="btn btn-outline"
            style={{ padding: '5px 12px', display: 'flex', alignItems: 'center', gap: 8, borderRadius: 999 }}
            onClick={() => navigateTab('profile')}
          >
            <img
              src={getUserAvatar()}
              alt="Profile"
              style={{ width: 28, height: 28, borderRadius: '50%', objectFit: 'cover', border: '1.5px solid var(--primary)' }}
            />
            <span>Profile</span>
          </button>
          <button type="button" className="btn btn-danger" onClick={handleLogout}>
            <LogOut size={15} /> Logout
          </button>
        </div>
      </header>

      {showSyncSettings && (
        <div className="card no-print" style={{ margin: '10px 14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
            <strong style={{ fontSize: '0.9rem' }}>
              {firebaseConnected ? 'Firebase Cloud Connected (Real-Time Firestore Sync)' : 'Firebase Cloud & Server Settings'}
            </strong>
            <button className="btn btn-outline" onClick={() => setShowSyncSettings(false)}>Close</button>
          </div>
          <textarea
            rows={4}
            placeholder='Paste firebaseConfig JSON: {"apiKey":"...","authDomain":"...","projectId":"...","appId":"..."}'
            value={fbConfigJson}
            onChange={(e) => setFbConfigJson(e.target.value)}
            style={{ marginBottom: 8 }}
          />
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <button className="btn btn-success" onClick={handleSaveFirebaseJson}>Save &amp; Connect Firebase</button>
            {firebaseConnected && (
              <button className="btn btn-danger" onClick={() => { clearFirebaseConfig(); setFirebaseConnected(false); setFbConfigJson(''); setFbMsg('Firebase disconnected.'); }}>Disconnect Firebase</button>
            )}
            {fbMsg && <span style={{ fontSize: '0.82rem', fontWeight: 600, color: fbMsg.includes('connected') ? 'var(--success)' : 'var(--danger)' }}>{fbMsg}</span>}
          </div>
          {!firebaseConnected && (
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 10, paddingTop: 10, borderTop: '1px dashed var(--border)' }}>
              <strong style={{ fontSize: '0.82rem' }}>Local Wi-Fi Server URL:</strong>
              <input style={{ maxWidth: 280 }} value={apiUrl} onChange={(e) => { setApiUrl(e.target.value); saveApiUrl(e.target.value); }} placeholder="http://192.168.100.150:4000" />
              <button className="btn btn-primary" onClick={() => { saveApiUrl(apiUrl); void testServerConnection(); void handleSync(); }}>Save &amp; Sync</button>
              <button className="btn btn-outline" onClick={() => void testServerConnection()}>Test Connection</button>
              {serverStatusMsg && <span style={{ fontSize: '0.82rem', fontWeight: 600, color: serverStatusMsg.startsWith('Connected') ? 'var(--success)' : 'var(--danger)' }}>{serverStatusMsg}</span>}
            </div>
          )}
        </div>
      )}

      <div className="layout">
        <div
          className={`mobile-backdrop no-print ${mobileMenuOpen ? 'open' : ''}`}
          onClick={() => setMobileMenuOpen(false)}
        />
        <aside className={`sidebar no-print ${mobileMenuOpen ? 'open' : ''}`} onClick={(e) => {
          if ((e.target as HTMLElement).closest('.nav-btn')) {
            setMobileMenuOpen(false);
          }
        }}>
          {user.role !== 'STUDENT_PARENT' ? (
            <>
              <button className={`nav-btn ${activeTab === 'dashboard' ? 'active' : ''}`} onClick={() => setActiveTab('dashboard')}>
                <CheckCircle size={16} /> Dashboard
              </button>
              {canManageClassesAndStudents && (
                <>
                  <button className={`nav-btn ${activeTab === 'classes-students' ? 'active' : ''}`} onClick={() => setActiveTab('classes-students')}>
                    <Layers size={16} /> Classes &amp; Admissions
                  </button>
                  <button className={`nav-btn ${activeTab === 'staff' ? 'active' : ''}`} onClick={() => setActiveTab('staff')}>
                    <Briefcase size={16} /> Teachers &amp; Staff
                  </button>
                  <button className={`nav-btn ${activeTab === 'credentials-pdf' ? 'active' : ''}`} onClick={() => setActiveTab('credentials-pdf')}>
                    <Key size={16} /> IDs &amp; Passwords PDF
                  </button>
                  <button className={`nav-btn ${activeTab === 'id-cards' ? 'active' : ''}`} onClick={() => setActiveTab('id-cards')}>
                    <CreditCard size={16} /> ID Cards (Print &amp; Barcode)
                  </button>
                </>
              )}
              {canPrintAndManageFees && (
                <>
                  <button className={`nav-btn ${activeTab === 'batch-vouchers' ? 'active' : ''}`} onClick={() => setActiveTab('batch-vouchers')}>
                    <Printer size={16} /> Class Fees &amp; Vouchers
                  </button>
                  <button className={`nav-btn ${activeTab === 'collect-fee' ? 'active' : ''}`} onClick={() => setActiveTab('collect-fee')}>
                    <DollarSign size={16} /> Pay / Collect Fee
                  </button>
                </>
              )}
              {canEditAcademics && (
                <>
                  <button className={`nav-btn ${activeTab === 'attendance' ? 'active' : ''}`} onClick={() => setActiveTab('attendance')}>
                    <Users size={16} /> Attendance
                  </button>
                  <button className={`nav-btn ${activeTab === 'teacher-homework' ? 'active' : ''}`} onClick={() => setActiveTab('teacher-homework')}>
                    <ClipboardList size={16} /> Daily Homework
                  </button>
                  <button className={`nav-btn ${activeTab === 'teacher-marks' ? 'active' : ''}`} onClick={() => setActiveTab('teacher-marks')}>
                    <Award size={16} /> Upload Marks
                  </button>
                  <button className={`nav-btn ${activeTab === 'notif-events-edit' ? 'active' : ''}`} onClick={() => setActiveTab('notif-events-edit')}>
                    <Bell size={16} /> Notices &amp; Events
                  </button>
                </>
              )}
              {(user.role === 'SUPER_ADMIN' || user.role === 'ACCOUNTANT') && (
                <button className={`nav-btn ${activeTab === 'salary-expenses' ? 'active' : ''}`} onClick={() => setActiveTab('salary-expenses')}>
                  <DollarSign size={16} /> Salary Expenses
                </button>
              )}
              {user.role === 'TEACHER' && (
                <button className={`nav-btn ${activeTab === 'teacher-salary' ? 'active' : ''}`} onClick={() => setActiveTab('teacher-salary')}>
                  <DollarSign size={16} /> My Salary
                </button>
              )}
              <button className={`nav-btn ${activeTab === 'timetable' ? 'active' : ''}`} onClick={() => setActiveTab('timetable')}>
                <Clock size={16} /> Timetable
              </button>
              <button className={`nav-btn ${activeTab === 'about' ? 'active' : ''}`} onClick={() => setActiveTab('about')}>
                <Info size={16} /> About Us &amp; Vision
              </button>
            </>
          ) : (
            <>
              <button className={`nav-btn ${activeTab === 'portal-fees' ? 'active' : ''}`} onClick={() => setActiveTab('portal-fees')}>
                <CreditCard size={16} /> Fees &amp; Challans
              </button>
              <button className={`nav-btn ${activeTab === 'portal-homework' ? 'active' : ''}`} onClick={() => setActiveTab('portal-homework')}>
                <ClipboardList size={16} /> Daily Homework
              </button>
              <button className={`nav-btn ${activeTab === 'portal-marks' ? 'active' : ''}`} onClick={() => setActiveTab('portal-marks')}>
                <Award size={16} /> Exam Marks &amp; Results
              </button>
              <button className={`nav-btn ${activeTab === 'timetable' ? 'active' : ''}`} onClick={() => setActiveTab('timetable')}>
                <Clock size={16} /> Timetable
              </button>
              <button className={`nav-btn ${activeTab === 'portal-notifications' ? 'active' : ''}`} onClick={() => setActiveTab('portal-notifications')}>
                <Bell size={16} /> Notifications
              </button>
              <button className={`nav-btn ${activeTab === 'portal-events' ? 'active' : ''}`} onClick={() => setActiveTab('portal-events')}>
                <Calendar size={16} /> Campus Events
              </button>
              <button className={`nav-btn ${activeTab === 'about' ? 'active' : ''}`} onClick={() => setActiveTab('about')}>
                <Info size={16} /> About Us (CEO &amp; Principal)
              </button>
            </>
          )}
        </aside>

        <main className="main">
          {activeTab === 'profile' && (
            <div className="card dash-animate" style={{ maxWidth: 560 }}>
              <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <UserIcon size={18} /> My Profile
              </h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap', marginBottom: 16 }}>
                <img
                  src={getUserAvatar()}
                  alt={user.full_name}
                  style={{ width: 92, height: 92, borderRadius: '50%', objectFit: 'cover', border: '3px solid var(--primary)' }}
                />
                <div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>{user.full_name}</div>
                  <div style={{ fontSize: '0.88rem', color: 'var(--muted)', marginTop: 2 }}>Login ID: <strong>{user.username}</strong></div>
                  <div style={{ marginTop: 6 }}>
                    <span className="badge badge-admin">{user.role}</span>
                  </div>
                </div>
              </div>
              <div>
                <label style={{ fontSize: '0.84rem', fontWeight: 600 }}>Update Profile Picture:</label>
                <input type="file" accept="image/*" onChange={handleProfilePhotoChange} style={{ marginTop: 6 }} />
              </div>
            </div>
          )}

          {activeTab === 'dashboard' && user.role === 'TEACHER' && (() => {
            const currentStaff = staffList.find((st) => st.login_id && st.login_id.toLowerCase() === user.username.toLowerCase());
            const assignedItems = (currentStaff?.assigned_classes || '').split(',').map((s: string) => s.trim()).filter(Boolean);
            const assignedClassSet = new Set(
              assignedItems.map((item: string) => item.split(':')[0].trim())
            );
            const myClassStudents = students.filter((s) =>
              assignedClassSet.size > 0 ? assignedClassSet.has(`${s.class_name}-${s.section}`) : true
            );

            return (
              <div className="dash-animate">
                <div className="grid-cards">
                  <div className="kpi-card-fancy" onClick={() => setActiveTab('teacher-homework')}>
                    <div className="kpi-label">My Assigned Classes &amp; Subjects</div>
                    <div className="kpi-value">{assignedItems.length}</div>
                    <small style={{ color: 'var(--muted)' }}>Assigned by Admin</small>
                  </div>
                  <div className="kpi-card-fancy teal" onClick={() => setActiveTab('attendance')}>
                    <div className="kpi-label">Students in My Classes</div>
                    <div className="kpi-value" style={{ color: 'var(--accent)' }}>{myClassStudents.length}</div>
                    <small style={{ color: 'var(--muted)' }}>Click to mark attendance</small>
                  </div>
                  <div className="kpi-card-fancy green" onClick={() => setActiveTab('teacher-marks')}>
                    <div className="kpi-label">Homework Posted</div>
                    <div className="kpi-value" style={{ color: 'var(--success)' }}>{homework.length}</div>
                    <small style={{ color: 'var(--muted)' }}>Click to upload marks</small>
                  </div>
                  <div className="kpi-card-fancy amber" onClick={() => setActiveTab('teacher-salary')}>
                    <div className="kpi-label">My Monthly Salary</div>
                    <div className="kpi-value" style={{ color: 'var(--warning)' }}>
                      Rs. {Number(currentStaff?.base_salary || 0).toLocaleString()}
                    </div>
                    <small style={{ color: 'var(--muted)' }}>Click to view salary slips</small>
                  </div>
                  <div className="kpi-card-fancy" onClick={() => setActiveTab('timetable')}>
                    <div className="kpi-label">My Timetable Periods</div>
                    <div className="kpi-value" style={{ color: 'var(--warning)' }}>
                      {timetable.filter((t) => String(t.teacher_name || '').toLowerCase().includes(user.full_name.toLowerCase().split(' ')[0])).length || timetable.length}
                    </div>
                    <small style={{ color: 'var(--muted)' }}>Click to view timetable</small>
                  </div>
                </div>

                <div className="card">
                  <h3 style={{ marginTop: 0 }}>My Assigned Classes &amp; Subjects</h3>
                  {assignedItems.length === 0 ? (
                    <p style={{ color: 'var(--muted)', margin: 0 }}>No classes assigned yet by Admin.</p>
                  ) : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                      {assignedItems.map((item: string, idx: number) => (
                        <span key={idx} className="badge badge-teacher" style={{ fontSize: '0.9rem', padding: '8px 14px' }}>
                          {item}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="card">
                  <h3 style={{ marginTop: 0 }}>Students in My Assigned Classes ({myClassStudents.length})</h3>
                  <table>
                    <thead>
                      <tr><th>Roll #</th><th>Student Name</th><th>Class &amp; Section</th><th>Track</th><th>Father Name &amp; Phone</th></tr>
                    </thead>
                    <tbody>
                      {myClassStudents.map((s) => (
                        <tr key={s.id}>
                          <td>{s.roll_number}</td>
                          <td><strong>{s.full_name}</strong></td>
                          <td><span className="badge badge-admin">{s.class_name}-{s.section}</span></td>
                          <td>{s.track}</td>
                          <td>{s.father_name} {s.father_phone ? `(${s.father_phone})` : ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {activeTab === 'dashboard' && user.role !== 'TEACHER' && (() => {
            const totalTeachers = staffList.filter((s) => s.staff_type === 'TEACHER').length;
            const totalOtherWorkers = staffList.filter((s) => s.staff_type !== 'TEACHER').length;
            const totalPayroll = staffList.reduce((acc, s) => acc + (Number(s.base_salary) || 0), 0);
            const totalFeeBilled = vouchers.reduce((acc, v) => acc + (Number(v.total_payable) || 0), 0);
            const totalFeeCollected = vouchers.reduce((acc, v) => acc + (Number(v.paid_amount) || 0), 0);
            const totalUnpaidFee = Math.max(0, totalFeeBilled - totalFeeCollected);
            const totalExpenses = expenses.reduce((acc, e) => acc + (Number(e.amount) || 0), 0);
            const netProfit = totalFeeCollected - totalExpenses;
            const financeMax = Math.max(1, totalFeeBilled, totalFeeCollected, totalExpenses, Math.abs(netProfit));
            const feePct = totalFeeBilled > 0 ? Math.round((totalFeeCollected / totalFeeBilled) * 100) : 0;
            const ringCircumference = 2 * Math.PI * 44;
            const ringOffset = ringCircumference - (feePct / 100) * ringCircumference;
            const maxClassStudents = Math.max(1, ...classes.map((c) => students.filter((s) => s.class_name === c.name && s.section === c.section).length));

            return (
              <div className="dash-animate">
                <div className="grid-cards">
                  <div className="kpi-card-fancy" onClick={() => canManageClassesAndStudents && setActiveTab('classes-students')}>
                    <div className="kpi-label">Total Students ({classes.length} Classes)</div>
                    <div className="kpi-value">{students.length}</div>
                    <small style={{ color: 'var(--muted)' }}>Click to manage class-wise</small>
                  </div>
                  <div className="kpi-card-fancy teal" onClick={() => canManageClassesAndStudents && setActiveTab('staff')}>
                    <div className="kpi-label">Teachers &amp; Staff</div>
                    <div className="kpi-value" style={{ color: 'var(--accent)' }}>{totalTeachers} / {totalOtherWorkers}</div>
                    <small style={{ color: 'var(--muted)' }}>Payroll: Rs. {totalPayroll.toLocaleString()}</small>
                  </div>
                  <div className="kpi-card-fancy amber" onClick={() => canPrintAndManageFees && setActiveTab('collect-fee')}>
                    <div className="kpi-label">Unpaid Total Fee</div>
                    <div className="kpi-value" style={{ color: 'var(--danger)' }}>Rs. {totalUnpaidFee.toLocaleString()}</div>
                    <small style={{ color: 'var(--muted)' }}>{oneMonthDefaulters.length} Defaulters (&gt;1 Month)</small>
                  </div>
                  <div className="kpi-card-fancy green" onClick={() => canPrintAndManageFees && setActiveTab('collect-fee')}>
                    <div className="kpi-label">Fee Collected ({feePct}%)</div>
                    <div className="kpi-value" style={{ color: 'var(--success)' }}>Rs. {totalFeeCollected.toLocaleString()}</div>
                    <small style={{ color: 'var(--muted)' }}>Net Profit: Rs. {netProfit.toLocaleString()}</small>
                  </div>
                </div>

                <div className="chart-grid">
                  <div className="card">
                    <h3 style={{ marginTop: 0 }}>Expenses &amp; Profit Financial Graph</h3>
                    <div className="bar-row">
                      <div className="bar-label">
                        <span>Total Fee Income (Collected)</span>
                        <span style={{ color: 'var(--success)' }}>Rs. {totalFeeCollected.toLocaleString()}</span>
                      </div>
                      <div className="bar-track">
                        <div className="bar-fill" style={{ width: `${Math.max(6, Math.round((totalFeeCollected / financeMax) * 100))}%`, background: 'linear-gradient(90deg, #10b981, #059669)' }} />
                      </div>
                    </div>
                    <div className="bar-row">
                      <div className="bar-label">
                        <span>Total Unpaid Fee (Receivable)</span>
                        <span style={{ color: 'var(--warning)' }}>Rs. {totalUnpaidFee.toLocaleString()}</span>
                      </div>
                      <div className="bar-track">
                        <div className="bar-fill" style={{ width: `${Math.max(6, Math.round((totalUnpaidFee / financeMax) * 100))}%`, background: 'linear-gradient(90deg, #f59e0b, #ea580c)' }} />
                      </div>
                    </div>
                    <div className="bar-row">
                      <div className="bar-label">
                        <span>Campus Expenses ({expenses.length} entries)</span>
                        <span style={{ color: 'var(--danger)' }}>Rs. {totalExpenses.toLocaleString()}</span>
                      </div>
                      <div className="bar-track">
                        <div className="bar-fill" style={{ width: `${Math.max(6, Math.round((totalExpenses / financeMax) * 100))}%`, background: 'linear-gradient(90deg, #f43f5e, #be123c)' }} />
                      </div>
                    </div>
                    <div className="bar-row">
                      <div className="bar-label">
                        <span>Net Profit (Income - Expenses)</span>
                        <span style={{ color: netProfit >= 0 ? 'var(--primary)' : 'var(--danger)' }}>Rs. {netProfit.toLocaleString()}</span>
                      </div>
                      <div className="bar-track">
                        <div className="bar-fill" style={{ width: `${Math.max(6, Math.round((Math.max(0, netProfit) / financeMax) * 100))}%` }} />
                      </div>
                    </div>

                    {canPrintAndManageFees && (
                      <form onSubmit={handleAddExpense} className="form-row" style={{ marginTop: 14, marginBottom: 0 }}>
                        <select value={expCategory} onChange={(e) => setExpCategory(e.target.value)}>
                          <option value="Utilities / Bills">Utilities / Bills</option>
                          <option value="Generator / UPS Fuel">Generator / UPS Fuel</option>
                          <option value="Stationery & Printing">Stationery &amp; Printing</option>
                          <option value="Repairs & Maintenance">Repairs &amp; Maintenance</option>
                        </select>
                        <input placeholder="Expense Description" value={expDesc} onChange={(e) => setExpDesc(e.target.value)} required />
                        <input type="number" placeholder="Amount (Rs.)" value={expAmount} onChange={(e) => setExpAmount(e.target.value)} required />
                        <button type="submit" className="btn btn-danger"><Plus size={14} /> Add Expense</button>
                      </form>
                    )}
                  </div>

                  <div className="card">
                    <h3 style={{ marginTop: 0 }}>Class-Wise Student Strength</h3>
                    {classes.map((c) => {
                      const count = students.filter((s) => s.class_name === c.name && s.section === c.section).length;
                      const widthPct = Math.max(8, Math.round((count / maxClassStudents) * 100));
                      return (
                        <div key={c.id} className="bar-row" style={{ cursor: 'pointer' }} onClick={() => {
                          setSelectedClassKey(`${c.name}|${c.section}|${c.track}`);
                          if (canManageClassesAndStudents) setActiveTab('classes-students');
                        }}>
                          <div className="bar-label">
                            <span>{c.name} - {c.section} ({c.track === 'REGULAR_SCHOOL' ? 'Regular' : 'Academy'})</span>
                            <span>{count} Students</span>
                          </div>
                          <div className="bar-track">
                            <div className="bar-fill" style={{ width: `${widthPct}%` }} />
                          </div>
                        </div>
                      );
                    })}

                    <h3 style={{ marginTop: 18 }}>Fee Collection &amp; Voucher Status</h3>
                    <div className="donut-wrap">
                      <svg width="110" height="110" className="donut-svg">
                        <circle cx="55" cy="55" r="44" fill="transparent" stroke="#e2e8f0" strokeWidth="12" />
                        <circle
                          cx="55" cy="55" r="44" fill="transparent" stroke="#16a34a" strokeWidth="12"
                          strokeDasharray={ringCircumference}
                          strokeDashoffset={ringOffset}
                          strokeLinecap="round"
                          className="donut-ring-anim"
                        />
                      </svg>
                      <div>
                        <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--success)' }}>{feePct}% Collected</div>
                        <div style={{ fontSize: '0.86rem', marginTop: 4 }}>Paid: <strong>{vouchers.filter((v) => v.status === 'PAID').length}</strong> Ã¢â‚¬Â¢ Partial: <strong>{vouchers.filter((v) => v.status === 'PARTIAL').length}</strong> Ã¢â‚¬Â¢ Unpaid: <strong>{vouchers.filter((v) => v.status === 'UNPAID').length}</strong></div>
                        <div style={{ fontSize: '0.86rem', color: 'var(--danger)', marginTop: 2 }}>Unpaid Balance: <strong>Rs. {totalUnpaidFee.toLocaleString()}</strong></div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <h3 style={{ margin: 0 }}>Teachers &amp; School Workers Overview</h3>
                    {user.role === 'SUPER_ADMIN' && (
                      <button className="btn btn-primary" onClick={() => setActiveTab('staff')}>
                        <Edit3 size={14} /> Add / Edit Teachers &amp; Staff
                      </button>
                    )}
                  </div>
                  <table>
                    <thead>
                      <tr><th>Code</th><th>Name</th><th>Role / Designation</th><th>Assigned Classes / Area</th><th>Phone</th><th>Salary</th></tr>
                    </thead>
                    <tbody>
                      {staffList.map((st) => (
                        <tr key={st.id}>
                          <td>{st.staff_code}</td>
                          <td><strong>{st.full_name}</strong></td>
                          <td><span className={`badge ${st.staff_type === 'TEACHER' ? 'badge-teacher' : 'badge-admin'}`}>{st.staff_type}</span> {st.designation}</td>
                          <td>{st.assigned_classes}</td>
                          <td>{st.phone}</td>
                          <td>Rs. {Number(st.base_salary || 0).toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {activeTab === 'teacher-salary' && user.role === 'TEACHER' && (() => {
            const currentStaff = staffList.find((st) => st.login_id && st.login_id.toLowerCase() === user.username.toLowerCase());
            const myPayslips = payrollRecords.filter((p) => currentStaff && p.staff_id === currentStaff.id);
            return (
              <div className="dash-animate">
                <div className="grid-cards">
                  <div className="kpi-card-fancy green">
                    <div className="kpi-label">My Base Monthly Salary</div>
                    <div className="kpi-value" style={{ color: 'var(--success)' }}>
                      Rs. {Number(currentStaff?.base_salary || 0).toLocaleString()}
                    </div>
                    <small style={{ color: 'var(--muted)' }}>{currentStaff?.designation || 'Teacher'} Ã¢â‚¬Â¢ {currentStaff?.staff_code || ''}</small>
                  </div>
                  <div className="kpi-card-fancy">
                    <div className="kpi-label">Paid Salary Slips</div>
                    <div className="kpi-value">{myPayslips.length}</div>
                    <small style={{ color: 'var(--muted)' }}>Recorded payouts</small>
                  </div>
                </div>
                <div className="card">
                  <h3 style={{ marginTop: 0 }}>My Salary History &amp; Slips</h3>
                  {myPayslips.length === 0 ? (
                    <p style={{ color: 'var(--muted)', margin: 0 }}>No salary payouts recorded yet.</p>
                  ) : (
                    <table>
                      <thead>
                        <tr><th>Month</th><th>Base Salary</th><th>Allowance</th><th>Deduction</th><th>Net Paid</th><th>Status</th></tr>
                      </thead>
                      <tbody>
                        {myPayslips.map((p) => (
                          <tr key={p.id}>
                            <td><strong>{p.salary_month}</strong></td>
                            <td>Rs. {Number(p.base_salary).toLocaleString()}</td>
                            <td>Rs. {Number(p.allowance || 0).toLocaleString()}</td>
                            <td>Rs. {Number(p.deduction || 0).toLocaleString()}</td>
                            <td><strong style={{ color: 'var(--success)' }}>Rs. {Number(p.net_salary).toLocaleString()}</strong></td>
                            <td><span className="badge badge-paid">{p.status}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            );
          })()}

          {activeTab === 'id-cards' && canManageClassesAndStudents && (() => {
            const adminCard: IdCardPerson = {
              id: 'admin-abdulaziz',
              code: 'ADMIN-001',
              name: 'Abdul Aziz',
              cardTitle: 'ADMIN IDENTITY CARD',
              backTitle: 'ADMIN IDENTITY CARD (BACK)',
              field3Label: 'DESIGNATION',
              field3Value: 'Super Admin',
              academicYear: '2026-2027',
              expiryDate: '20-May-2027',
              address: '19/9 R Gharbi, Kacha Khuh, Khanewal',
              bloodGroup: 'O+',
              phone: '+92 300 1234567',
              photoUrl: localStorage.getItem('ah_sms_avatar_abdulaziz@admin') || '',
            };
            const staffCards: IdCardPerson[] = staffList.map((st) => ({
              id: st.id,
              code: st.staff_code || 'EMP',
              name: st.full_name,
              cardTitle: st.staff_type === 'TEACHER' ? 'TEACHER IDENTITY CARD' : 'STAFF IDENTITY CARD',
              backTitle: st.staff_type === 'TEACHER' ? 'TEACHER IDENTITY CARD (BACK)' : 'STAFF IDENTITY CARD (BACK)',
              field3Label: 'DESIGNATION',
              field3Value: st.designation || st.staff_type || 'Staff',
              academicYear: '2026-2027',
              expiryDate: '20-May-2027',
              address: '19/9 R Gharbi, Kacha Khuh, Khanewal',
              bloodGroup: st.blood_group || 'O+',
              phone: st.phone || '+92 300 1234567',
              photoUrl: st.photo_url || '',
            }));
            const studentCards: IdCardPerson[] = students.map((s) => ({
              id: s.id,
              code: s.login_id || s.roll_number || s.registration_id,
              name: s.full_name,
              cardTitle: 'STUDENT IDENTITY CARD',
              backTitle: 'STUDENT IDENTITY CARD (BACK)',
              field3Label: 'CLASS',
              field3Value: `${s.class_name}${s.section ? `-${s.section}` : ''}`,
              academicYear: s.session_year || '2026-2027',
              expiryDate: '20-May-2027',
              address: s.address || '19/9 R Gharbi, Kacha Khuh, Khanewal',
              bloodGroup: s.blood_group || 'B+',
              phone: s.father_phone || '+92 300 1234567',
              photoUrl: s.photo_url || '',
            }));

            const visibleCards =
              idCardFilter === 'ADMIN'
                ? [adminCard]
                : idCardFilter === 'STAFF'
                ? staffCards
                : idCardFilter === 'STUDENTS'
                ? studentCards
                : [adminCard, ...staffCards, ...studentCards];

            const handleDesignUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => {
                const result = String(reader.result || '');
                localStorage.setItem('ah_sms_id_card_design', result);
                setIdCardDesign(result);
              };
              reader.readAsDataURL(file);
            };

            return (
              <div className="print-section">
                <div className="card no-print">
                  <h3 style={{ marginTop: 0 }}>ID Cards Generator (Front Design + Back Barcode)</h3>
                  <div className="form-row" style={{ alignItems: 'center' }}>
                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Upload Custom ID Card Design Picture:</label>
                      <input type="file" accept="image/*" onChange={handleDesignUpload} />
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      {idCardDesign && (
                        <button
                          type="button"
                          className="btn btn-outline"
                          onClick={() => {
                            localStorage.removeItem('ah_sms_id_card_design');
                            setIdCardDesign('');
                          }}
                        >
                          Reset Design
                        </button>
                      )}
                      <button type="button" className="btn btn-success" onClick={() => void printElementById('print-idcards-area', 'AH-School-ID-Cards')}>
                        <Printer size={16} /> Print All ID Cards ({visibleCards.length})
                      </button>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                    <button className={`btn ${idCardFilter === 'ALL' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setIdCardFilter('ALL')}>All ({1 + staffCards.length + studentCards.length})</button>
                    <button className={`btn ${idCardFilter === 'ADMIN' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setIdCardFilter('ADMIN')}>Admin (1)</button>
                    <button className={`btn ${idCardFilter === 'STAFF' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setIdCardFilter('STAFF')}>Teachers &amp; Staff ({staffCards.length})</button>
                    <button className={`btn ${idCardFilter === 'STUDENTS' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setIdCardFilter('STUDENTS')}>Students ({studentCards.length})</button>
                  </div>
                </div>

                <IdCardPrint people={visibleCards} designBg={idCardDesign} />
              </div>
            );
          })()}

          {activeTab === 'credentials-pdf' && canManageClassesAndStudents && (
            <div className="print-section">
              <div className="card no-print" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className={`btn ${credFilter === 'ALL' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setCredFilter('ALL')}>All IDs &amp; Passwords</button>
                  <button className={`btn ${credFilter === 'STUDENTS' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setCredFilter('STUDENTS')}>Students Only ({students.length})</button>
                  <button className={`btn ${credFilter === 'STAFF' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setCredFilter('STAFF')}>Teachers &amp; Staff ({staffList.filter((s) => s.login_id).length})</button>
                </div>
                <button className="btn btn-success" onClick={() => void printElementById('print-credentials-area', 'AH-School-Credentials')}>
                  <Printer size={16} /> Print / Save as PDF
                </button>
              </div>

              <div id="print-credentials-area" className="card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, borderBottom: '2px solid #0f4c81', paddingBottom: 10, marginBottom: 14 }}>
                  <img src="./logo.jpg" alt="AH Schools" style={{ width: 48, height: 48, borderRadius: 8, objectFit: 'cover' }} />
                  <div>
                    <h2 style={{ margin: 0, color: '#0f4c81', fontSize: '1.15rem' }}>A.H. School &amp; Academy (Kacha Khuh Campus)</h2>
                    <div style={{ fontSize: '0.82rem', color: '#475569' }}>Official Portal Login IDs &amp; Passwords Directory</div>
                  </div>
                </div>

                {(credFilter === 'ALL' || credFilter === 'STAFF') && (
                  <div style={{ marginBottom: 20 }}>
                    <h3 style={{ marginTop: 0 }}>Teachers &amp; Staff Credentials</h3>
                    <table>
                      <thead>
                        <tr><th>Code</th><th>Full Name</th><th>Role / Designation</th><th>Login ID</th><th>Password</th></tr>
                      </thead>
                      <tbody>
                        {staffList.filter((st) => st.login_id).map((st) => (
                          <tr key={st.id}>
                            <td>{st.staff_code}</td>
                            <td><strong>{st.full_name}</strong></td>
                            <td>{st.staff_type} Ã¢â‚¬â€ {st.designation}</td>
                            <td><strong>{st.login_id}</strong></td>
                            <td><code>{st.login_password || '123'}</code></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {(credFilter === 'ALL' || credFilter === 'STUDENTS') && (
                  <div>
                    <h3 style={{ marginTop: 0 }}>Student / Parent Portal Credentials</h3>
                    <table>
                      <thead>
                        <tr><th>Roll #</th><th>Student Name</th><th>Class &amp; Section</th><th>Father Name</th><th>Login ID</th><th>Password</th></tr>
                      </thead>
                      <tbody>
                        {students.map((s) => (
                          <tr key={s.id}>
                            <td>{s.roll_number}</td>
                            <td><strong>{s.full_name}</strong></td>
                            <td>{s.class_name}-{s.section}</td>
                            <td>{s.father_name}</td>
                            <td><strong>{s.login_id}</strong></td>
                            <td><code>{s.login_password || '123'}</code></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'salary-expenses' && (user.role === 'SUPER_ADMIN' || user.role === 'ACCOUNTANT') && (() => {
            const totalSalaryPaidThisMonth = payrollRecords
              .filter((p) => p.salary_month === salaryMonth)
              .reduce((acc, p) => acc + (Number(p.net_salary) || 0), 0);
            const totalAllSalaryExpenses = payrollRecords.reduce((acc, p) => acc + (Number(p.net_salary) || 0), 0);

            return (
              <div className="dash-animate">
                <div className="grid-cards">
                  <div className="kpi-card-fancy amber">
                    <div className="kpi-label">Salary Expenses ({salaryMonth})</div>
                    <div className="kpi-value" style={{ color: 'var(--danger)' }}>Rs. {totalSalaryPaidThisMonth.toLocaleString()}</div>
                    <small style={{ color: 'var(--muted)' }}>Included in Dashboard Expenses</small>
                  </div>
                  <div className="kpi-card-fancy">
                    <div className="kpi-label">Total Staff &amp; Teachers</div>
                    <div className="kpi-value">{staffList.length}</div>
                    <small style={{ color: 'var(--muted)' }}>All-Time Salary Paid: Rs. {totalAllSalaryExpenses.toLocaleString()}</small>
                  </div>
                </div>

                <div className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                    <h3 style={{ margin: 0 }}>Pay Monthly Staff Salaries (Records Salary Expense)</h3>
                    <input style={{ maxWidth: 200 }} value={salaryMonth} onChange={(e) => setSalaryMonth(e.target.value)} placeholder="Salary Month" />
                  </div>
                  <table>
                    <thead>
                      <tr><th>Employee</th><th>Role / Designation</th><th>Base Salary</th><th>Bonus / Allowance</th><th>Deduction</th><th>Net Payable</th><th>Action</th></tr>
                    </thead>
                    <tbody>
                      {staffList.map((st) => {
                        const alreadyPaid = payrollRecords.some((p) => p.staff_id === st.id && p.salary_month === salaryMonth);
                        const base = Number(st.base_salary) || 0;
                        const bonus = Number(salaryBonus[st.id] || 0);
                        const ded = Number(salaryDeduct[st.id] || 0);
                        const net = Math.max(0, base + bonus - ded);
                        return (
                          <tr key={st.id}>
                            <td><strong>{st.full_name}</strong><br /><small style={{ color: 'var(--muted)' }}>{st.staff_code}</small></td>
                            <td><span className={`badge ${st.staff_type === 'TEACHER' ? 'badge-teacher' : 'badge-admin'}`}>{st.staff_type}</span><br /><small>{st.designation}</small></td>
                            <td>Rs. {base.toLocaleString()}</td>
                            <td style={{ maxWidth: 110 }}>
                              <input type="number" placeholder="0" value={salaryBonus[st.id] ?? ''} onChange={(e) => setSalaryBonus({ ...salaryBonus, [st.id]: e.target.value })} />
                            </td>
                            <td style={{ maxWidth: 110 }}>
                              <input type="number" placeholder="0" value={salaryDeduct[st.id] ?? ''} onChange={(e) => setSalaryDeduct({ ...salaryDeduct, [st.id]: e.target.value })} />
                            </td>
                            <td><strong>Rs. {net.toLocaleString()}</strong></td>
                            <td>
                              {alreadyPaid ? (
                                <span className="badge badge-paid">PAID ({salaryMonth})</span>
                              ) : (
                                <button className="btn btn-success" onClick={() => handlePayStaffSalary(st)}>
                                  <DollarSign size={14} /> Pay &amp; Record Expense
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="card">
                  <h3 style={{ marginTop: 0 }}>Salary Expense History</h3>
                  <table>
                    <thead>
                      <tr><th>Month</th><th>Employee</th><th>Type</th><th>Base</th><th>Bonus</th><th>Deduction</th><th>Net Paid</th><th>Paid By</th></tr>
                    </thead>
                    <tbody>
                      {payrollRecords.map((p) => (
                        <tr key={p.id}>
                          <td>{p.salary_month}</td>
                          <td><strong>{p.staff_name}</strong></td>
                          <td>{p.staff_type}</td>
                          <td>Rs. {Number(p.base_salary).toLocaleString()}</td>
                          <td>Rs. {Number(p.allowance || 0).toLocaleString()}</td>
                          <td>Rs. {Number(p.deduction || 0).toLocaleString()}</td>
                          <td><strong style={{ color: 'var(--danger)' }}>Rs. {Number(p.net_salary).toLocaleString()}</strong></td>
                          <td>{p.paid_by}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {activeTab === 'timetable' && (() => {
            const myStudent = user.role === 'STUDENT_PARENT' ? students.find((s) => s.id === (user.student_id || 'stu-01')) : null;
            const visibleTimetable = timetable.filter((t) => {
              if (myStudent) return t.class_name === myStudent.class_name && t.section === myStudent.section;
              if (ttFilterClass === 'ALL') return true;
              return `${t.class_name}|${t.section}` === ttFilterClass;
            });

            return (
              <div className="dash-animate">
                {user.role === 'SUPER_ADMIN' && (
                  <div className="card">
                    <h3 style={{ marginTop: 0 }}>{editingTtId ? 'Edit Timetable Slot (Admin Only)' : 'Add Timetable Slot (Admin Only)'}</h3>
                    <form onSubmit={handleSaveTimetable}>
                      <div className="form-row">
                        <select value={ttForm.class_name} onChange={(e) => setTtForm({ ...ttForm, class_name: e.target.value })}>
                          {Array.from(new Set(classes.map((c) => c.name))).map((name) => (
                            <option key={name} value={name}>{name}</option>
                          ))}
                        </select>
                        <input placeholder="Section (e.g. A)" value={ttForm.section} onChange={(e) => setTtForm({ ...ttForm, section: e.target.value })} required />
                        <input placeholder="Days (e.g. Mon - Sat)" value={ttForm.day} onChange={(e) => setTtForm({ ...ttForm, day: e.target.value })} required />
                        <input placeholder="Period & Time" value={ttForm.period} onChange={(e) => setTtForm({ ...ttForm, period: e.target.value })} required />
                      </div>
                      <div className="form-row">
                        <input placeholder="Subject *" value={ttForm.subject} onChange={(e) => setTtForm({ ...ttForm, subject: e.target.value })} required />
                        <select value={ttForm.teacher_name} onChange={(e) => setTtForm({ ...ttForm, teacher_name: e.target.value })}>
                          {staffList.filter((st) => st.staff_type === 'TEACHER').map((st) => (
                            <option key={st.id} value={st.full_name}>{st.full_name}</option>
                          ))}
                        </select>
                        <input placeholder="Room / Lab" value={ttForm.room} onChange={(e) => setTtForm({ ...ttForm, room: e.target.value })} />
                      </div>
                      <div style={{ display: 'flex', gap: 10 }}>
                        <button type="submit" className="btn btn-primary">
                          <Plus size={15} /> {editingTtId ? 'Update Timetable Slot' : 'Add Timetable Slot'}
                        </button>
                        {editingTtId && (
                          <button type="button" className="btn btn-outline" onClick={() => setEditingTtId(null)}>Cancel</button>
                        )}
                      </div>
                    </form>
                  </div>
                )}

                <div className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                    <h3 style={{ margin: 0 }}>
                      Campus Timetable {myStudent ? `(${myStudent.class_name}-${myStudent.section})` : ''}
                    </h3>
                    {!myStudent && (
                      <select style={{ maxWidth: 220 }} value={ttFilterClass} onChange={(e) => setTtFilterClass(e.target.value)}>
                        <option value="ALL">All Classes</option>
                        {classes.map((c) => (
                          <option key={c.id} value={`${c.name}|${c.section}`}>{c.name} - {c.section}</option>
                        ))}
                      </select>
                    )}
                  </div>
                  <table>
                    <thead>
                      <tr>
                        <th>Class</th><th>Days</th><th>Period &amp; Time</th><th>Subject</th><th>Teacher</th><th>Room</th>
                        {user.role === 'SUPER_ADMIN' && <th>Actions</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {visibleTimetable.map((t) => (
                        <tr key={t.id}>
                          <td><strong>{t.class_name}-{t.section}</strong></td>
                          <td>{t.day}</td>
                          <td>{t.period}</td>
                          <td><span className="badge badge-teacher">{t.subject}</span></td>
                          <td>{t.teacher_name}</td>
                          <td>{t.room}</td>
                          {user.role === 'SUPER_ADMIN' && (
                            <td style={{ display: 'flex', gap: 6 }}>
                              <button
                                className="btn btn-outline"
                                onClick={() => {
                                  setEditingTtId(t.id);
                                  setTtForm({ class_name: t.class_name, section: t.section, day: t.day, period: t.period, subject: t.subject, teacher_name: t.teacher_name, room: t.room });
                                }}
                              >
                                <Edit3 size={14} />
                              </button>
                              <button className="btn btn-danger" onClick={() => handleDeleteTimetable(t.id)}>
                                <Trash2 size={14} />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {activeTab === 'staff' && canManageClassesAndStudents && (
            <div className="dash-animate">
              {user.role === 'SUPER_ADMIN' && (
                <div className="card">
                  <h3 style={{ marginTop: 0 }}>
                    {editingStaffId ? 'Edit Teacher / School Worker Information' : 'Add New Teacher / School Worker (Admin Only)'}
                  </h3>
                  <form onSubmit={handleSaveStaff}>
                    <div className="form-row">
                      <input placeholder="Full Name *" value={staffForm.full_name} onChange={(e) => setStaffForm({ ...staffForm, full_name: e.target.value })} required />
                      <select value={staffForm.staff_type} onChange={(e) => setStaffForm({ ...staffForm, staff_type: e.target.value })}>
                        <option value="TEACHER">Teacher</option>
                        <option value="ADMIN_CLERK">Admin / Clerk</option>
                        <option value="ACCOUNTANT">Accountant</option>
                        <option value="SUPPORT_STAFF">Support Worker (Peon / Security / Driver)</option>
                      </select>
                      <input placeholder="Designation (e.g. Senior Math Teacher)" value={staffForm.designation} onChange={(e) => setStaffForm({ ...staffForm, designation: e.target.value })} required />
                      <input placeholder="Qualification (e.g. M.Sc, B.Ed)" value={staffForm.qualification} onChange={(e) => setStaffForm({ ...staffForm, qualification: e.target.value })} />
                    </div>
                    <div className="form-row">
                      <input placeholder="CNIC" value={staffForm.cnic} onChange={(e) => setStaffForm({ ...staffForm, cnic: e.target.value })} />
                      <input placeholder="Phone Number" value={staffForm.phone} onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })} />
                      <input placeholder="Assigned Classes & Subjects (e.g. 9th-A: Physics)" value={staffForm.assigned_classes} onChange={(e) => setStaffForm({ ...staffForm, assigned_classes: e.target.value })} />
                      <input type="number" placeholder="Monthly Base Salary (Rs.)" value={staffForm.base_salary} onChange={(e) => setStaffForm({ ...staffForm, base_salary: e.target.value })} />
                    </div>
                    <div className="form-row" style={{ background: '#f8fafc', padding: 10, borderRadius: 8, border: '1px dashed var(--border)' }}>
                      <select value={assignClsChoice} onChange={(e) => setAssignClsChoice(e.target.value)}>
                        {classes.map((c) => <option key={c.id} value={`${c.name}-${c.section}`}>{c.name}-{c.section}</option>)}
                      </select>
                      <input placeholder="Subject to Assign (e.g. Physics)" value={assignSubChoice} onChange={(e) => setAssignSubChoice(e.target.value)} />
                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => {
                          if (!assignSubChoice.trim()) return;
                          const entry = `${assignClsChoice}: ${assignSubChoice.trim()}`;
                          const next = staffForm.assigned_classes ? `${staffForm.assigned_classes}, ${entry}` : entry;
                          setStaffForm({ ...staffForm, assigned_classes: next });
                          setAssignSubChoice('');
                        }}
                      >
                        <Plus size={14} /> Assign Class &amp; Subject
                      </button>
                    </div>
                    <div className="form-row">
                      <input type="date" title="Joining Date" value={staffForm.joining_date} onChange={(e) => setStaffForm({ ...staffForm, joining_date: e.target.value })} />
                      <input placeholder="Unique Login ID (for Teacher/Clerk Portal)" value={staffForm.login_id} onChange={(e) => setStaffForm({ ...staffForm, login_id: e.target.value })} />
                      <input placeholder="Portal Password" value={staffForm.login_password} onChange={(e) => setStaffForm({ ...staffForm, login_password: e.target.value })} />
                      <select value={staffForm.status} onChange={(e) => setStaffForm({ ...staffForm, status: e.target.value })}>
                        <option value="ACTIVE">ACTIVE</option>
                        <option value="ON_LEAVE">ON_LEAVE</option>
                        <option value="INACTIVE">INACTIVE</option>
                      </select>
                    </div>
                    <div className="form-row" style={{ alignItems: 'center' }}>
                      <select value={staffForm.blood_group} onChange={(e) => setStaffForm({ ...staffForm, blood_group: e.target.value })}>
                        <option value="A+">Blood Group: A+</option>
                        <option value="A-">Blood Group: A-</option>
                        <option value="B+">Blood Group: B+</option>
                        <option value="B-">Blood Group: B-</option>
                        <option value="O+">Blood Group: O+</option>
                        <option value="O-">Blood Group: O-</option>
                        <option value="AB+">Blood Group: AB+</option>
                        <option value="AB-">Blood Group: AB-</option>
                      </select>
                      <div>
                        <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Upload Photo (For ID Card):</label>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const reader = new FileReader();
                            reader.onload = () => setStaffForm({ ...staffForm, photo_url: String(reader.result || '') });
                            reader.readAsDataURL(file);
                          }}
                        />
                      </div>
                      {staffForm.photo_url && (
                        <img src={staffForm.photo_url} alt="Preview" style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 6, border: '2px solid #b88b32' }} />
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 10 }}>
                      <button type="submit" className="btn btn-primary">
                        <Plus size={15} /> {editingStaffId ? 'Update Teacher / Staff Record' : 'Add Teacher / Staff'}
                      </button>
                      {editingStaffId && (
                        <button type="button" className="btn btn-outline" onClick={() => setEditingStaffId(null)}>Cancel</button>
                      )}
                    </div>
                  </form>
                </div>
              )}

              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                  <h3 style={{ margin: 0 }}>Teachers &amp; School Workers Directory ({staffList.length})</h3>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className={`btn ${staffFilter === 'ALL' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setStaffFilter('ALL')}>All</button>
                    <button className={`btn ${staffFilter === 'TEACHER' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setStaffFilter('TEACHER')}>Teachers</button>
                    <button className={`btn ${staffFilter === 'OFFICE' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setStaffFilter('OFFICE')}>Clerks &amp; Accounts</button>
                    <button className={`btn ${staffFilter === 'SUPPORT_STAFF' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setStaffFilter('SUPPORT_STAFF')}>Support Workers</button>
                  </div>
                </div>
                <table>
                  <thead>
                    <tr><th>Code</th><th>Name &amp; Qualification</th><th>Type &amp; Designation</th><th>Classes / Area</th><th>Login ID</th><th>Salary</th><th>Action</th></tr>
                  </thead>
                  <tbody>
                    {staffList
                      .filter((st) => {
                        if (staffFilter === 'ALL') return true;
                        if (staffFilter === 'OFFICE') return st.staff_type === 'ADMIN_CLERK' || st.staff_type === 'ACCOUNTANT';
                        return st.staff_type === staffFilter;
                      })
                      .map((st) => (
                        <tr key={st.id}>
                          <td>{st.staff_code}</td>
                          <td><strong>{st.full_name}</strong><br /><small style={{ color: 'var(--muted)' }}>{st.qualification} Ã¢â‚¬Â¢ {st.phone}</small></td>
                          <td><span className={`badge ${st.staff_type === 'TEACHER' ? 'badge-teacher' : 'badge-admin'}`}>{st.staff_type}</span><br /><small>{st.designation}</small></td>
                          <td>{st.assigned_classes}</td>
                          <td>{st.login_id ? `${st.login_id} (pass: ${st.login_password})` : 'N/A'}</td>
                          <td>Rs. {Number(st.base_salary || 0).toLocaleString()}</td>
                          <td>
                            {user.role === 'SUPER_ADMIN' ? (
                              <button className="btn btn-outline" onClick={() => startEditStaff(st)}>
                                <Edit3 size={14} /> Edit
                              </button>
                            ) : (
                              <span style={{ color: 'var(--muted)', fontSize: '0.8rem' }}>View Only</span>
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'classes-students' && canManageClassesAndStudents && (
            <div>
              <div className="card">
                <h3 style={{ marginTop: 0 }}>1. Add New Class</h3>
                <form onSubmit={handleAddClass} className="form-row">
                  <input placeholder="Class Name (e.g. 8th, Nursery)" value={newClassName} onChange={(e) => setNewClassName(e.target.value)} required />
                  <input placeholder="Section (e.g. A)" value={newClassSection} onChange={(e) => setNewClassSection(e.target.value)} required />
                  <select value={newClassTrack} onChange={(e) => setNewClassTrack(e.target.value)}>
                    <option value="REGULAR_SCHOOL">Regular School</option>
                    <option value="EVENING_ACADEMY">Evening Academy</option>
                  </select>
                  <input type="number" placeholder="Default Tuition Fee" value={newClassTuition} onChange={(e) => setNewClassTuition(e.target.value)} />
                  <button type="submit" className="btn btn-primary"><Plus size={15} /> Add Class</button>
                </form>
              </div>

              <div className="card">
                <h3 style={{ marginTop: 0 }}>2. Select Class (View &amp; Admit Class-Wise)</h3>
                <select value={selectedClassKey} onChange={(e) => setSelectedClassKey(e.target.value)}>
                  {classes.map((c) => (
                    <option key={c.id} value={`${c.name}|${c.section}|${c.track}`}>
                      {c.name} - Section {c.section} ({c.track === 'REGULAR_SCHOOL' ? 'Regular School' : 'Evening Academy'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="card">
                <h3 style={{ marginTop: 0 }}>
                  {editingStudentId ? `Edit Student Information` : `3. Admit Student into ${selClsName} - ${selClsSec}`}
                </h3>
                <form onSubmit={handleSaveStudent}>
                  <div className="form-row">
                    <input placeholder="Student Full Name *" value={stuForm.full_name} onChange={(e) => setStuForm({ ...stuForm, full_name: e.target.value })} required />
                    <input placeholder="Student B-Form / CNIC" value={stuForm.b_form_cnic} onChange={(e) => setStuForm({ ...stuForm, b_form_cnic: e.target.value })} />
                    <input type="date" title="Date of Birth" value={stuForm.date_of_birth} onChange={(e) => setStuForm({ ...stuForm, date_of_birth: e.target.value })} />
                    <select value={stuForm.gender} onChange={(e) => setStuForm({ ...stuForm, gender: e.target.value })}>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                    </select>
                  </div>
                  <div className="form-row">
                    <input placeholder="Father / Guardian Name *" value={stuForm.father_name} onChange={(e) => setStuForm({ ...stuForm, father_name: e.target.value })} required />
                    <input placeholder="Father CNIC" value={stuForm.father_cnic} onChange={(e) => setStuForm({ ...stuForm, father_cnic: e.target.value })} />
                    <input placeholder="Father Primary Phone" value={stuForm.father_phone} onChange={(e) => setStuForm({ ...stuForm, father_phone: e.target.value })} />
                    <input placeholder="Secondary Phone" value={stuForm.father_secondary_phone} onChange={(e) => setStuForm({ ...stuForm, father_secondary_phone: e.target.value })} />
                  </div>
                  <div className="form-row">
                    <input placeholder="Residential Address" value={stuForm.address} onChange={(e) => setStuForm({ ...stuForm, address: e.target.value })} />
                    <input placeholder="Previous School / Academy" value={stuForm.previous_school} onChange={(e) => setStuForm({ ...stuForm, previous_school: e.target.value })} />
                    <input type="number" placeholder="Monthly Fee Discount (Rs.)" value={stuForm.default_discount} onChange={(e) => setStuForm({ ...stuForm, default_discount: e.target.value })} />
                    <input placeholder="Student Portal Password (auto if blank)" value={stuForm.login_password} onChange={(e) => setStuForm({ ...stuForm, login_password: e.target.value })} />
                  </div>
                  <div className="form-row" style={{ alignItems: 'center' }}>
                    <select value={stuForm.blood_group} onChange={(e) => setStuForm({ ...stuForm, blood_group: e.target.value })}>
                      <option value="B+">Blood Group: B+</option>
                      <option value="B-">Blood Group: B-</option>
                      <option value="A+">Blood Group: A+</option>
                      <option value="A-">Blood Group: A-</option>
                      <option value="O+">Blood Group: O+</option>
                      <option value="O-">Blood Group: O-</option>
                      <option value="AB+">Blood Group: AB+</option>
                      <option value="AB-">Blood Group: AB-</option>
                    </select>
                    <div>
                      <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Add Student Photo (For ID Card):</label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => setStuForm({ ...stuForm, photo_url: String(reader.result || '') });
                          reader.readAsDataURL(file);
                        }}
                      />
                    </div>
                    {stuForm.photo_url && (
                      <img src={stuForm.photo_url} alt="Student Preview" style={{ width: 52, height: 56, objectFit: 'cover', borderRadius: 6, border: '2px solid #b88b32' }} />
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 10 }}>
                    <button type="submit" className="btn btn-primary">
                      <Plus size={15} /> {editingStudentId ? 'Update Student Record' : 'Admit Student & Generate Unique ID'}
                    </button>
                    {editingStudentId && (
                      <button type="button" className="btn btn-outline" onClick={() => setEditingStudentId(null)}>Cancel</button>
                    )}
                  </div>
                </form>
              </div>

              <div className="card">
                <h3 style={{ marginTop: 0 }}>Students in {selClsName} - {selClsSec} ({classStudents.length})</h3>
                <table>
                  <thead>
                    <tr><th>Roll #</th><th>Unique Login ID</th><th>Student Name</th><th>Father Name &amp; Phone</th><th>Discount</th><th>Action</th></tr>
                  </thead>
                  <tbody>
                    {classStudents.map((s) => (
                      <tr key={s.id}>
                        <td>{s.roll_number}</td>
                        <td><strong>{s.login_id}</strong> (pass: {s.login_password || '123'})</td>
                        <td>{s.full_name}</td>
                        <td>{s.father_name} ({s.father_phone})</td>
                        <td>Rs. {s.default_discount || 0}</td>
                        <td>
                          <button className="btn btn-outline" onClick={() => startEditStudent(s)}>
                            <Edit3 size={14} /> Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'batch-vouchers' && canPrintAndManageFees && (
            <div>
              <div className="card no-print">
                <h3 style={{ marginTop: 0 }}>Whole-Class Fee Generation &amp; Batch Voucher Printing</h3>
                <div className="form-row">
                  <select value={selectedClassKey} onChange={(e) => setSelectedClassKey(e.target.value)}>
                    {classes.map((c) => (
                      <option key={c.id} value={`${c.name}|${c.section}|${c.track}`}>
                        {c.name} - {c.section} ({c.track === 'REGULAR_SCHOOL' ? 'Regular' : 'Academy'})
                      </option>
                    ))}
                  </select>
                  <input placeholder="Billing Month" value={feeMonth} onChange={(e) => setFeeMonth(e.target.value)} />
                  <input type="date" value={feeDueDate} onChange={(e) => setFeeDueDate(e.target.value)} />
                  <input type="number" placeholder="Class Tuition Fee" value={feeTuition} onChange={(e) => setFeeTuition(e.target.value)} />
                  <input type="number" placeholder="Other Charges" value={feeOther} onChange={(e) => setFeeOther(e.target.value)} />
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                  <button className="btn btn-success" onClick={handleGenerateClassFees}>
                    <Plus size={15} /> Generate Whole Class Fees ({classStudents.length} Students)
                  </button>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input type="checkbox" style={{ width: 'auto' }} checked={batchUnpaidOnly} onChange={(e) => setBatchUnpaidOnly(e.target.checked)} />
                    Unpaid / Partial Only
                  </label>
                  <button className="btn btn-primary" onClick={() => void printElementById('print-vouchers-area', 'AH-School-Class-Fee-Vouchers')}>
                    <Printer size={16} /> Print Whole Class ({filteredBatchVouchers.length} Vouchers)
                  </button>
                </div>

                {filteredBatchVouchers.length > 0 && (
                  <table style={{ marginTop: 14 }}>
                    <thead>
                      <tr><th>Voucher #</th><th>Student</th><th>Tuition + Other</th><th>Per-Student Discount</th><th>Net Payable</th><th>Status</th></tr>
                    </thead>
                    <tbody>
                      {filteredBatchVouchers.map((v) => (
                        <tr key={v.id}>
                          <td>{v.voucher_number}</td>
                          <td>{v.student_name} ({v.roll_number})</td>
                          <td>Rs. {v.tuition_amount + v.other_charges}</td>
                          <td style={{ maxWidth: 120 }}>
                            <input
                              type="number"
                              value={v.discount_amount}
                              onChange={(e) => updateVoucherDiscount(v.id, Number(e.target.value))}
                            />
                          </td>
                          <td><strong>Rs. {v.total_payable}</strong></td>
                          <td><span className={`badge badge-${v.status.toLowerCase()}`}>{v.status}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
              <FeeChallanPrint vouchers={filteredBatchVouchers} />
            </div>
          )}

          {activeTab === 'collect-fee' && canPrintAndManageFees && (
            <div>
              <div className="card">
                <h3 style={{ marginTop: 0 }}>Pay / Collect Student Fee</h3>
                <form onSubmit={handleCollectFee} className="form-row">
                  <select value={payVoucherId} onChange={(e) => {
                    setPayVoucherId(e.target.value);
                    const found = vouchers.find((v) => v.id === e.target.value);
                    if (found) setPayAmount(String(found.total_payable - found.paid_amount));
                  }} required>
                    <option value="">-- Select Student Voucher --</option>
                    {vouchers.filter((v) => v.status !== 'PAID').map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.student_name} ({v.class_name}) Ã¢â‚¬Â¢ {v.billing_month} Ã¢â‚¬Â¢ Due: Rs. {v.total_payable - v.paid_amount}
                      </option>
                    ))}
                  </select>
                  <input type="number" placeholder="Amount Paid (Rs.)" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} required />
                  <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                    <option value="CASH">Cash</option>
                    <option value="BANK">Bank Deposit</option>
                    <option value="JAZZCASH_EASYPAISA">JazzCash / EasyPaisa</option>
                  </select>
                  <button type="submit" className="btn btn-success"><DollarSign size={15} /> Record Payment &amp; Update Record</button>
                </form>
              </div>

              <div className="card">
                <h3 style={{ marginTop: 0, color: 'var(--danger)' }}>
                  Fee Defaulters (Overdue After 1 Month / &gt; 30 Days) Ã¢â‚¬â€ {oneMonthDefaulters.length} Student(s)
                </h3>
                {oneMonthDefaulters.length === 0 ? (
                  <p style={{ color: 'var(--muted)', margin: 0 }}>No students are overdue beyond 30 days.</p>
                ) : (
                  <table>
                    <thead>
                      <tr><th>Voucher #</th><th>Student</th><th>Class</th><th>Month</th><th>Due Date</th><th>Overdue</th><th>Unpaid Balance</th><th>Action</th></tr>
                    </thead>
                    <tbody>
                      {oneMonthDefaulters.map((d) => (
                        <tr key={d.id}>
                          <td>{d.voucher_number}</td>
                          <td><strong>{d.student_name}</strong> ({d.roll_number})</td>
                          <td>{d.class_name}-{d.section}</td>
                          <td>{d.billing_month}</td>
                          <td>{d.due_date}</td>
                          <td><span className="badge badge-unpaid">{d.daysOverdue} days</span></td>
                          <td><strong style={{ color: 'var(--danger)' }}>Rs. {d.balance.toLocaleString()}</strong></td>
                          <td>
                            <button className="btn btn-primary" onClick={() => { setPayVoucherId(d.id); setPayAmount(String(d.balance)); }}>
                              Collect Now
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="card">
                <h3 style={{ marginTop: 0 }}>Recent Fee Payments</h3>
                <table>
                  <thead>
                    <tr><th>Receipt #</th><th>Student</th><th>Amount Paid</th><th>Method</th><th>Collected By</th></tr>
                  </thead>
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td>{p.receipt_number}</td>
                        <td>{p.student_name}</td>
                        <td><strong>Rs. {p.amount_paid}</strong></td>
                        <td>{p.payment_method}</td>
                        <td>{p.collected_by}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'attendance' && (
            <div>
              <QrAttendanceScanner
                students={students}
                onMarkPresent={(id) => markAttendanceOffline(id, 'PRESENT')}
              />
              <div className="card">
                <h3 style={{ marginTop: 0 }}>Daily Student Attendance ({selClsName} - {selClsSec})</h3>
              <div style={{ marginBottom: 12 }}>
                <select value={selectedClassKey} onChange={(e) => setSelectedClassKey(e.target.value)}>
                  {classes.map((c) => (
                    <option key={c.id} value={`${c.name}|${c.section}|${c.track}`}>{c.name} - {c.section}</option>
                  ))}
                </select>
              </div>
              <table>
                <thead>
                  <tr><th>Roll #</th><th>Student</th><th>Mark Today</th></tr>
                </thead>
                <tbody>
                  {classStudents.map((s) => (
                    <tr key={s.id}>
                      <td>{s.roll_number}</td>
                      <td>{s.full_name}</td>
                      <td style={{ display: 'flex', gap: 6 }}>
                        <button className="btn btn-success" onClick={() => markAttendanceOffline(s.id, 'PRESENT')}>Present</button>
                        <button className="btn btn-danger" onClick={() => markAttendanceOffline(s.id, 'ABSENT')}>Absent</button>
                        <button className="btn btn-outline" onClick={() => markAttendanceOffline(s.id, 'LEAVE')}>Leave</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          )}

          {activeTab === 'teacher-homework' && canEditAcademics && (() => {
            const currentStaff = staffList.find((st) => st.login_id && st.login_id.toLowerCase() === user.username.toLowerCase());
            const assignedList = (currentStaff?.assigned_classes || '').split(',').map((s: string) => s.trim()).filter(Boolean);
            const [hwCls, hwSec] = hwClassTarget.split('|');
            return (
              <div className="dash-animate">
                {assignedList.length > 0 && (
                  <div className="card">
                    <h3 style={{ marginTop: 0 }}>My Assigned Classes &amp; Subjects (By Admin)</h3>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {assignedList.map((item: string, idx: number) => {
                        const [clsPart, subPart] = item.split(':').map((x) => x.trim());
                        const [cName, cSec] = (clsPart || '9th-A').split('-');
                        return (
                          <button
                            key={idx}
                            type="button"
                            className="btn btn-outline"
                            onClick={() => {
                              setHwClassTarget(`${cName}|${cSec || 'A'}`);
                              if (subPart) setHwSubject(subPart);
                            }}
                          >
                            {item}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="card">
                  <h3 style={{ marginTop: 0 }}>Post Daily Homework ({hwCls} - {hwSec})</h3>
                  <form onSubmit={handleAddHomework}>
                    <div className="form-row">
                      <select value={hwClassTarget} onChange={(e) => setHwClassTarget(e.target.value)}>
                        {classes.map((c) => <option key={c.id} value={`${c.name}|${c.section}`}>{c.name} - {c.section}</option>)}
                      </select>
                      <input placeholder="Subject (e.g. Physics)" value={hwSubject} onChange={(e) => setHwSubject(e.target.value)} required />
                      <input placeholder="Homework Title" value={hwTitle} onChange={(e) => setHwTitle(e.target.value)} required />
                      <input type="date" value={hwDue} onChange={(e) => setHwDue(e.target.value)} />
                    </div>
                    <div className="form-row">
                      <textarea placeholder="Homework Instructions / Pages / Questions" value={hwDesc} onChange={(e) => setHwDesc(e.target.value)} />
                    </div>
                    <button type="submit" className="btn btn-primary"><Plus size={15} /> Publish Daily Homework</button>
                  </form>
                </div>

                <div className="card">
                  <h3 style={{ marginTop: 0 }}>Published Homework ({homework.length})</h3>
                  <table>
                    <thead>
                      <tr><th>Class</th><th>Subject</th><th>Title &amp; Details</th><th>Due Date</th><th>Teacher</th></tr>
                    </thead>
                    <tbody>
                      {homework.map((h) => (
                        <tr key={h.id}>
                          <td>{h.class_name}-{h.section}</td>
                          <td><span className="badge badge-teacher">{h.subject}</span></td>
                          <td><strong>{h.title}</strong><br /><small style={{ color: 'var(--muted)' }}>{h.description}</small></td>
                          <td>{h.due_date}</td>
                          <td>{h.assigned_by || user.full_name}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {activeTab === 'teacher-marks' && canEditAcademics && (() => {
            const currentStaff = staffList.find((st) => st.login_id && st.login_id.toLowerCase() === user.username.toLowerCase());
            const assignedList = (currentStaff?.assigned_classes || '').split(',').map((s: string) => s.trim()).filter(Boolean);
            const [mCls, mSec] = markClassTarget.split('|');
            const targetStudents = students.filter((s) => s.class_name === mCls && s.section === mSec);

            return (
              <div className="dash-animate">
                <div className="card">
                  <h3 style={{ marginTop: 0 }}>Assigned Classes &amp; Subjects (Select to Upload Marks)</h3>
                  {assignedList.length > 0 ? (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                      {assignedList.map((item: string, idx: number) => {
                        const [clsPart, subPart] = item.split(':').map((x) => x.trim());
                        const [cName, cSec] = (clsPart || '9th-A').split('-');
                        return (
                          <button
                            key={idx}
                            type="button"
                            className={`btn ${markClassTarget === `${cName}|${cSec || 'A'}` && markSubjectEn === (subPart || markSubjectEn) ? 'btn-primary' : 'btn-outline'}`}
                            onClick={() => {
                              setMarkClassTarget(`${cName}|${cSec || 'A'}`);
                              if (subPart) setMarkSubjectEn(subPart);
                            }}
                          >
                            {item}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p style={{ color: 'var(--muted)', fontSize: '0.86rem' }}>Select any class &amp; subject below:</p>
                  )}

                  <form onSubmit={handleSaveClassMarks}>
                    <div className="form-row">
                      <select value={markClassTarget} onChange={(e) => setMarkClassTarget(e.target.value)}>
                        {classes.map((c) => <option key={c.id} value={`${c.name}|${c.section}`}>{c.name} - {c.section}</option>)}
                      </select>
                      <input placeholder="Exam Name (e.g. Monthly Test)" value={markExam} onChange={(e) => setMarkExam(e.target.value)} required />
                      <input placeholder="Subject (English)" value={markSubjectEn} onChange={(e) => setMarkSubjectEn(e.target.value)} required />
                      <input placeholder="Subject (Urdu Optional)" value={markSubjectUr} onChange={(e) => setMarkSubjectUr(e.target.value)} />
                      <input type="number" placeholder="Total Marks" value={markTotal} onChange={(e) => setMarkTotal(e.target.value)} required />
                    </div>

                    <table>
                      <thead>
                        <tr><th>Roll #</th><th>Student Name</th><th>Total Marks</th><th>Obtained Marks</th><th>Current Saved</th></tr>
                      </thead>
                      <tbody>
                        {targetStudents.map((stu) => {
                          const existing = marks.find((m) => m.student_id === stu.id && m.exam_name === markExam && m.subject_en === markSubjectEn);
                          return (
                            <tr key={stu.id}>
                              <td>{stu.roll_number}</td>
                              <td><strong>{stu.full_name}</strong></td>
                              <td>{markTotal}</td>
                              <td style={{ maxWidth: 140 }}>
                                <input
                                  type="number"
                                  min={0}
                                  max={Number(markTotal) || 100}
                                  placeholder={existing ? String(existing.obtained_marks) : 'Enter marks'}
                                  value={batchMarksInput[stu.id] ?? ''}
                                  onChange={(e) => setBatchMarksInput({ ...batchMarksInput, [stu.id]: e.target.value })}
                                />
                              </td>
                              <td>
                                {existing ? (
                                  <span className="badge badge-paid">{existing.obtained_marks}/{existing.total_marks} ({existing.grade})</span>
                                ) : (
                                  <span style={{ color: 'var(--muted)', fontSize: '0.8rem' }}>Not uploaded</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    <div style={{ marginTop: 14 }}>
                      <button type="submit" className="btn btn-success"><Plus size={15} /> Upload / Update Class Marks</button>
                    </div>
                  </form>
                </div>
              </div>
            );
          })()}

          {activeTab === 'notif-events-edit' && canEditAcademics && (
            <div>
              <div className="card">
                <h3 style={{ marginTop: 0 }}>Post Notification (Admin / Teacher)</h3>
                <form onSubmit={handleAddNotification} className="form-row">
                  <input placeholder="Notice Title" value={notifTitle} onChange={(e) => setNotifTitle(e.target.value)} required />
                  <input placeholder="Message" value={notifMsg} onChange={(e) => setNotifMsg(e.target.value)} required />
                  <select value={notifPriority} onChange={(e) => setNotifPriority(e.target.value as 'NORMAL' | 'URGENT')}>
                    <option value="NORMAL">Normal</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                  <button type="submit" className="btn btn-primary"><Plus size={15} /> Publish Notice</button>
                </form>
              </div>
              <div className="card">
                <h3 style={{ marginTop: 0 }}>Add Campus Event</h3>
                <form onSubmit={handleAddEvent} className="form-row">
                  <input placeholder="Event Title" value={evtTitle} onChange={(e) => setEvtTitle(e.target.value)} required />
                  <input type="date" value={evtDate} onChange={(e) => setEvtDate(e.target.value)} />
                  <input placeholder="Time" value={evtTime} onChange={(e) => setEvtTime(e.target.value)} />
                  <input placeholder="Venue" value={evtVenue} onChange={(e) => setEvtVenue(e.target.value)} />
                  <input placeholder="Description" value={evtDesc} onChange={(e) => setEvtDesc(e.target.value)} />
                  <button type="submit" className="btn btn-primary"><Plus size={15} /> Add Event</button>
                </form>
              </div>
            </div>
          )}

          {activeTab === 'portal-fees' && (
            <div>
              <div className="card no-print">
                <h3 style={{ marginTop: 0 }}>My Fee Status &amp; Challans</h3>
                <table>
                  <thead>
                    <tr><th>Voucher #</th><th>Month</th><th>Total</th><th>Paid</th><th>Status</th><th>Action</th></tr>
                  </thead>
                  <tbody>
                    {vouchers.filter((v) => v.student_id === (user.student_id || 'stu-01')).map((v) => (
                      <tr key={v.id}>
                        <td>{v.voucher_number}</td>
                        <td>{v.billing_month}</td>
                        <td>Rs. {v.total_payable}</td>
                        <td>Rs. {v.paid_amount}</td>
                        <td><span className={`badge badge-${v.status.toLowerCase()}`}>{v.status}</span></td>
                        <td>
                          <button className="btn btn-primary" onClick={() => void printElementById('print-vouchers-area', 'AH-School-Student-Fee-Challan')}>
                            <Printer size={14} /> Print / Download
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <FeeChallanPrint vouchers={vouchers.filter((v) => v.student_id === (user.student_id || 'stu-01'))} />
            </div>
          )}

          {activeTab === 'portal-notifications' && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Notifications (Admin &amp; Teachers)</h3>
              {notifications.map((n) => (
                <div key={n.id} style={{ borderBottom: '1px solid var(--border)', padding: '12px 0' }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 }}>
                    <span className={`badge ${n.sender_role === 'ADMIN' ? 'badge-admin' : 'badge-teacher'}`}>
                      {n.sender_role === 'ADMIN' ? 'Admin Notice' : 'Teacher Alert'}
                    </span>
                    <strong>{n.title}</strong>
                    {n.priority === 'URGENT' && <AlertTriangle size={14} color="var(--danger)" />}
                  </div>
                  <p style={{ margin: '4px 0', fontSize: '0.9rem' }}>{n.message}</p>
                  <small style={{ color: 'var(--muted)' }}>From: {n.sender_name}</small>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'portal-events' && (
            <div className="grid-cards">
              {events.map((e) => (
                <div key={e.id} className="card">
                  <span className="badge badge-admin">{e.category}</span>
                  <h3 style={{ margin: '8px 0 4px' }}>{e.title}</h3>
                  <div style={{ fontSize: '0.85rem', color: 'var(--muted)', marginBottom: 8 }}>
                    {e.event_date} Ã¢â‚¬Â¢ {e.event_time} Ã¢â‚¬Â¢ {e.venue}
                  </div>
                  <p style={{ margin: 0, fontSize: '0.9rem' }}>{e.description}</p>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'about' && about && (
            <div>
              <div className="card">
                <h2 style={{ marginTop: 0, color: 'var(--primary)' }}>{about.campus_name}</h2>
                <p style={{ color: 'var(--muted)' }}>{about.campus_address} Ã¢â‚¬Â¢ {about.campus_phone}</p>
                {canManageClassesAndStudents ? (
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Editable Campus Mission:</label>
                    <textarea value={about.mission_statement} onChange={(e) => updateAboutField('mission_statement', e.target.value)} />
                  </div>
                ) : (
                  <p><strong>Mission:</strong> {about.mission_statement}</p>
                )}
              </div>
              <div className="grid-cards">
                <div className="card">
                  <span className="badge badge-admin">Vision of the CEO</span>
                  <h3 style={{ margin: '8px 0 4px' }}>{about.ceo_name}</h3>
                  <div style={{ fontSize: '0.82rem', color: 'var(--muted)', marginBottom: 8 }}>{about.ceo_title}</div>
                  {canManageClassesAndStudents ? (
                    <textarea value={about.ceo_vision} onChange={(e) => updateAboutField('ceo_vision', e.target.value)} />
                  ) : (
                    <p style={{ margin: 0 }}>{about.ceo_vision}</p>
                  )}
                </div>
                <div className="card">
                  <span className="badge badge-teacher">Message &amp; Vision of the Principal</span>
                  <h3 style={{ margin: '8px 0 4px' }}>{about.principal_name}</h3>
                  <div style={{ fontSize: '0.82rem', color: 'var(--muted)', marginBottom: 8 }}>{about.principal_title}</div>
                  {canManageClassesAndStudents ? (
                    <textarea value={about.principal_vision} onChange={(e) => updateAboutField('principal_vision', e.target.value)} />
                  ) : (
                    <p style={{ margin: 0 }}>{about.principal_vision}</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'portal-homework' && (() => {
            const myStudent = students.find((s) => s.id === (user.student_id || 'stu-01'));
            const myHomework = homework.filter(
              (h) => !myStudent || (h.class_name === myStudent.class_name && h.section === myStudent.section)
            );
            return (
              <div className="card dash-animate">
                <h3 style={{ marginTop: 0 }}>Daily Homework ({myStudent ? `${myStudent.class_name}-${myStudent.section}` : 'My Class'})</h3>
                {myHomework.length === 0 ? (
                  <p style={{ color: 'var(--muted)' }}>No homework posted for your class yet.</p>
                ) : (
                  <table>
                    <thead>
                      <tr><th>Subject</th><th>Title &amp; Instructions</th><th>Due Date</th><th>Teacher</th></tr>
                    </thead>
                    <tbody>
                      {myHomework.map((h) => (
                        <tr key={h.id}>
                          <td><span className="badge badge-teacher">{h.subject}</span></td>
                          <td><strong>{h.title}</strong><br /><small style={{ color: 'var(--muted)' }}>{h.description}</small></td>
                          <td>{h.due_date}</td>
                          <td>{h.assigned_by || 'Class Teacher'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            );
          })()}

          {activeTab === 'portal-marks' && (() => {
            const myMarks = marks.filter((m) => !m.student_id || m.student_id === (user.student_id || 'stu-01'));
            const totalSum = myMarks.reduce((acc, m) => acc + (Number(m.total_marks) || 0), 0);
            const obtSum = myMarks.reduce((acc, m) => acc + (Number(m.obtained_marks) || 0), 0);
            const overallPct = totalSum > 0 ? Math.round((obtSum / totalSum) * 100) : 0;

            return (
              <div className="card dash-animate">
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                  <h3 style={{ margin: 0 }}>Exam Marks &amp; Bilingual Result Card</h3>
                  <span className="badge badge-paid" style={{ fontSize: '0.88rem', padding: '6px 12px' }}>
                    Overall: {obtSum} / {totalSum} ({overallPct}%)
                  </span>
                </div>
                <table>
                  <thead>
                    <tr><th>Exam</th><th>Subject (English / Ã˜Â§Ã˜Â±Ã˜Â¯Ã™Ë†)</th><th>Total</th><th>Obtained</th><th>Grade</th><th>Teacher</th><th>Remarks</th></tr>
                  </thead>
                  <tbody>
                    {myMarks.map((m) => (
                      <tr key={m.id}>
                        <td>{m.exam_name || 'Monthly Test'}</td>
                        <td>{m.subject_en} {m.subject_ur ? `(${m.subject_ur})` : ''}</td>
                        <td>{m.total_marks}</td>
                        <td><strong>{m.obtained_marks}</strong></td>
                        <td><span className="badge badge-paid">{m.grade}</span></td>
                        <td>{m.teacher_name || 'Subject Teacher'}</td>
                        <td>{m.remarks}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })()}
        </main>
      </div>
    </div>
  );
}

export default App;
