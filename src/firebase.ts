import { initializeApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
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

export interface AdminSignInResult {
  idToken: string;
  email: string;
  uid: string;
  redirecting?: false;
}

export interface AdminRedirectPendingResult {
  redirecting: true;
}

function createAdminGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({
    login_hint: ALLOWED_ADMIN_EMAIL,
    prompt: 'select_account',
  });
  return provider;
}

async function finalizeConnectedAdminUser(user: User): Promise<AdminSignInResult> {
  const email = String(user.email || '').trim().toLowerCase();

  if (!user.emailVerified || email !== ALLOWED_ADMIN_EMAIL) {
    await signOut(auth).catch(() => {});
    throw new Error(
      `অনুমোদিত নয়: শুধুমাত্র সংযুক্ত Firebase ইমেইল (${ALLOWED_ADMIN_EMAIL}) দিয়েই অ্যাডমিন প্যানেলে সাইন ইন করা যাবে।`
    );
  }

  // Register/sync admin record in Firestore under strict rules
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
      await setDoc(
        adminRef,
        {
          uid: user.uid,
          email: ALLOWED_ADMIN_EMAIL,
          createdAt: snap.data()?.createdAt || serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, adminPath);
  }

  await testConnection();
  const idToken = await user.getIdToken(true);
  return { idToken, email: ALLOWED_ADMIN_EMAIL, uid: user.uid, redirecting: false };
}

export async function signInConnectedAdminWithGoogle(): Promise<
  AdminSignInResult | AdminRedirectPendingResult
> {
  const provider = createAdminGoogleProvider();

  try {
    const cred = await signInWithPopup(auth, provider);
    return await finalizeConnectedAdminUser(cred.user);
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
    const message = err instanceof Error ? err.message : '';
    if (code === 'auth/popup-blocked' || message.includes('auth/popup-blocked')) {
      await signInWithRedirect(auth, provider);
      return { redirecting: true };
    }
    throw err;
  }
}

export async function completeAdminRedirectSignIn(): Promise<AdminSignInResult | null> {
  const cred = await getRedirectResult(auth);
  if (!cred || !cred.user) return null;
  return await finalizeConnectedAdminUser(cred.user);
}

export async function syncGlobalModelToFirestore(meta: GlobalModelFirestoreMeta): Promise<void> {
  if (!isAuthorizedConnectedAdmin(auth.currentUser)) return;
  const path = 'app_config/global_model';
  try {
    await setDoc(doc(db, 'app_config', 'global_model'), {
      hasModel: Boolean(meta.hasModel),
      filename: String(meta.filename || '').slice(0, 128),
      mimeType: String(meta.mimeType || 'model/gltf-binary').slice(0, 64),
      sizeBytes: Math.max(0, Number(meta.sizeBytes) || 0),
      locked: Boolean(meta.locked),
      version: Math.max(0, Number(meta.version) || 0),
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
