import { useEffect, useState } from 'react';
import { initializeApp } from 'firebase/app';
import {
  initializeFirestore,
  getDocFromServer,
  doc,
  setLogLevel,
} from 'firebase/firestore';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

// Force HTTPS long-polling so Cloud Run iframes, WebViews, and mobile networks
// bypass blocked/unstable WebChannel streaming that triggers [code=unavailable].
export const db = initializeFirestore(
  app,
  {
    experimentalForceLongPolling: true,
    ignoreUndefinedProperties: true,
  },
  firebaseConfig.firestoreDatabaseId
);

setLogLevel('error');

export const auth = getAuth(app);
export const ADMIN_EMAIL = 'rasbaytifire@gmail.com';

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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

export function isFirestoreUnavailableError(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code || '';
  const msg = (error instanceof Error ? error.message : String(error || '')).toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'failed-precondition' ||
    msg.includes('client is offline') ||
    msg.includes('could not reach cloud firestore') ||
    msg.includes('unavailable')
  );
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
) {
  const errMsg = error instanceof Error ? error.message : String(error);
  const errInfo: FirestoreErrorInfo = {
    error: errMsg,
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

  if (isFirestoreUnavailableError(error)) {
    console.warn('Firestore offline/unavailable (mode local actif):', JSON.stringify(errInfo));
    return;
  }

  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isCloudOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

export function isVerifiedContributor(user: User | null | undefined): boolean {
  return Boolean(user && !user.isAnonymous && user.emailVerified);
}

export function isAdminUser(user: User | null | undefined): boolean {
  return Boolean(
    user &&
      !user.isAnonymous &&
      user.emailVerified &&
      user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );
}

export function getPublicDisplayName(user: User | null | undefined): string {
  if (!user || user.isAnonymous) return 'Visiteur';
  if (user.displayName && user.displayName.trim()) {
    return user.displayName.trim().slice(0, 80);
  }
  if (user.email) {
    return user.email.split('@')[0].slice(0, 50);
  }
  return 'Contributeur';
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export function useFirebaseAuth() {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [authReady, setAuthReady] = useState<boolean>(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  return {
    user,
    authReady,
    isSignedIn: Boolean(user && !user.isAnonymous),
    isVerified: isVerifiedContributor(user),
    isAdmin: isAdminUser(user),
    displayName: getPublicDisplayName(user),
    signInWithGoogle,
    signOutUser,
  };
}

// Startup connectivity check per SDK guidelines
async function testConnection() {
  if (!isCloudOnline()) return;
  try {
    await getDocFromServer(doc(db, 'vox_library', '__connection__'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore client is currently offline; using local storage.');
    }
  }
}

void testConnection();

let pendingAuthPromise: Promise<void> | null = null;

// Helper to ensure anonymous auth for passive cloud reads when not signed in with Google
export async function ensureAuth(): Promise<void> {
  if (auth.currentUser || !isCloudOnline()) return;
  if (pendingAuthPromise) return pendingAuthPromise;

  pendingAuthPromise = (async () => {
    try {
      await signInAnonymously(auth);
    } catch (e: any) {
      if (e?.code === 'auth/admin-restricted-operation' || e?.code === 'auth/network-request-failed') {
        // Expected when anonymous auth is disabled in console or offline; indexed chunks remain readable.
      } else {
        console.warn('Firebase auth warning:', e);
      }
    } finally {
      pendingAuthPromise = null;
    }
  })();

  return pendingAuthPromise;
}
