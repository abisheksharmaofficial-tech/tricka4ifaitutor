import { initializeApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import bundledFirebaseConfig from '../firebase-applet-config.json';

const viteEnv =
  (typeof import.meta !== 'undefined'
    ? (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    : undefined) || {};

const envOrFallback = (key: string, fallback: string): string => {
  const val = viteEnv[key];
  return typeof val === 'string' && val.trim() ? val.trim() : fallback;
};

const useSameOriginAuth =
  String(viteEnv.VITE_AUTH_SAME_ORIGIN || '').trim().toLowerCase() === 'true' &&
  typeof window !== 'undefined' &&
  window.location.protocol === 'https:';

export const firebaseConfig = {
  apiKey: envOrFallback('VITE_FIREBASE_API_KEY', bundledFirebaseConfig.apiKey),
  authDomain: useSameOriginAuth
    ? window.location.hostname
    : envOrFallback('VITE_FIREBASE_AUTH_DOMAIN', bundledFirebaseConfig.authDomain),
  projectId: envOrFallback('VITE_FIREBASE_PROJECT_ID', bundledFirebaseConfig.projectId),
  storageBucket: envOrFallback('VITE_FIREBASE_STORAGE_BUCKET', bundledFirebaseConfig.storageBucket),
  messagingSenderId: envOrFallback(
    'VITE_FIREBASE_MESSAGING_SENDER_ID',
    bundledFirebaseConfig.messagingSenderId
  ),
  appId: envOrFallback('VITE_FIREBASE_APP_ID', bundledFirebaseConfig.appId),
  firestoreDatabaseId: envOrFallback(
    'VITE_FIREBASE_DATABASE_ID',
    bundledFirebaseConfig.firestoreDatabaseId
  ),
};

// Optional override via VITE_ALLOWED_ADMIN_EMAIL; never hardcoded in source
export const ALLOWED_ADMIN_EMAIL = envOrFallback('VITE_ALLOWED_ADMIN_EMAIL', '').toLowerCase();

export const FIREBASE_CONSOLE_LINKS = {
  overview: `https://console.firebase.google.com/project/${firebaseConfig.projectId}/overview`,
  authProviders: `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`,
  authSettings: `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`,
  firestoreData: `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data`,
  firestoreRules: `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/rules`,
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function isAuthorizedConnectedAdmin(user: User | null | undefined): boolean {
  if (!user || !user.email || !user.emailVerified) return false;
  const email = user.email.trim().toLowerCase();
  if (ALLOWED_ADMIN_EMAIL) {
    return email === ALLOWED_ADMIN_EMAIL;
  }
  return Boolean(email);
}

export interface GlobalModelFirestoreMeta {
  hasModel: boolean;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  locked: boolean;
  version: number;
  modelUrl?: string;
}

async function ensureConnectedOwnerAndAdminDoc(user: User, email: string): Promise<void> {
  const ownerRef = doc(db, 'app_config', 'admin_owner');
  try {
    const ownerSnap = await getDoc(ownerRef);
    if (!ownerSnap.exists()) {
      await setDoc(ownerRef, {
        ownerUid: user.uid,
        ownerEmail: email,
        claimedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const ownerData = ownerSnap.data() as { ownerUid?: string; ownerEmail?: string } | undefined;
      if (ownerData?.ownerUid && ownerData.ownerUid !== user.uid) {
        const myAdminSnap = await getDoc(doc(db, 'admins', user.uid));
        if (!myAdminSnap.exists() && (!ALLOWED_ADMIN_EMAIL || email !== ALLOWED_ADMIN_EMAIL)) {
          throw new Error(
            `এই Google অ্যাকাউন্টটি (${email}) অনুমোদিত Firebase অ্যাডমিন হিসেবে নিবন্ধিত নয়।`
          );
        }
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('অনুমোদিত Firebase অ্যাডমিন')) {
      throw err;
    }
    console.warn('Non-fatal Firestore admin_owner check skipped:', err);
  }

  const adminPath = `admins/${user.uid}`;
  try {
    const adminRef = doc(db, 'admins', user.uid);
    const snap = await getDoc(adminRef);
    if (!snap.exists()) {
      await setDoc(adminRef, {
        uid: user.uid,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(adminRef, {
        email,
        updatedAt: serverTimestamp(),
      });
    }
    await testConnection();
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, adminPath);
    } catch (wrapped) {
      console.warn('Non-fatal Firestore admin sync skipped:', wrapped);
    }
  }
}

async function finalizeAuthorizedAdminUser(user: User): Promise<{
  idToken: string;
  email: string;
  uid: string;
}> {
  const email = String(user.email || '').trim().toLowerCase();
  if (!user.emailVerified || !email) {
    await signOut(auth).catch(() => {});
    throw new Error('যাচাইকৃত Google ইমেইল পাওয়া যায়নি। অনুগ্রহ করে আবার সাইন ইন করুন।');
  }
  if (ALLOWED_ADMIN_EMAIL && email !== ALLOWED_ADMIN_EMAIL) {
    await signOut(auth).catch(() => {});
    throw new Error(
      `অনুমোদিত নয়: শুধুমাত্র নির্ধারিত অ্যাডমিন ইমেইল (${ALLOWED_ADMIN_EMAIL}) দিয়েই সাইন ইন করা যাবে।`
    );
  }
  try {
    await ensureConnectedOwnerAndAdminDoc(user, email);
  } catch (err) {
    await signOut(auth).catch(() => {});
    throw err;
  }
  const idToken = await user.getIdToken(true);
  return { idToken, email, uid: user.uid };
}

let redirectResolutionPromise: Promise<{
  idToken: string;
  email: string;
  uid: string;
} | null> | null = null;

async function waitForFirebaseUser(): Promise<User | null> {
  if (typeof auth.authStateReady === 'function') {
    await auth.authStateReady();
    if (auth.currentUser) return auth.currentUser;
  }
  return await new Promise<User | null>((resolve) => {
    let settled = false;
    let unsub: (() => void) | null = null;
    const done = (u: User | null) => {
      if (settled) return;
      settled = true;
      if (unsub) {
        try {
          unsub();
        } catch {
          // Ignore unsubscribe timing edge case
        }
      }
      resolve(u);
    };
    const timer = window.setTimeout(() => done(auth.currentUser), 2500);
    unsub = onAuthStateChanged(
      auth,
      (u) => {
        window.clearTimeout(timer);
        done(u);
      },
      () => {
        window.clearTimeout(timer);
        done(null);
      }
    );
  });
}

const REDIRECT_PENDING_KEY = 'tricka4if_fb_redirect_pending';

function markRedirectPending(): void {
  try {
    sessionStorage.setItem(REDIRECT_PENDING_KEY, String(Date.now()));
  } catch {
    // Ignore storage restriction
  }
}

function consumeRedirectPending(): boolean {
  try {
    const val = sessionStorage.getItem(REDIRECT_PENDING_KEY);
    sessionStorage.removeItem(REDIRECT_PENDING_KEY);
    if (!val) return false;
    const ts = Number(val);
    return Number.isFinite(ts) && Date.now() - ts < 10 * 60 * 1000;
  } catch {
    return false;
  }
}

export function completeAdminRedirectSignIn(): Promise<{
  idToken: string;
  email: string;
  uid: string;
} | null> {
  if (redirectResolutionPromise) {
    return redirectResolutionPromise;
  }
  redirectResolutionPromise = (async () => {
    const wasPending = consumeRedirectPending();
    try {
      const cred = await getRedirectResult(auth);
      if (cred?.user) {
        return await finalizeAuthorizedAdminUser(cred.user);
      }
      if (wasPending) {
        const existingUser = await waitForFirebaseUser();
        if (existingUser) {
          return await finalizeAuthorizedAdminUser(existingUser);
        }
        throw new Error(
          'ব্রাউজারের থার্ড-পার্টি স্টোরেজ ব্লকের কারণে Google রিডাইরেক্ট সেশন ফিরে আসেনি। অনুগ্রহ করে এই সাইটের জন্য পপআপ Allow করে আবার Google সাইন-ইন করুন।'
        );
      }
      return null;
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/unauthorized-domain' && typeof window !== 'undefined') {
        throw new Error(
          `এই ডোমেইনটি (${window.location.hostname}) Firebase Authorized Domains-এ যুক্ত নেই। Firebase Console -> Authentication -> Settings -> Authorized domains-এ ডোমেইনটি যোগ করুন।`
        );
      }
      throw err;
    }
  })();
  return redirectResolutionPromise;
}

export async function getFreshAdminFirebaseIdToken(forceRefresh = false): Promise<string | null> {
  try {
    const user = await waitForFirebaseUser();
    if (!isAuthorizedConnectedAdmin(user)) return null;
    return await user!.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

export async function signInConnectedAdminWithGoogle(): Promise<{
  idToken: string;
  email: string;
  uid: string;
}> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({
    ...(ALLOWED_ADMIN_EMAIL ? { login_hint: ALLOWED_ADMIN_EMAIL } : {}),
    prompt: 'select_account',
  });

  try {
    const cred = await signInWithPopup(auth, provider);
    return await finalizeAuthorizedAdminUser(cred.user);
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-blocked') {
      markRedirectPending();
      await signInWithRedirect(auth, provider);
      throw new Error('পপআপ ব্লক থাকায় Google লগইন পেজে রিডাইরেক্ট করা হচ্ছে...');
    }
    if (code === 'auth/cancelled-popup-request') {
      throw new Error('আগের লগইন পপআপটি বাতিল হয়েছে। অনুগ্রহ করে আবার "Google দিয়ে সরাসরি সাইন ইন করুন" বাটনে ক্লিক করুন।');
    }
    if (code === 'auth/popup-closed-by-user') {
      throw new Error('Google লগইন পপআপটি বন্ধ করা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
    }
    if (code === 'auth/unauthorized-domain' && typeof window !== 'undefined') {
      throw new Error(
        `ডোমেইন অনুমোদিত নয় (${window.location.hostname}): Firebase Console -> Authentication -> Settings -> Authorized domains-এ আপনার Vercel/Cloudflare ডোমেইন যোগ করুন।`
      );
    }
    throw err;
  }
}

export async function syncGlobalModelToFirestore(meta: GlobalModelFirestoreMeta): Promise<void> {
  const currentUser = auth.currentUser;
  const adminEmail = String(currentUser?.email || '').trim().toLowerCase();
  if (!isAuthorizedConnectedAdmin(currentUser) || !currentUser || !adminEmail) return;
  const path = 'app_config/global_model';
  const safeMime = ['model/gltf-binary', 'model/gltf+json', 'application/octet-stream'].includes(
    String(meta.mimeType || '')
  )
    ? String(meta.mimeType)
    : 'model/gltf-binary';
  const safeFilename = String(meta.filename || '')
    .replace(/[^a-zA-Z0-9._\- ()]/g, '_')
    .slice(0, 128);
  const boundedSize = Math.min(52428800, Math.max(0, Number(meta.sizeBytes) || 0));
  const boundedVersion = Math.min(1000000, Math.max(0, Number(meta.version) || 0));
  try {
    await setDoc(doc(db, 'app_config', 'global_model'), {
      hasModel: Boolean(meta.hasModel),
      filename: safeFilename,
      mimeType: safeMime,
      sizeBytes: boundedSize,
      locked: Boolean(meta.locked),
      version: boundedVersion,
      ...(meta.modelUrl && /^https:\/\//i.test(meta.modelUrl)
        ? { modelUrl: String(meta.modelUrl).slice(0, 512) }
        : { modelUrl: '' }),
      ownerUid: currentUser.uid,
      updatedBy: adminEmail,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function signOutFirebaseAdmin(): Promise<void> {
  await signOut(auth).catch(() => {});
}

export interface StudentDirectoryRecord {
  id: string;
  email: string;
  name?: string;
  subscriptionStatus?: string;
  effectiveSubscriptionStatus?: string;
  subscriptionExpiresAt?: string | null;
  isLifetime?: boolean;
  maxDevices?: number;
  activeDevicesCount?: number;
  totalXp?: number;
  createdAt?: string;
  lastLoginAt?: string | null;
}

export async function syncStudentToFirestore(
  student: StudentDirectoryRecord
): Promise<{ ok: boolean; error?: string }> {
  const currentUser = await waitForFirebaseUser();
  if (!isAuthorizedConnectedAdmin(currentUser) || !currentUser) {
    return {
      ok: false,
      error: 'Firebase Google অ্যাডমিন সেশন পাওয়া যায়নি (প্রথমে Google দিয়ে সাইন ইন করুন)',
    };
  }
  const safeId = String(student.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const safeEmail = String(student.email || '').trim().toLowerCase().slice(0, 120);
  if (!safeId || !safeEmail) {
    return { ok: false, error: 'Invalid student id or email' };
  }
  try {
    await setDoc(doc(db, 'students', safeId), {
      id: safeId,
      email: safeEmail,
      name: String(student.name || '').slice(0, 120),
      subscriptionStatus: student.subscriptionStatus === 'paused' ? 'paused' : 'active',
      effectiveSubscriptionStatus:
        student.effectiveSubscriptionStatus === 'paused'
          ? 'paused'
          : student.effectiveSubscriptionStatus === 'expired'
            ? 'expired'
            : 'active',
      subscriptionExpiresAt: student.subscriptionExpiresAt ? String(student.subscriptionExpiresAt) : null,
      isLifetime: Boolean(student.isLifetime),
      maxDevices: Math.min(20, Math.max(1, Number(student.maxDevices) || 1)),
      activeDevicesCount: Math.min(20, Math.max(0, Number(student.activeDevicesCount) || 0)),
      totalXp: Math.max(0, Number(student.totalXp) || 0),
      createdAt: String(student.createdAt || new Date().toISOString()),
      lastLoginAt: student.lastLoginAt ? String(student.lastLoginAt) : null,
      ownerUid: currentUser.uid,
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn('Non-fatal Firestore student sync skipped:', err);
    return { ok: false, error: message };
  }
}

export async function listStudentsFromFirestore(): Promise<StudentDirectoryRecord[]> {
  const currentUser = await waitForFirebaseUser();
  if (!isAuthorizedConnectedAdmin(currentUser) || !currentUser) return [];
  try {
    const snap = await getDocs(collection(db, 'students'));
    const out: StudentDirectoryRecord[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      if (d && typeof d.id === 'string' && typeof d.email === 'string') {
        out.push({
          id: d.id,
          email: d.email,
          name: typeof d.name === 'string' ? d.name : '',
          subscriptionStatus: typeof d.subscriptionStatus === 'string' ? d.subscriptionStatus : 'active',
          effectiveSubscriptionStatus:
            typeof d.effectiveSubscriptionStatus === 'string' ? d.effectiveSubscriptionStatus : 'active',
          subscriptionExpiresAt:
            typeof d.subscriptionExpiresAt === 'string' ? d.subscriptionExpiresAt : null,
          isLifetime: Boolean(d.isLifetime),
          maxDevices: Number(d.maxDevices) || 1,
          activeDevicesCount: Number(d.activeDevicesCount) || 0,
          totalXp: Number(d.totalXp) || 0,
          createdAt: typeof d.createdAt === 'string' ? d.createdAt : '',
          lastLoginAt: typeof d.lastLoginAt === 'string' ? d.lastLoginAt : null,
        });
      }
    });
    return out;
  } catch (err) {
    console.warn('Non-fatal Firestore student list read skipped:', err);
    return [];
  }
}

export async function deleteStudentFromFirestore(studentId: string): Promise<void> {
  const currentUser = await waitForFirebaseUser();
  if (!isAuthorizedConnectedAdmin(currentUser) || !currentUser) return;
  const safeId = String(studentId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeId) return;
  try {
    await deleteDoc(doc(db, 'students', safeId));
  } catch (err) {
    console.warn('Non-fatal Firestore student delete skipped:', err);
  }
}
