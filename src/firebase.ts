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
  doc,
  getDoc,
  getDocFromServer,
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

export const firebaseConfig = {
  apiKey: envOrFallback('VITE_FIREBASE_API_KEY', bundledFirebaseConfig.apiKey),
  authDomain: envOrFallback('VITE_FIREBASE_AUTH_DOMAIN', bundledFirebaseConfig.authDomain),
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

export const ALLOWED_ADMIN_EMAIL = envOrFallback(
  'VITE_ALLOWED_ADMIN_EMAIL',
  'abishek.sharma.official@gmail.com'
).toLowerCase();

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
  if (!user || !user.email) return false;
  return Boolean(user.emailVerified && user.email.trim().toLowerCase() === ALLOWED_ADMIN_EMAIL);
}

export interface GlobalModelFirestoreMeta {
  hasModel: boolean;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  locked: boolean;
  version: number;
}

async function syncAdminRecordNonBlocking(user: User): Promise<void> {
  const adminPath = `admins/${user.uid}`;
  try {
    const adminRef = doc(db, 'admins', user.uid);
    const snap = await getDoc(adminRef);
    if (!snap.exists()) {
      await setDoc(adminRef, {
        uid: user.uid,
        email: ALLOWED_ADMIN_EMAIL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(adminRef, {
        email: ALLOWED_ADMIN_EMAIL,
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
  if (!user.emailVerified || email !== ALLOWED_ADMIN_EMAIL) {
    await signOut(auth).catch(() => {});
    throw new Error(
      `অনুমোদিত নয়: শুধুমাত্র সংযুক্ত Firebase ইমেইল (${ALLOWED_ADMIN_EMAIL}) দিয়েই অ্যাডমিন প্যানেলে সাইন ইন করা যাবে।`
    );
  }
  await syncAdminRecordNonBlocking(user);
  const idToken = await user.getIdToken(true);
  return { idToken, email: ALLOWED_ADMIN_EMAIL, uid: user.uid };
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

export function completeAdminRedirectSignIn(): Promise<{
  idToken: string;
  email: string;
  uid: string;
} | null> {
  if (redirectResolutionPromise) {
    return redirectResolutionPromise;
  }
  redirectResolutionPromise = (async () => {
    try {
      const cred = await getRedirectResult(auth);
      if (cred?.user) {
        return await finalizeAuthorizedAdminUser(cred.user);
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
    login_hint: ALLOWED_ADMIN_EMAIL,
    prompt: 'select_account',
  });

  try {
    const cred = await signInWithPopup(auth, provider);
    return await finalizeAuthorizedAdminUser(cred.user);
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-blocked' || code === 'auth/cancelled-popup-request') {
      await signInWithRedirect(auth, provider);
      throw new Error('পপআপ ব্লক থাকায় Google লগইন পেজে রিডাইরেক্ট করা হচ্ছে...');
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
  if (!isAuthorizedConnectedAdmin(currentUser) || !currentUser) return;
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
      ownerUid: currentUser.uid,
      updatedBy: ALLOWED_ADMIN_EMAIL,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function signOutFirebaseAdmin(): Promise<void> {
  await signOut(auth).catch(() => {});
}
