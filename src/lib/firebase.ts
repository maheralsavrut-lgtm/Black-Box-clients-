import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  FacebookAuthProvider,
  GithubAuthProvider,
  type Auth,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  type Firestore,
} from 'firebase/firestore';
import firebaseAppletConfig from '../../firebase-applet-config.json';

const firebaseConfig = {
  apiKey: firebaseAppletConfig.apiKey,
  authDomain: firebaseAppletConfig.authDomain,
  projectId: firebaseAppletConfig.projectId,
  storageBucket: firebaseAppletConfig.storageBucket,
  messagingSenderId: firebaseAppletConfig.messagingSenderId,
  appId: firebaseAppletConfig.appId,
};

export const app = initializeApp(firebaseConfig);
export const auth: Auth = getAuth(app);
export const db: Firestore =
  firebaseAppletConfig.firestoreDatabaseId && firebaseAppletConfig.firestoreDatabaseId !== '(default)'
    ? getFirestore(app, firebaseAppletConfig.firestoreDatabaseId)
    : getFirestore(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const facebookProvider = new FacebookAuthProvider();
facebookProvider.addScope('email');

export const githubProvider = new GithubAuthProvider();
githubProvider.addScope('user:email');

const TRUSTED_SOCIAL_UNVERIFIED_PROVIDERS = new Set(['facebook.com', 'github.com']);

export function resolveVerifiedAccountEmail(firebaseUser: FirebaseUser | null | undefined): string | null {
  if (!firebaseUser || firebaseUser.isAnonymous) return null;
  const directEmail = typeof firebaseUser.email === 'string' ? firebaseUser.email.trim().toLowerCase() : '';
  if (directEmail.length >= 3 && directEmail.includes('@')) {
    return directEmail;
  }
  for (const info of firebaseUser.providerData || []) {
    if (
      info.providerId === 'google.com' ||
      info.providerId === 'facebook.com' ||
      info.providerId === 'github.com'
    ) {
      const provEmail = typeof info.email === 'string' ? info.email.trim().toLowerCase() : '';
      if (provEmail.length >= 3 && provEmail.includes('@')) {
        return provEmail;
      }
    }
  }
  return null;
}

export function isTrustedSocialAccountVerified(
  firebaseUser: FirebaseUser | null | undefined,
  preferredProvider?: 'google' | 'facebook' | 'github'
): boolean {
  if (!firebaseUser || firebaseUser.isAnonymous) return false;
  const email = resolveVerifiedAccountEmail(firebaseUser);
  if (!email) return false;
  if (firebaseUser.emailVerified === true) return true;

  const providerIds = (firebaseUser.providerData || []).map((p) => p.providerId);
  if (preferredProvider === 'facebook' && providerIds.includes('facebook.com')) {
    return true;
  }
  if (preferredProvider === 'github' && providerIds.includes('github.com')) {
    return true;
  }
  return providerIds.some((id) => TRUSTED_SOCIAL_UNVERIFIED_PROVIDERS.has(id));
}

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
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }>;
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
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}

export default app;
