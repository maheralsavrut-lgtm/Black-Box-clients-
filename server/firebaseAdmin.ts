import fs from 'fs';
import path from 'path';
import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

function resolveProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_PROJECT_ID.trim()) {
    return process.env.FIREBASE_PROJECT_ID.trim();
  }
  try {
    const cfgPath = path.join(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
      if (parsed.projectId) {
        return String(parsed.projectId);
      }
    }
  } catch {
    // ignore missing config
  }
  return '';
}

function getFirebaseAdminApp(): App {
  if (getApps().length > 0) {
    return getApp();
  }
  const projectId = resolveProjectId();
  return initializeApp(projectId ? { projectId } : undefined);
}

export function isAdminIamUnavailableError(err: unknown): boolean {
  const code = String((err as { code?: string })?.code || '').toLowerCase();
  const message = String((err as { message?: string })?.message || '').toLowerCase();

  if (
    code.includes('id-token-revoked') ||
    code.includes('id-token-expired') ||
    code.includes('user-disabled') ||
    code.includes('argument-error') ||
    code.includes('invalid-id-token')
  ) {
    return false;
  }

  return (
    code.includes('insufficient-permission') ||
    code.includes('permission-denied') ||
    code.includes('app/invalid-credential') ||
    (code.includes('auth/internal-error') &&
      (message.includes('permission_denied') ||
        message.includes('service_disabled') ||
        message.includes('accessnotconfigured') ||
        message.includes('identitytoolkit') ||
        message.includes('credential') ||
        message.includes('access token'))) ||
    message.includes('could not load the default credentials')
  );
}

export async function verifyFirebaseIdToken(idToken: string): Promise<DecodedIdToken> {
  if (!idToken || typeof idToken !== 'string') {
    throw new Error('Missing Firebase ID token.');
  }
  const auth = getAuth(getFirebaseAdminApp());
  try {
    return await auth.verifyIdToken(idToken, true);
  } catch (err: unknown) {
    if (isAdminIamUnavailableError(err)) {
      return auth.verifyIdToken(idToken, false);
    }
    throw err;
  }
}

export async function revokeUserRefreshTokens(uid: string): Promise<{
  revoked: boolean;
  reason?: string;
}> {
  if (!uid) {
    return { revoked: false, reason: 'MISSING_UID' };
  }
  try {
    const app = getFirebaseAdminApp();
    await getAuth(app).revokeRefreshTokens(uid);
    return { revoked: true };
  } catch (err: unknown) {
    if (isAdminIamUnavailableError(err)) {
      return { revoked: false, reason: 'ADMIN_IAM_UNAVAILABLE' };
    }
    return { revoked: false, reason: 'REVOKE_FAILED' };
  }
}
