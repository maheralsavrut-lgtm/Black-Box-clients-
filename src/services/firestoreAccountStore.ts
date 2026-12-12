import type { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  isTrustedSocialAccountVerified,
  OperationType,
  resolveVerifiedAccountEmail,
} from '../lib/firebase';
import { isSupportedLocale } from '../i18n';
import type { SupportedLocale } from '../i18n/types';
import type {
  AccountSessionRecord,
  AuditLogRecord,
  AuthIdentityRecord,
  SecurityRestrictionRecord,
  SocialProviderId,
  UnifiedUser,
} from '../context/AuthContext';
import {
  generateSystemAccountId,
  generateUsernameSuggestions,
  isValidDisplayName,
  normalizeCanonicalEmail,
  normalizeUsername,
  validateUsername,
} from './validation';

export interface ClientTelemetryPayload {
  deviceClientId: string;
  browserClientId: string;
  deviceType: string;
  deviceName: string;
  osName: string;
  osVersion: string;
  browserName: string;
  browserVersion: string;
  deviceSignature: string;
  browserSignature: string;
  userAgent: string;
  ipAddress: string;
}

export class StoreActionError extends Error {
  status: number;
  code: string;
  constructor(message: string, status: number, code: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const MEMORY_TELEMETRY_IDS: { deviceClientId?: string; browserClientId?: string; sessionId?: string } = {};

function createRandomTelemetryId(prefix: string): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${hex}`;
}

function readSessionStorageSafe(key: string): string | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeSessionStorageSafe(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(key, value);
    }
  } catch {
    // fallback to memory only
  }
}

export function getOrCreateClientTelemetryIds(): {
  deviceClientId: string;
  browserClientId: string;
  sessionId: string;
} {
  let deviceClientId = readSessionStorageSafe('bb_telemetry_dev') || MEMORY_TELEMETRY_IDS.deviceClientId || '';
  if (!deviceClientId || deviceClientId.length < 8) {
    deviceClientId = createRandomTelemetryId('dev');
    MEMORY_TELEMETRY_IDS.deviceClientId = deviceClientId;
    writeSessionStorageSafe('bb_telemetry_dev', deviceClientId);
  }

  let browserClientId = readSessionStorageSafe('bb_telemetry_brw') || MEMORY_TELEMETRY_IDS.browserClientId || '';
  if (!browserClientId || browserClientId.length < 8) {
    browserClientId = createRandomTelemetryId('brw');
    MEMORY_TELEMETRY_IDS.browserClientId = browserClientId;
    writeSessionStorageSafe('bb_telemetry_brw', browserClientId);
  }

  let sessionId = readSessionStorageSafe('bb_telemetry_sid') || MEMORY_TELEMETRY_IDS.sessionId || '';
  if (!sessionId || sessionId.length < 8) {
    sessionId = createRandomTelemetryId('sid');
    MEMORY_TELEMETRY_IDS.sessionId = sessionId;
    writeSessionStorageSafe('bb_telemetry_sid', sessionId);
  }

  return { deviceClientId, browserClientId, sessionId };
}

export function rotateLocalTelemetrySessionId(): string {
  const next = createRandomTelemetryId('sid');
  MEMORY_TELEMETRY_IDS.sessionId = next;
  writeSessionStorageSafe('bb_telemetry_sid', next);
  return next;
}

export function mapFirebaseProviderId(providerId: string | undefined | null): SocialProviderId | null {
  if (!providerId) return null;
  if (providerId === 'google.com' || providerId === 'google') return 'google';
  if (providerId === 'facebook.com' || providerId === 'facebook') return 'facebook';
  if (providerId === 'github.com' || providerId === 'github') return 'github';
  return null;
}

export function detectFirebaseProviders(firebaseUser: FirebaseUser): Array<{
  provider: SocialProviderId;
  providerUserId: string;
  verifiedEmail: string;
}> {
  const primaryEmail = resolveVerifiedAccountEmail(firebaseUser) || '';
  const seen = new Set<SocialProviderId>();
  const out: Array<{ provider: SocialProviderId; providerUserId: string; verifiedEmail: string }> = [];

  for (const info of firebaseUser.providerData) {
    const mapped = mapFirebaseProviderId(info.providerId);
    if (!mapped || seen.has(mapped)) continue;
    seen.add(mapped);
    const resolvedEmail = (info.email || primaryEmail).trim().toLowerCase().slice(0, 254);
    if (!resolvedEmail) continue;
    out.push({
      provider: mapped,
      providerUserId: (info.uid || firebaseUser.uid).slice(0, 128),
      verifiedEmail: resolvedEmail,
    });
  }

  return out;
}

function toIsoString(value: unknown, fallback?: string): string {
  if (!value) return fallback || new Date().toISOString();
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return fallback || new Date().toISOString();
}

function toNullableIsoString(value: unknown): string | null {
  if (!value) return null;
  return toIsoString(value);
}

function sanitizeHttpsAvatar(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 1024) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

const SENSITIVE_LOG_KEY_RE = /(token|secret|password|authorization|code_verifier|refresh|idToken)/i;

function sanitizeLogDetails(details: Record<string, unknown> = {}): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const entries = Object.entries(details).slice(0, 12);
  for (const [k, v] of entries) {
    if (SENSITIVE_LOG_KEY_RE.test(k)) {
      out[k] = '[REDACTED]';
    } else if (typeof v === 'string') {
      out[k] = v.slice(0, 200);
    } else if (typeof v === 'number' || typeof v === 'boolean' || v === null) {
      out[k] = v;
    } else {
      out[k] = String(v).slice(0, 200);
    }
  }
  return out;
}

async function appendAuditLog(
  uid: string,
  eventType: string,
  opts: {
    sessionId?: string | null;
    provider?: string | null;
    deviceSummary?: string | null;
    details?: Record<string, unknown>;
  } = {}
): Promise<void> {
  const eventId = `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const ref = doc(db, 'users', uid, 'audit_logs', eventId);
  try {
    const batch = writeBatch(db);
    batch.set(ref, {
      id: eventId,
      uid,
      eventType: eventType.slice(0, 80),
      sessionId: opts.sessionId ? opts.sessionId.slice(0, 80) : null,
      provider: opts.provider ? opts.provider.slice(0, 32) : null,
      deviceSummary: opts.deviceSummary ? opts.deviceSummary.slice(0, 200) : null,
      details: sanitizeLogDetails(opts.details),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch {
    // Non-blocking audit logging failure should not break primary flow
  }
}

async function findAvailableUsernameForUser(
  uid: string,
  displayName: string,
  email: string
): Promise<string> {
  const candidates = [
    ...generateUsernameSuggestions(displayName, email),
    generateSystemAccountId().replace('-', ''),
    `bb${uid.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10)}${Math.floor(10 + Math.random() * 89)}`,
  ];

  for (const raw of candidates) {
    const check = validateUsername(raw);
    if (!check.valid) continue;
    try {
      const snap = await getDoc(doc(db, 'reserved_usernames', check.normalized));
      if (!snap.exists() || snap.data()?.ownerUid === uid) {
        return check.normalized;
      }
    } catch {
      // permission-denied means owned by another user -> try next
    }
  }

  return `bb${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`.slice(0, 20);
}

export async function fetchServerClientTelemetry(idToken: string): Promise<ClientTelemetryPayload> {
  const ids = getOrCreateClientTelemetryIds();
  const uaFallback = typeof navigator !== 'undefined' ? navigator.userAgent : 'Unknown';

  try {
    const res = await fetch('/api/telemetry/client', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (res.ok) {
      const data = await res.json();
      return {
        deviceClientId: ids.deviceClientId,
        browserClientId: ids.browserClientId,
        deviceType: String(data.deviceType || 'Desktop').slice(0, 32),
        deviceName: String(data.deviceName || 'Web Device').slice(0, 128),
        osName: String(data.osName || 'Unknown OS').slice(0, 64),
        osVersion: String(data.osVersion || '').slice(0, 32),
        browserName: String(data.browserName || 'Web Browser').slice(0, 64),
        browserVersion: String(data.browserVersion || '').slice(0, 32),
        deviceSignature: String(data.deviceSignature || ids.deviceClientId).slice(0, 128),
        browserSignature: String(data.browserSignature || ids.browserClientId).slice(0, 128),
        userAgent: String(data.userAgent || uaFallback).slice(0, 512),
        ipAddress: String(data.ipAddress || 'Client-Tracked').slice(0, 64),
      };
    }
  } catch {
    // Fallback below if API unreachable
  }

  return {
    deviceClientId: ids.deviceClientId,
    browserClientId: ids.browserClientId,
    deviceType: 'Desktop',
    deviceName: 'Web Device',
    osName: 'Web',
    osVersion: '',
    browserName: 'Browser',
    browserVersion: '',
    deviceSignature: ids.deviceClientId,
    browserSignature: ids.browserClientId,
    userAgent: uaFallback.slice(0, 512),
    ipAddress: 'Client-Tracked',
  };
}

export async function ensureUnifiedUserRecord(
  firebaseUser: FirebaseUser,
  preferredProvider: SocialProviderId,
  preferredLanguage: SupportedLocale
): Promise<UnifiedUser> {
  if (!isTrustedSocialAccountVerified(firebaseUser, preferredProvider)) {
    throw new StoreActionError('Verified email address is required.', 403, 'UNVERIFIED_PROVIDER_EMAIL');
  }

  const resolvedEmail = resolveVerifiedAccountEmail(firebaseUser);
  if (!resolvedEmail) {
    throw new StoreActionError('Verified email address is required.', 403, 'UNVERIFIED_PROVIDER_EMAIL');
  }

  const uid = firebaseUser.uid;
  const userRef = doc(db, 'users', uid);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  const rawEmail = resolvedEmail;
  let canonicalEmail = rawEmail;
  try {
    canonicalEmail = normalizeCanonicalEmail(rawEmail);
  } catch {
    canonicalEmail = rawEmail;
  }

  const fallbackName = (firebaseUser.displayName || canonicalEmail.split('@')[0] || 'BLACK BOX User')
    .trim()
    .slice(0, 80);
  const safeDisplayName = isValidDisplayName(fallbackName) ? fallbackName : 'BLACK BOX User';
  const safeAvatar = sanitizeHttpsAvatar(firebaseUser.photoURL);
  const validLang: SupportedLocale = isSupportedLocale(preferredLanguage) ? preferredLanguage : 'en-US';
  const nowIso = new Date().toISOString();

  if (!snap.exists()) {
    const generatedAccountId = generateSystemAccountId();
    const chosenUsername = await findAvailableUsernameForUser(uid, safeDisplayName, rawEmail);

    const batch = writeBatch(db);
    batch.set(doc(db, 'reserved_usernames', chosenUsername), {
      username: chosenUsername,
      ownerUid: uid,
      status: 'active',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'public_profiles', chosenUsername), {
      username: chosenUsername,
      displayName: safeDisplayName,
      status: 'active',
      updatedAt: serverTimestamp(),
    });
    batch.set(userRef, {
      uid,
      primaryEmail: rawEmail.slice(0, 254),
      normalizedEmail: canonicalEmail.slice(0, 254),
      originalSignupProvider: preferredProvider,
      displayName: safeDisplayName,
      avatarUrl: safeAvatar,
      username: chosenUsername,
      generatedAccountId,
      preferredLanguage: validLang,
      role: 'user',
      status: 'active',
      balance: 0,
      ordersCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
    }

    return {
      id: uid,
      primaryEmail: rawEmail.slice(0, 254),
      normalizedEmail: canonicalEmail.slice(0, 254),
      originalSignupProvider: preferredProvider,
      displayName: safeDisplayName,
      avatarUrl: safeAvatar,
      username: chosenUsername,
      generatedAccountId,
      preferredLanguage: validLang,
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }

  const data = snap.data() || {};
  const hydrationPatch: Record<string, unknown> = {};
  let reservedHandleForHydration: string | null = null;

  if (!data.uid) hydrationPatch.uid = uid;
  if (!data.primaryEmail) hydrationPatch.primaryEmail = rawEmail.slice(0, 254);
  if (!data.normalizedEmail) hydrationPatch.normalizedEmail = canonicalEmail.slice(0, 254);
  if (!data.originalSignupProvider) hydrationPatch.originalSignupProvider = preferredProvider;
  if (!data.generatedAccountId) hydrationPatch.generatedAccountId = generateSystemAccountId();
  if (!data.preferredLanguage || !isSupportedLocale(String(data.preferredLanguage))) {
    hydrationPatch.preferredLanguage = validLang;
  }
  if (!data.displayName || !isValidDisplayName(String(data.displayName))) {
    hydrationPatch.displayName = safeDisplayName;
  }
  if (
    data.avatarUrl !== undefined &&
    data.avatarUrl !== null &&
    sanitizeHttpsAvatar(String(data.avatarUrl)) !== data.avatarUrl
  ) {
    hydrationPatch.avatarUrl = sanitizeHttpsAvatar(String(data.avatarUrl));
  }
  const existingUsername = typeof data.username === 'string' ? data.username : '';
  if (!existingUsername || !validateUsername(existingUsername).valid) {
    reservedHandleForHydration = await findAvailableUsernameForUser(
      uid,
      String(data.displayName || safeDisplayName),
      String(data.primaryEmail || rawEmail)
    );
    hydrationPatch.username = reservedHandleForHydration;
  }

  if (Object.keys(hydrationPatch).length > 0) {
    hydrationPatch.updatedAt = serverTimestamp();
    const batch = writeBatch(db);
    if (reservedHandleForHydration) {
      batch.set(doc(db, 'reserved_usernames', reservedHandleForHydration), {
        username: reservedHandleForHydration,
        ownerUid: uid,
        status: 'active',
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'public_profiles', reservedHandleForHydration), {
        username: reservedHandleForHydration,
        displayName: String(data.displayName || safeDisplayName),
        status: 'active',
        updatedAt: serverTimestamp(),
      });
    }
    batch.update(userRef, hydrationPatch);
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  }

  const merged = { ...data, ...hydrationPatch };
  const activeUsername = String(merged.username || reservedHandleForHydration || '');

  if (activeUsername && !reservedHandleForHydration) {
    try {
      const pubSnap = await getDoc(doc(db, 'public_profiles', activeUsername));
      if (!pubSnap.exists()) {
        const resSnap = await getDoc(doc(db, 'reserved_usernames', activeUsername)).catch(() => null);
        if (!resSnap || !resSnap.exists() || resSnap.data()?.ownerUid === uid) {
          const syncBatch = writeBatch(db);
          syncBatch.set(doc(db, 'reserved_usernames', activeUsername), {
            username: activeUsername,
            ownerUid: uid,
            status: 'active',
            updatedAt: serverTimestamp(),
          });
          syncBatch.set(doc(db, 'public_profiles', activeUsername), {
            username: activeUsername,
            displayName: String(merged.displayName || safeDisplayName),
            status: 'active',
            updatedAt: serverTimestamp(),
          });
          await syncBatch.commit().catch(() => undefined);
        }
      }
    } catch {
      // Non-fatal public profile sync
    }
  }

  return {
    id: uid,
    primaryEmail: String(merged.primaryEmail || rawEmail),
    normalizedEmail: String(merged.normalizedEmail || canonicalEmail),
    originalSignupProvider:
      mapFirebaseProviderId(String(merged.originalSignupProvider || '')) || preferredProvider,
    displayName: String(merged.displayName || safeDisplayName),
    avatarUrl: (merged.avatarUrl as string | null) ?? safeAvatar,
    username: activeUsername,
    generatedAccountId: String(merged.generatedAccountId || ''),
    preferredLanguage: isSupportedLocale(String(merged.preferredLanguage || ''))
      ? (merged.preferredLanguage as SupportedLocale)
      : validLang,
    status: String(merged.status || 'active'),
    createdAt: toIsoString(data.createdAt, nowIso),
    updatedAt: Object.keys(hydrationPatch).length > 0 ? nowIso : toIsoString(data.updatedAt, nowIso),
  };
}

export async function syncAuthIdentities(firebaseUser: FirebaseUser): Promise<AuthIdentityRecord[]> {
  const uid = firebaseUser.uid;
  const providers = detectFirebaseProviders(firebaseUser);
  const colRef = collection(db, 'users', uid, 'auth_identities');

  let existingSnap;
  try {
    existingSnap = await getDocs(query(colRef, limit(20)));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/auth_identities`);
  }

  const existingMap = new Map<string, Record<string, unknown>>();
  for (const d of existingSnap.docs) {
    existingMap.set(d.id, d.data());
  }

  const batch = writeBatch(db);
  const resultMap = new Map<string, AuthIdentityRecord>();
  let hasWrites = false;
  const nowIso = new Date().toISOString();

  for (const [id, data] of existingMap.entries()) {
    resultMap.set(id, {
      id,
      provider: data.provider as SocialProviderId,
      providerUserId: String(data.providerUserId || ''),
      verifiedEmail: String(data.verifiedEmail || ''),
      createdAt: toIsoString(data.createdAt, nowIso),
    });
  }

  for (const entry of providers) {
    const existing = existingMap.get(entry.provider);
    const hasValidCreatedAt =
      existing?.createdAt instanceof Timestamp ||
      (typeof existing?.createdAt === 'object' &&
        existing?.createdAt !== null &&
        'toDate' in existing.createdAt &&
        typeof (existing.createdAt as { toDate?: unknown }).toDate === 'function');
    if (
      existing &&
      existing.providerUserId === entry.providerUserId &&
      existing.verifiedEmail === entry.verifiedEmail &&
      hasValidCreatedAt
    ) {
      continue;
    }
    const ref = doc(db, 'users', uid, 'auth_identities', entry.provider);
    batch.set(ref, {
      id: entry.provider,
      uid,
      provider: entry.provider,
      providerUserId: entry.providerUserId,
      verifiedEmail: entry.verifiedEmail,
      createdAt: hasValidCreatedAt ? existing!.createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    hasWrites = true;
    resultMap.set(entry.provider, {
      id: entry.provider,
      provider: entry.provider,
      providerUserId: entry.providerUserId,
      verifiedEmail: entry.verifiedEmail,
      createdAt: existing ? toIsoString(existing.createdAt, nowIso) : nowIso,
    });
  }

  if (hasWrites) {
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}/auth_identities`);
    }
  }

  return Array.from(resultMap.values());
}

function mapRestrictionDoc(id: string, data: Record<string, unknown>): SecurityRestrictionRecord {
  return {
    id,
    type: (data.type as 'browser' | 'device') || 'browser',
    label: String(data.label || ''),
    browserName: (data.browserName as string | null) ?? null,
    browserVersion: (data.browserVersion as string | null) ?? null,
    deviceType: (data.deviceType as string | null) ?? null,
    deviceName: (data.deviceName as string | null) ?? null,
    osName: (data.osName as string | null) ?? null,
    active: Boolean(data.active),
    createdAt: toIsoString(data.createdAt),
    liftedAt: toNullableIsoString(data.liftedAt),
  };
}

function doesRestrictionMatchTelemetry(
  restriction: Record<string, unknown>,
  telemetry: ClientTelemetryPayload
): boolean {
  if (!restriction.active) return false;
  if (restriction.type === 'browser') {
    return (
      restriction.clientId === telemetry.browserClientId ||
      restriction.signature === telemetry.browserSignature
    );
  }
  if (restriction.type === 'device') {
    return (
      restriction.clientId === telemetry.deviceClientId ||
      restriction.signature === telemetry.deviceSignature
    );
  }
  return false;
}

export async function ensureActiveSessionOrThrow(params: {
  firebaseUser: FirebaseUser;
  provider: SocialProviderId;
  telemetry: ClientTelemetryPayload;
  sessionId: string;
  markReauth?: boolean;
}): Promise<AccountSessionRecord> {
  const { firebaseUser, provider, telemetry, sessionId, markReauth } = params;
  const uid = firebaseUser.uid;

  const restrictionsRef = collection(db, 'users', uid, 'restrictions');
  let activeRestrictionsSnap;
  try {
    activeRestrictionsSnap = await getDocs(
      query(restrictionsRef, where('active', '==', true), limit(50))
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/restrictions`);
  }

  for (const rDoc of activeRestrictionsSnap.docs) {
    const rData = rDoc.data();
    if (doesRestrictionMatchTelemetry(rData, telemetry)) {
      await appendAuditLog(uid, 'LOGIN_BLOCKED_RESTRICTION', {
        sessionId,
        provider,
        deviceSummary: `${telemetry.browserName} · ${telemetry.osName}`,
        details: { restrictionType: String(rData.type), label: String(rData.label || '') },
      });
      if (rData.type === 'device') {
        throw new StoreActionError('This device is blocked from accessing this account.', 403, 'DEVICE_BLOCKED');
      }
      throw new StoreActionError('This browser is blocked from accessing this account.', 403, 'BROWSER_BLOCKED');
    }
  }

  const sessRef = doc(db, 'users', uid, 'sessions', sessionId);
  let existingSessSnap;
  try {
    existingSessSnap = await getDoc(sessRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}/sessions/${sessionId}`);
  }

  const tokenResult = await firebaseUser.getIdTokenResult();
  const expIso = tokenResult.expirationTime
    ? new Date(tokenResult.expirationTime).toISOString()
    : new Date(Date.now() + 3600_000).toISOString();
  const expTime = Timestamp.fromDate(new Date(expIso));
  const authTime = tokenResult.authTime
    ? Timestamp.fromDate(new Date(tokenResult.authTime))
    : null;

  const providerIdentity =
    (resolveVerifiedAccountEmail(firebaseUser) || firebaseUser.uid).slice(0, 254);
  const nowIso = new Date().toISOString();

  if (existingSessSnap.exists()) {
    const prev = existingSessSnap.data();
    const hasValidCreatedAt =
      prev.createdAt instanceof Timestamp ||
      (typeof prev.createdAt === 'object' &&
        prev.createdAt !== null &&
        'toDate' in prev.createdAt &&
        typeof (prev.createdAt as { toDate?: unknown }).toDate === 'function');
    const hasValidProductId =
      typeof prev.loginSourceProductId === 'string' && prev.loginSourceProductId.length >= 1;
    if ((prev.status && prev.status !== 'Active') || !hasValidCreatedAt || !hasValidProductId) {
      const freshId = rotateLocalTelemetrySessionId();
      return ensureActiveSessionOrThrow({
        ...params,
        sessionId: freshId,
      });
    }

    const batch = writeBatch(db);
    batch.update(sessRef, {
      status: 'Active',
      lastActiveAt: serverTimestamp(),
      userAgent: telemetry.userAgent,
      browserVersion: telemetry.browserVersion,
      osVersion: telemetry.osVersion,
      ipAddress: telemetry.ipAddress,
      expiresAt: expTime,
      ...(markReauth ? { reauthenticatedAt: serverTimestamp() } : {}),
    });
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/sessions/${sessionId}`);
    }

    return mapSessionDoc(
      {
        ...prev,
        userAgent: telemetry.userAgent,
        browserVersion: telemetry.browserVersion,
        osVersion: telemetry.osVersion,
        ipAddress: telemetry.ipAddress,
        expiresAt: expIso,
        lastActiveAt: nowIso,
        ...(markReauth ? { reauthenticatedAt: nowIso } : {}),
      },
      sessionId
    );
  }

  const batch = writeBatch(db);
  batch.set(sessRef, {
    sessionId,
    uid,
    provider,
    providerIdentity,
    loginSourceProductId: 'bb-accounts',
    deviceClientId: telemetry.deviceClientId,
    browserClientId: telemetry.browserClientId,
    deviceType: telemetry.deviceType,
    deviceName: telemetry.deviceName,
    osName: telemetry.osName,
    osVersion: telemetry.osVersion,
    browserName: telemetry.browserName,
    browserVersion: telemetry.browserVersion,
    deviceSignature: telemetry.deviceSignature,
    browserSignature: telemetry.browserSignature,
    userAgent: telemetry.userAgent,
    ipAddress: telemetry.ipAddress,
    status: 'Active',
    endReason: null,
    createdAt: serverTimestamp(),
    lastActiveAt: serverTimestamp(),
    expiresAt: expTime,
    endedAt: null,
    reauthenticatedAt: markReauth ? serverTimestamp() : authTime,
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/sessions/${sessionId}`);
  }

  await appendAuditLog(uid, 'FIREBASE_SIGN_IN', {
    sessionId,
    provider,
    deviceSummary: `${telemetry.deviceName} · ${telemetry.browserName}`,
    details: { loginSourceProductId: 'bb-accounts' },
  });

  return {
    sessionId,
    userId: uid,
    provider,
    providerIdentity,
    ipAddress: telemetry.ipAddress,
    deviceType: telemetry.deviceType,
    deviceName: telemetry.deviceName,
    osName: telemetry.osName,
    osVersion: telemetry.osVersion,
    browserName: telemetry.browserName,
    browserVersion: telemetry.browserVersion,
    userAgent: telemetry.userAgent,
    createdAt: nowIso,
    lastActiveAt: nowIso,
    expiresAt: expIso,
    endedAt: null,
    endReason: null,
    status: 'Active',
    reauthenticatedAt: markReauth ? nowIso : tokenResult.authTime || null,
    isCurrent: true,
  };
}

function mapSessionDoc(
  data: Record<string, unknown>,
  currentSessionId: string
): AccountSessionRecord {
  return {
    sessionId: String(data.sessionId || ''),
    userId: String(data.uid || ''),
    provider: (data.provider as SocialProviderId) || 'google',
    providerIdentity: String(data.providerIdentity || ''),
    ipAddress: String(data.ipAddress || 'Client-Tracked'),
    deviceType: String(data.deviceType || 'Desktop'),
    deviceName: String(data.deviceName || 'Web Device'),
    osName: String(data.osName || ''),
    osVersion: String(data.osVersion || ''),
    browserName: String(data.browserName || ''),
    browserVersion: String(data.browserVersion || ''),
    userAgent: String(data.userAgent || ''),
    createdAt: toIsoString(data.createdAt),
    lastActiveAt: toIsoString(data.lastActiveAt),
    expiresAt: toIsoString(data.expiresAt, new Date(Date.now() + 3600_000).toISOString()),
    endedAt: toNullableIsoString(data.endedAt),
    endReason: (data.endReason as string | null) ?? null,
    status: (data.status as AccountSessionRecord['status']) || 'Active',
    reauthenticatedAt: toNullableIsoString(data.reauthenticatedAt),
    isCurrent: data.sessionId === currentSessionId,
  };
}

export function subscribeToSessionSecurity(
  uid: string,
  sessionId: string,
  telemetry: ClientTelemetryPayload,
  onForceSignOut: (reasonCode: string) => void
): Unsubscribe {
  const sessRef = doc(db, 'users', uid, 'sessions', sessionId);
  const unsubSession = onSnapshot(sessRef, (snap) => {
    if (!snap.exists()) return;
    const data = snap.data();
    if (data.status && data.status !== 'Active') {
      onForceSignOut('SESSION_ENDED');
    }
  });

  const restrictionsQuery = query(
    collection(db, 'users', uid, 'restrictions'),
    where('active', '==', true),
    limit(50)
  );
  const unsubRestrictions = onSnapshot(restrictionsQuery, (snap) => {
    for (const d of snap.docs) {
      const rData = d.data();
      if (doesRestrictionMatchTelemetry(rData, telemetry)) {
        onForceSignOut(rData.type === 'device' ? 'DEVICE_BLOCKED' : 'BROWSER_BLOCKED');
        break;
      }
    }
  });

  return () => {
    unsubSession();
    unsubRestrictions();
  };
}

export async function updateUserProfileRecord(
  uid: string,
  currentUsername: string,
  currentUserSnapshot: UnifiedUser,
  payload: { displayName?: string; preferredLanguage?: SupportedLocale }
): Promise<UnifiedUser> {
  const userRef = doc(db, 'users', uid);
  const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  let nextDisplayName = currentUserSnapshot.displayName;
  let nextLang = currentUserSnapshot.preferredLanguage;

  if (payload.displayName !== undefined) {
    const clean = payload.displayName.trim();
    if (!isValidDisplayName(clean)) {
      throw new StoreActionError('Invalid display name.', 400, 'INVALID_DISPLAY_NAME');
    }
    patch.displayName = clean;
    nextDisplayName = clean;
  }

  if (payload.preferredLanguage !== undefined) {
    if (!isSupportedLocale(payload.preferredLanguage)) {
      throw new StoreActionError('Unsupported language.', 400, 'UNSUPPORTED_LOCALE');
    }
    patch.preferredLanguage = payload.preferredLanguage;
    nextLang = payload.preferredLanguage;
  }

  const batch = writeBatch(db);
  batch.update(userRef, patch);

  if (payload.displayName !== undefined && currentUsername) {
    const pubRef = doc(db, 'public_profiles', currentUsername);
    batch.set(pubRef, {
      username: currentUsername,
      displayName: nextDisplayName,
      status: 'active',
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }

  return {
    ...currentUserSnapshot,
    displayName: nextDisplayName,
    preferredLanguage: nextLang,
    updatedAt: new Date().toISOString(),
  };
}

export async function changeUserUsernameAtomic(
  uid: string,
  oldUsername: string,
  currentUserSnapshot: UnifiedUser,
  rawUsername: string
): Promise<UnifiedUser> {
  const check = validateUsername(rawUsername);
  if (!check.valid) {
    throw new StoreActionError('Invalid username.', 400, 'INVALID_USERNAME');
  }

  const nextUsername = check.normalized;
  if (nextUsername === normalizeUsername(oldUsername)) {
    return currentUserSnapshot;
  }

  const nextReservedRef = doc(db, 'reserved_usernames', nextUsername);
  try {
    const existingSnap = await getDoc(nextReservedRef);
    if (existingSnap.exists() && existingSnap.data()?.ownerUid !== uid) {
      throw new StoreActionError('Username is already taken.', 409, 'USERNAME_TAKEN');
    }
  } catch (err) {
    if (err instanceof StoreActionError) throw err;
    const msg = err instanceof Error ? err.message : '';
    if (msg.toLowerCase().includes('permission')) {
      throw new StoreActionError('Username is already taken.', 409, 'USERNAME_TAKEN');
    }
    handleFirestoreError(err, OperationType.GET, `reserved_usernames/${nextUsername}`);
  }

  const batch = writeBatch(db);
  if (oldUsername) {
    batch.set(doc(db, 'reserved_usernames', oldUsername), {
      username: oldUsername,
      ownerUid: uid,
      status: 'reserved',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'public_profiles', oldUsername), {
      username: oldUsername,
      displayName: currentUserSnapshot.displayName,
      status: 'inactive',
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(nextReservedRef, {
    username: nextUsername,
    ownerUid: uid,
    status: 'active',
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'public_profiles', nextUsername), {
    username: nextUsername,
    displayName: currentUserSnapshot.displayName,
    status: 'active',
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', uid), {
    username: nextUsername,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }

  await appendAuditLog(uid, 'USERNAME_CHANGED', {
    details: { previousUsername: oldUsername, newUsername: nextUsername },
  });

  return {
    ...currentUserSnapshot,
    username: nextUsername,
    updatedAt: new Date().toISOString(),
  };
}

function parseEpochMs(value: unknown): number | null {
  if (!value) return null;
  if (value instanceof Timestamp) return value.toMillis();
  if (
    typeof value === 'object' &&
    value !== null &&
    'toMillis' in value &&
    typeof (value as { toMillis?: unknown }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof (value as { toDate?: unknown }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().getTime();
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

export async function fetchUserSessions(
  uid: string,
  currentSessionId: string
): Promise<AccountSessionRecord[]> {
  let sessSnap;
  try {
    sessSnap = await getDocs(
      query(collection(db, 'users', uid, 'sessions'), orderBy('lastActiveAt', 'desc'), limit(50))
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/sessions`);
  }

  const nowMs = Date.now();
  const expiredCandidates: Array<{ id: string; expMs: number; provider: string }> = [];

  for (const d of sessSnap.docs) {
    const data = d.data();
    const expMs = parseEpochMs(data.expiresAt);
    const hasValidCreatedAt = parseEpochMs(data.createdAt) !== null;
    const hasValidProductId =
      typeof data.loginSourceProductId === 'string' && data.loginSourceProductId.length >= 1;
    if (
      data.status === 'Active' &&
      d.id !== currentSessionId &&
      expMs !== null &&
      expMs <= nowMs &&
      hasValidCreatedAt &&
      hasValidProductId
    ) {
      expiredCandidates.push({
        id: d.id,
        expMs,
        provider: String(data.provider || ''),
      });
    }
  }

  const sweptIds = new Set<string>();
  if (expiredCandidates.length > 0) {
    try {
      const batch = writeBatch(db);
      for (const item of expiredCandidates) {
        batch.update(doc(db, 'users', uid, 'sessions', item.id), {
          status: 'Expired',
          endReason: 'session_expired',
          endedAt: Timestamp.fromMillis(item.expMs),
          lastActiveAt: serverTimestamp(),
        });
        sweptIds.add(item.id);
      }
      await batch.commit();
      for (const item of expiredCandidates) {
        await appendAuditLog(uid, 'SESSION_EXPIRED', {
          sessionId: item.id,
          provider: item.provider || null,
        });
      }
    } catch {
      // If a legacy document cannot satisfy strict rules, fall back cleanly without breaking the list
    }
  }

  return sessSnap.docs.map((d) => {
    const raw = d.data();
    const expMs = parseEpochMs(raw.expiresAt);
    const isLocallyExpired =
      raw.status === 'Active' && d.id !== currentSessionId && expMs !== null && expMs <= nowMs;
    if (sweptIds.has(d.id) || isLocallyExpired) {
      return mapSessionDoc(
        {
          ...raw,
          status: 'Expired',
          endReason: raw.endReason || 'session_expired',
          endedAt: raw.endedAt || (expMs ? new Date(expMs).toISOString() : new Date().toISOString()),
        },
        currentSessionId
      );
    }
    return mapSessionDoc(raw, currentSessionId);
  });
}

export async function fetchUserSessionDetails(
  uid: string,
  sessionId: string,
  currentSessionId: string
): Promise<AccountSessionRecord> {
  const snap = await getDoc(doc(db, 'users', uid, 'sessions', sessionId));
  if (!snap.exists()) {
    throw new StoreActionError('Session not found.', 404, 'SESSION_NOT_FOUND');
  }
  return mapSessionDoc(snap.data(), currentSessionId);
}

export async function endUserSessionById(
  uid: string,
  targetSessionId: string,
  currentSessionId: string,
  mode: 'logout' | 'revoke'
): Promise<boolean> {
  const targetStatus = mode === 'revoke' ? 'Revoked' : 'Logged Out';
  const reason = mode === 'revoke' ? 'revoked_by_user' : 'user_logged_out_session';
  const sessRef = doc(db, 'users', uid, 'sessions', targetSessionId);

  const batch = writeBatch(db);
  batch.update(sessRef, {
    status: targetStatus,
    endReason: reason,
    endedAt: serverTimestamp(),
    lastActiveAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/sessions/${targetSessionId}`);
  }

  await appendAuditLog(uid, mode === 'revoke' ? 'SESSION_REVOKED' : 'SESSION_LOGGED_OUT', {
    sessionId: targetSessionId,
  });

  return targetSessionId === currentSessionId;
}

export async function logoutAllUserSessionsInFirestore(
  uid: string,
  currentSessionId: string
): Promise<void> {
  const sessSnap = await getDocs(
    query(collection(db, 'users', uid, 'sessions'), where('status', '==', 'Active'), limit(100))
  );

  if (!sessSnap.empty) {
    const batch = writeBatch(db);
    for (const sDoc of sessSnap.docs) {
      batch.update(sDoc.ref, {
        status: 'Logged Out',
        endReason: 'logout_all_sessions',
        endedAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/sessions`);
    }
  }

  await appendAuditLog(uid, 'LOGOUT_ALL_SESSIONS', { sessionId: currentSessionId });
}

export async function blockSessionTarget(
  uid: string,
  targetSessionId: string,
  currentSessionId: string,
  type: 'browser' | 'device'
): Promise<boolean> {
  const targetSnap = await getDoc(doc(db, 'users', uid, 'sessions', targetSessionId));
  if (!targetSnap.exists()) {
    throw new StoreActionError('Session not found.', 404, 'SESSION_NOT_FOUND');
  }
  const target = targetSnap.data();
  const clientId = String(type === 'browser' ? target.browserClientId : target.deviceClientId);
  const signature = String(type === 'browser' ? target.browserSignature : target.deviceSignature);
  const label =
    type === 'browser'
      ? `${target.browserName || 'Browser'} ${target.browserVersion || ''} on ${target.osName || 'OS'}`.trim()
      : `${target.deviceName || 'Device'} (${target.osName || 'OS'})`.trim();

  const restrictionId = `rst_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const activeSessionsSnap = await getDocs(
    query(collection(db, 'users', uid, 'sessions'), where('status', '==', 'Active'), limit(100))
  );

  const batch = writeBatch(db);
  batch.set(doc(db, 'users', uid, 'restrictions', restrictionId), {
    id: restrictionId,
    uid,
    type,
    clientId,
    signature,
    label: label.slice(0, 160),
    browserName: target.browserName ? String(target.browserName).slice(0, 64) : null,
    browserVersion: target.browserVersion ? String(target.browserVersion).slice(0, 32) : null,
    deviceType: target.deviceType ? String(target.deviceType).slice(0, 32) : null,
    deviceName: target.deviceName ? String(target.deviceName).slice(0, 128) : null,
    osName: target.osName ? String(target.osName).slice(0, 64) : null,
    active: true,
    createdBySessionId: currentSessionId,
    createdAt: serverTimestamp(),
    liftedAt: null,
  });

  let currentSessionRevoked = false;

  for (const sDoc of activeSessionsSnap.docs) {
    const sd = sDoc.data();
    const matches =
      type === 'browser'
        ? sd.browserClientId === clientId || sd.browserSignature === signature
        : sd.deviceClientId === clientId || sd.deviceSignature === signature;
    if (matches) {
      if (sDoc.id === currentSessionId) currentSessionRevoked = true;
      batch.update(sDoc.ref, {
        status: 'Revoked',
        endReason: `${type}_blocked`,
        endedAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/restrictions/${restrictionId}`);
  }

  await appendAuditLog(uid, type === 'browser' ? 'BROWSER_BLOCKED' : 'DEVICE_BLOCKED', {
    sessionId: targetSessionId,
    details: { restrictionId, label },
  });

  return currentSessionRevoked;
}

export async function fetchUserRestrictions(uid: string): Promise<SecurityRestrictionRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'restrictions'), orderBy('createdAt', 'desc'), limit(50))
    );
    return snap.docs.map((d) => mapRestrictionDoc(d.id, d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/restrictions`);
  }
}

export async function liftUserRestriction(uid: string, restrictionId: string): Promise<void> {
  const ref = doc(db, 'users', uid, 'restrictions', restrictionId);
  try {
    const batch = writeBatch(db);
    batch.update(ref, {
      active: false,
      liftedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/restrictions/${restrictionId}`);
  }
  await appendAuditLog(uid, 'RESTRICTION_LIFTED', { details: { restrictionId } });
}

export async function fetchUserAuditLogs(uid: string): Promise<AuditLogRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'audit_logs'), orderBy('createdAt', 'desc'), limit(50))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        eventType: String(data.eventType || ''),
        sessionId: (data.sessionId as string | null) ?? null,
        provider: (data.provider as string | null) ?? null,
        ipAddress: null,
        deviceSummary: (data.deviceSummary as string | null) ?? null,
        details: (data.details as Record<string, unknown>) || {},
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/audit_logs`);
  }
}

export async function deleteUserFirestoreGraph(uid: string, activeUsername: string): Promise<void> {
  const subcollections = [
    'sessions',
    'restrictions',
    'auth_identities',
    'audit_logs',
  ];

  const handleSet = new Set<string>();
  if (activeUsername) {
    const clean = normalizeUsername(activeUsername);
    if (clean) handleSet.add(clean);
  }

  for (const sub of subcollections) {
    while (true) {
      const snap = await getDocs(query(collection(db, 'users', uid, sub), limit(200)));
      if (snap.empty) break;

      const batch = writeBatch(db);
      for (const d of snap.docs) {
        if (sub === 'audit_logs') {
          const prev = d.data()?.details?.previousUsername;
          if (typeof prev === 'string' && prev) {
            const prevCheck = validateUsername(prev);
            if (prevCheck.valid) {
              handleSet.add(prevCheck.normalized);
            }
          }
        }
        batch.delete(d.ref);
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/${sub}`);
      }

      if (snap.size < 200) break;
    }
  }

  const finalRefs: Array<ReturnType<typeof doc>> = [];
  for (const handle of handleSet) {
    // Delete public_profiles before reserved_usernames so security rules can verify ownership
    finalRefs.push(doc(db, 'public_profiles', handle));
    finalRefs.push(doc(db, 'reserved_usernames', handle));
  }
  finalRefs.push(doc(db, 'users', uid));

  const CHUNK_SIZE = 400;
  for (let i = 0; i < finalRefs.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    for (const ref of finalRefs.slice(i, i + CHUNK_SIZE)) {
      batch.delete(ref);
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
    }
  }
}
