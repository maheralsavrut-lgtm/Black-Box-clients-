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

export async function verifyFirebaseIdToken(idToken: string): Promise<DecodedIdToken> {
  if (!idToken || typeof idToken !== 'string') {
    throw new Error('Missing Firebase ID token.');
  }
  const auth = getAuth(getFirebaseAdminApp());
  try {
    return await auth.verifyIdToken(idToken, true);
  } catch (err: unknown) {
    const code = String((err as { code?: string })?.code || '');
    if (
      code.includes('insufficient-permission') ||
      code.includes('permission-denied') ||
      code.includes('app/invalid-credential')
    ) {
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
    const code = (err as { code?: string })?.code || '';
    if (
      String(code).includes('insufficient-permission') ||
      String(code).includes('permission-denied') ||
      String(code).includes('app/invalid-credential')
    ) {
      return { revoked: false, reason: 'ADMIN_IAM_UNAVAILABLE' };
    }
    return { revoked: false, reason: 'REVOKE_FAILED' };
  }
}
