import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  Firestore,
  getDoc,
  getFirestore,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  setDoc,
  Unsubscribe,
} from 'firebase/firestore';
import { EntityType, Role } from '../../sync-engine/src';

export interface FirebaseConfigData {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

const FB_CONFIG_KEY = 'ah_sms_firebase_config';

export const DEFAULT_FIREBASE_CONFIG: FirebaseConfigData = {
  apiKey: 'AIzaSyDEy8FxqMVfd3OYKDSzXqMC0KToJCj7evs',
  authDomain: 'ah-school-8de3c.firebaseapp.com',
  projectId: 'ah-school-8de3c',
  storageBucket: 'ah-school-8de3c.firebasestorage.app',
  messagingSenderId: '874143455685',
  appId: '1:874143455685:web:0440dadf2316e3c00513ac',
};

export const FIRESTORE_ENTITIES: EntityType[] = [
  'classes',
  'students',
  'staff',
  'fee_structures',
  'fee_vouchers',
  'fee_payments',
  'expenses',
  'payroll_records',
  'timetable',
  'attendance_records',
  'notifications',
  'events',
  'homework',
  'exam_marks',
  'campus_about_leadership',
  'families',
];

let mainApp: FirebaseApp | null = null;
let mainAuth: Auth | null = null;
let mainDb: Firestore | null = null;

export function getSavedFirebaseConfig(): FirebaseConfigData | null {
  try {
    const raw = localStorage.getItem(FB_CONFIG_KEY);
    if (!raw) return DEFAULT_FIREBASE_CONFIG;
    const parsed = JSON.parse(raw) as FirebaseConfigData;
    if (!parsed.apiKey || !parsed.projectId || !parsed.appId) return DEFAULT_FIREBASE_CONFIG;
    return parsed;
  } catch {
    return DEFAULT_FIREBASE_CONFIG;
  }
}

export function saveFirebaseConfig(config: FirebaseConfigData): void {
  localStorage.setItem(FB_CONFIG_KEY, JSON.stringify(config));
  resetFirebaseInstance();
  initFirebaseIfConfigured();
}

export function clearFirebaseConfig(): void {
  localStorage.removeItem(FB_CONFIG_KEY);
  resetFirebaseInstance();
}

function resetFirebaseInstance(): void {
  mainApp = null;
  mainAuth = null;
  mainDb = null;
}

export function initFirebaseIfConfigured(): { app: FirebaseApp; auth: Auth; db: Firestore } | null {
  if (mainApp && mainAuth && mainDb) {
    return { app: mainApp, auth: mainAuth, db: mainDb };
  }
  const cfg = getSavedFirebaseConfig();
  if (!cfg) return null;

  const existing = getApps().find((a) => a.name === '[DEFAULT]');
  mainApp = existing || initializeApp(cfg);
  mainAuth = getAuth(mainApp);

  try {
    mainDb = initializeFirestore(mainApp, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
  } catch {
    mainDb = getFirestore(mainApp);
  }

  return { app: mainApp, auth: mainAuth, db: mainDb };
}

export function isFirebaseEnabled(): boolean {
  return Boolean(initFirebaseIfConfigured());
}

export function toFirebaseEmail(loginId: string): string {
  const clean = loginId.trim().toLowerCase();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return clean;
  return `${clean.replace(/@/g, '.')}@ahschools.local`;
}

export interface FirebaseUserProfile {
  id: string;
  username: string;
  full_name: string;
  role: Role;
  student_id?: string;
}

export async function firebaseSignIn(
  loginId: string,
  password: string,
  localStudents: Array<Record<string, unknown>>,
  localStaff: Array<Record<string, unknown>>
): Promise<FirebaseUserProfile> {
  const fb = initFirebaseIfConfigured();
  if (!fb) throw new Error('Firebase is not configured');

  const email = toFirebaseEmail(loginId);

  const ensureProfileDoc = async (uid: string, fallback: FirebaseUserProfile): Promise<FirebaseUserProfile> => {
    const ref = doc(fb.db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as FirebaseUserProfile;
      return { ...fallback, ...data, id: uid };
    }
    await setDoc(ref, fallback, { merge: true });
    return { ...fallback, id: uid };
  };

  try {
    const cred = await signInWithEmailAndPassword(fb.auth, email, password);
    const isSuper = loginId.trim().toLowerCase() === 'abdulaziz@admin';
    return await ensureProfileDoc(cred.user.uid, {
      id: cred.user.uid,
      username: loginId.trim(),
      full_name: isSuper ? 'Abdul Aziz (Super Admin)' : loginId.trim(),
      role: isSuper ? 'SUPER_ADMIN' : 'STUDENT_PARENT',
    });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code !== 'auth/user-not-found' && code !== 'auth/invalid-credential') {
      throw err;
    }

    // Auto-provision Super Admin or matched local Student/Staff into Firebase Auth on first login
    let profile: FirebaseUserProfile | null = null;

    if (loginId.trim().toLowerCase() === 'abdulaziz@admin' && password === 'admin51214') {
      profile = {
        id: 'u-super',
        username: 'abdulaziz@admin',
        full_name: 'Abdul Aziz (Super Admin)',
        role: 'SUPER_ADMIN',
      };
    } else {
      const matchedStaff = localStaff.find(
        (st) => st.login_id && String(st.login_id).toLowerCase() === loginId.trim().toLowerCase() && String(st.login_password || '') === password
      );
      if (matchedStaff) {
        const mappedRole: Role =
          matchedStaff.staff_type === 'ADMIN_CLERK'
            ? 'ADMIN_CLERK'
            : matchedStaff.staff_type === 'ACCOUNTANT'
            ? 'ACCOUNTANT'
            : 'TEACHER';
        profile = {
          id: `u-${matchedStaff.id}`,
          username: String(matchedStaff.login_id),
          full_name: String(matchedStaff.full_name),
          role: mappedRole,
        };
      } else {
        const matchedStu = localStudents.find(
          (s) => s.login_id && String(s.login_id).toLowerCase() === loginId.trim().toLowerCase() && String(s.login_password || '') === password
        );
        if (matchedStu) {
          profile = {
            id: `u-${matchedStu.id}`,
            username: String(matchedStu.login_id),
            full_name: `${matchedStu.full_name} (Student/Parent)`,
            role: 'STUDENT_PARENT',
            student_id: String(matchedStu.id),
          };
        }
      }
    }

    if (!profile) {
      throw new Error('Invalid Unique ID or Password');
    }

    const created = await createUserWithEmailAndPassword(fb.auth, email, password);
    return await ensureProfileDoc(created.user.uid, { ...profile, id: created.user.uid });
  }
}

export async function firebaseSignOutUser(): Promise<void> {
  const fb = initFirebaseIfConfigured();
  if (fb) {
    await signOut(fb.auth);
  }
}

// Creates a Student or Teacher Firebase Auth account without signing out the currently logged-in Admin
export async function provisionFirebaseAccount(
  loginId: string,
  password: string,
  profile: Omit<FirebaseUserProfile, 'id'>
): Promise<void> {
  const fb = initFirebaseIfConfigured();
  const cfg = getSavedFirebaseConfig();
  if (!fb || !cfg || !loginId.trim() || !password) return;

  const secondaryName = 'secondary-provisioner';
  const secApp = getApps().find((a) => a.name === secondaryName) || initializeApp(cfg, secondaryName);
  const secAuth = getAuth(secApp);
  const email = toFirebaseEmail(loginId);

  try {
    const cred = await createUserWithEmailAndPassword(secAuth, email, password);
    await setDoc(doc(fb.db, 'users', cred.user.uid), { ...profile, id: cred.user.uid }, { merge: true });
    await signOut(secAuth);
  } catch (err) {
    // If account already exists, ignore silently
    console.warn('Firebase provision note:', err);
  }
}

export async function writeEntityToFirestore(
  entity: EntityType,
  id: string,
  operation: 'CREATE' | 'UPDATE' | 'DELETE',
  payload?: Record<string, unknown>
): Promise<void> {
  const fb = initFirebaseIfConfigured();
  if (!fb) return;

  const ref = doc(fb.db, entity, id);
  if (operation === 'DELETE') {
    await deleteDoc(ref);
  } else if (payload) {
    await setDoc(ref, { ...payload, id }, { merge: true });
  }
}

export function subscribeFirestoreCollections(
  onEntityUpdate: (entity: EntityType, items: Array<Record<string, unknown> & { id: string }>) => void
): () => void {
  const fb = initFirebaseIfConfigured();
  if (!fb) return () => {};

  const unsubs: Unsubscribe[] = FIRESTORE_ENTITIES.map((entity) =>
    onSnapshot(
      collection(fb.db, entity),
      (snapshot) => {
        const items = snapshot.docs.map((d) => ({
          ...(d.data() as Record<string, unknown>),
          id: d.id,
        }));
        onEntityUpdate(entity, items);
      },
      (err) => {
        console.warn(`Firestore listener (${entity}):`, err.message);
      }
    )
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}
