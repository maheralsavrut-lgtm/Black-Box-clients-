import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  deleteUser,
  FacebookAuthProvider,
  fetchSignInMethodsForEmail,
  GithubAuthProvider,
  GoogleAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  onIdTokenChanged,
  OAuthProvider,
  reauthenticateWithPopup,
  signInWithPopup,
  signOut,
  type AuthCredential,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  auth,
  facebookProvider,
  githubProvider,
  googleProvider,
  isTrustedSocialAccountVerified,
  resolveVerifiedAccountEmail,
} from '../lib/firebase';
import { formatAppErrorMessage } from '../services/errorFormat';
import type { SupportedLocale } from '../i18n/types';
import { useI18n } from './I18nContext';
import { isSupportedLocale } from '../i18n';
import {
  blockSessionTarget,
  changeUserUsernameAtomic,
  deleteUserFirestoreGraph,
  detectFirebaseProviders,
  endUserSessionById,
  ensureActiveSessionOrThrow,
  ensureUnifiedUserRecord,
  fetchServerClientTelemetry,
  fetchUserAuditLogs,
  fetchUserRestrictions,
  fetchUserSessionDetails,
  fetchUserSessions,
  getOrCreateClientTelemetryIds,
  liftUserRestriction,
  logoutAllUserSessionsInFirestore,
  mapFirebaseProviderId,
  rotateLocalTelemetrySessionId,
  StoreActionError,
  subscribeToSessionSecurity,
  syncAuthIdentities,
  updateUserProfileRecord,
  type ClientTelemetryPayload,
} from '../services/firestoreAccountStore';
import { normalizeCanonicalEmail } from '../services/validation';

export type SocialProviderId = 'google' | 'facebook' | 'github';

export interface UnifiedUser {
  id: string;
  primaryEmail: string;
  normalizedEmail: string;
  originalSignupProvider: SocialProviderId;
  displayName: string;
  avatarUrl: string | null;
  username: string;
  generatedAccountId: string;
  preferredLanguage: SupportedLocale;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthIdentityRecord {
  id: string;
  provider: SocialProviderId;
  providerUserId: string;
  verifiedEmail: string;
  createdAt: string;
}

export interface AccountSessionRecord {
  sessionId: string;
  userId: string;
  provider: SocialProviderId;
  providerIdentity: string;
  ipAddress: string;
  deviceType: string;
  deviceName: string;
  osName: string;
  osVersion: string;
  browserName: string;
  browserVersion: string;
  userAgent: string;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  endedAt: string | null;
  endReason: string | null;
  status: 'Active' | 'Expired' | 'Revoked' | 'Logged Out';
  reauthenticatedAt: string | null;
  isCurrent: boolean;
}

export interface SecurityRestrictionRecord {
  id: string;
  type: 'browser' | 'device';
  label: string;
  browserName: string | null;
  browserVersion: string | null;
  deviceType: string | null;
  deviceName: string | null;
  osName: string | null;
  active: boolean;
  createdAt: string;
  liftedAt: string | null;
}

export interface AuditLogRecord {
  id: string;
  eventType: string;
  sessionId: string | null;
  provider: string | null;
  ipAddress: string | null;
  deviceSummary: string | null;
  details: Record<string, unknown>;
  createdAt: string;
}

export type ProviderAvailabilityMap = Record<
  SocialProviderId,
  { configured: boolean; mode: 'firebase_auth' }
>;

export interface CaptchaPassState {
  passToken: string;
  expiresAt: number;
}

interface AuthContextValue {
  user: UnifiedUser | null;
  session: AccountSessionRecord | null;
  identities: AuthIdentityRecord[];
  providerModes: ProviderAvailabilityMap;
  bearerToken: string | null;
  authReady: boolean;
  oauthBusy: boolean;
  activeProvider: SocialProviderId | null;
  authError: string | null;
  captchaPass: CaptchaPassState | null;
  logoutModalOpen: boolean;
  clearAuthError: () => void;
  setCaptchaPass: (pass: CaptchaPassState | null) => void;
  clearCaptchaPass: () => void;
  openLogoutModal: () => void;
  closeLogoutModal: () => void;
  refreshSession: () => Promise<boolean>;
  signInWithProvider: (provider: SocialProviderId, overridePass?: CaptchaPassState) => Promise<boolean>;
  reauthenticateForSensitiveAction: () => Promise<boolean>;
  logoutCurrentSession: () => Promise<void>;
  logoutAllSessions: () => Promise<void>;
  updateProfile: (payload: { displayName?: string; preferredLanguage?: SupportedLocale }) => Promise<UnifiedUser>;
  syncLanguagePreference: (locale: SupportedLocale) => Promise<void>;
  changeUsername: (username: string) => Promise<UnifiedUser>;
  deleteAccount: (confirmWord: string) => Promise<void>;
  fetchSessions: () => Promise<AccountSessionRecord[]>;
  fetchSessionDetails: (sessionId: string) => Promise<AccountSessionRecord>;
  logoutSessionById: (sessionId: string) => Promise<{ loggedOutCurrent: boolean }>;
  revokeSessionById: (sessionId: string) => Promise<{ revokedCurrent: boolean }>;
  blockSessionBrowser: (sessionId: string) => Promise<{ currentSessionRevoked: boolean }>;
  blockSessionDevice: (sessionId: string) => Promise<{ currentSessionRevoked: boolean }>;
  fetchRestrictions: () => Promise<SecurityRestrictionRecord[]>;
  liftRestriction: (restrictionId: string) => Promise<void>;
  fetchAuditLogs: () => Promise<AuditLogRecord[]>;
}

const DEFAULT_PROVIDERS: ProviderAvailabilityMap = {
  google: { configured: true, mode: 'firebase_auth' },
  facebook: { configured: true, mode: 'firebase_auth' },
  github: { configured: true, mode: 'firebase_auth' },
};

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function getProviderInstance(provider: SocialProviderId) {
  if (provider === 'google') return googleProvider;
  if (provider === 'facebook') return facebookProvider;
  return githubProvider;
}

function formatProviderName(providerId: string): string {
  if (providerId.includes('google')) return 'Google';
  if (providerId.includes('github')) return 'GitHub';
  if (providerId.includes('facebook')) return 'Facebook';
  return providerId;
}

function extractCredentialFromAuthError(provider: SocialProviderId, err: unknown): AuthCredential | null {
  try {
    if (provider === 'facebook') {
      return FacebookAuthProvider.credentialFromError(err as never) || OAuthProvider.credentialFromError(err as never);
    }
    if (provider === 'github') {
      return GithubAuthProvider.credentialFromError(err as never) || OAuthProvider.credentialFromError(err as never);
    }
    if (provider === 'google') {
      return GoogleAuthProvider.credentialFromError(err as never) || OAuthProvider.credentialFromError(err as never);
    }
    return OAuthProvider.credentialFromError(err as never);
  } catch {
    return null;
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { locale, setLocale, t } = useI18n();
  const [user, setUser] = useState<UnifiedUser | null>(null);
  const [session, setSession] = useState<AccountSessionRecord | null>(null);
  const [identities, setIdentities] = useState<AuthIdentityRecord[]>([]);
  const [bearerTokenState, setBearerTokenState] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [oauthBusy, setOauthBusy] = useState(false);
  const [activeProvider, setActiveProvider] = useState<SocialProviderId | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [captchaPass, setCaptchaPassState] = useState<CaptchaPassState | null>(null);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);

  const localeRef = useRef<SupportedLocale>(locale);
  localeRef.current = locale;

  const userRef = useRef<UnifiedUser | null>(null);
  userRef.current = user;

  const sessionRef = useRef<AccountSessionRecord | null>(null);
  sessionRef.current = session;

  const captchaPassRef = useRef<CaptchaPassState | null>(null);
  captchaPassRef.current = captchaPass;

  const setCaptchaPass = useCallback((pass: CaptchaPassState | null) => {
    captchaPassRef.current = pass;
    setCaptchaPassState(pass);
  }, []);

  const clearCaptchaPass = useCallback(() => {
    captchaPassRef.current = null;
    setCaptchaPassState(null);
  }, []);

  const preferredProviderRef = useRef<SocialProviderId | null>(null);
  const telemetryRef = useRef<ClientTelemetryPayload | null>(null);
  const securityUnsubRef = useRef<(() => void) | null>(null);
  const interactiveSignInLockRef = useRef<boolean>(false);
  const pendingLinkRef = useRef<{
    credential: AuthCredential;
    email: string;
    provider: SocialProviderId;
    createdAtMs: number;
  } | null>(null);

  const clearAuthState = useCallback(() => {
    if (securityUnsubRef.current) {
      securityUnsubRef.current();
      securityUnsubRef.current = null;
    }
    setUser(null);
    setSession(null);
    setIdentities([]);
    setBearerTokenState(null);
  }, []);

  const mapErrorMessage = useCallback(
    (err: unknown): string => formatAppErrorMessage(err, t, localeRef.current),
    [t]
  );

  const revokeCurrentTokenOnServer = useCallback(async () => {
    const fbUser = auth.currentUser;
    if (!fbUser) return;
    try {
      const idToken = await fbUser.getIdToken().catch(() => null);
      if (idToken) {
        await fetch('/api/auth/revoke', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({}),
        }).catch(() => undefined);
      }
    } catch {
      // non-blocking server revocation
    }
  }, []);

  const verifyIdTokenOnServer = useCallback(
    async (idToken: string, oauthAttemptToken?: string): Promise<void> => {
      const res = await fetch('/api/auth/verify', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(oauthAttemptToken ? { oauthAttemptToken } : {}),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new ApiError(
          errData?.message || 'Firebase ID token verification failed.',
          res.status,
          errData?.code || 'INVALID_FIREBASE_TOKEN'
        );
      }
    },
    []
  );

  const hydrateFromFirebaseUser = useCallback(
    async (
      firebaseUser: FirebaseUser,
      options: {
        forceTokenRefresh?: boolean;
        markReauth?: boolean;
        preferredProvider?: SocialProviderId;
        oauthAttemptToken?: string;
      } = {}
    ): Promise<boolean> => {
      if (!isTrustedSocialAccountVerified(firebaseUser, options.preferredProvider)) {
        throw new StoreActionError(
          'Your social provider did not return a verified email address.',
          403,
          'UNVERIFIED_PROVIDER_EMAIL'
        );
      }

      const idToken = await firebaseUser.getIdToken(Boolean(options.forceTokenRefresh));
      setBearerTokenState(idToken);

      await verifyIdTokenOnServer(idToken, options.oauthAttemptToken);

      const detectedProviders = detectFirebaseProviders(firebaseUser);
      const activeProv: SocialProviderId =
        options.preferredProvider ||
        preferredProviderRef.current ||
        detectedProviders[0]?.provider ||
        'google';

      const telemetry = await fetchServerClientTelemetry(idToken);
      telemetryRef.current = telemetry;

      const unifiedUser = await ensureUnifiedUserRecord(firebaseUser, activeProv, localeRef.current);
      const syncedIdentities = await syncAuthIdentities(firebaseUser);
      const { sessionId } = getOrCreateClientTelemetryIds();

      const trackedSession = await ensureActiveSessionOrThrow({
        firebaseUser,
        provider: activeProv,
        telemetry,
        sessionId,
        markReauth: options.markReauth,
      });

      if (securityUnsubRef.current) {
        securityUnsubRef.current();
      }
      securityUnsubRef.current = subscribeToSessionSecurity(
        firebaseUser.uid,
        trackedSession.sessionId,
        telemetry,
        (reasonCode) => {
          setAuthError(
            reasonCode === 'DEVICE_BLOCKED'
              ? t.errors.deviceBlocked
              : reasonCode === 'BROWSER_BLOCKED'
              ? t.errors.browserBlocked
              : null
          );
          void signOut(auth).catch(() => undefined);
          clearAuthState();
        }
      );

      setUser(unifiedUser);
      setSession(trackedSession);
      setIdentities(syncedIdentities);
      if (unifiedUser.preferredLanguage && isSupportedLocale(unifiedUser.preferredLanguage)) {
        setLocale(unifiedUser.preferredLanguage);
      }
      return true;
    },
    [clearAuthState, setLocale, t.errors.browserBlocked, t.errors.deviceBlocked, verifyIdTokenOnServer]
  );

  useEffect(() => {
    const unsubToken = onIdTokenChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setBearerTokenState(null);
        return;
      }
      try {
        const token = await fbUser.getIdToken();
        setBearerTokenState(token);
      } catch {
        setBearerTokenState(null);
      }
    });

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        clearAuthState();
        setAuthReady(true);
        return;
      }
      if (interactiveSignInLockRef.current) {
        return;
      }
      try {
        await hydrateFromFirebaseUser(fbUser);
      } catch (err) {
        const msg = mapErrorMessage(err);
        if (
          (err instanceof StoreActionError || err instanceof ApiError) &&
          (err.code === 'DEVICE_BLOCKED' ||
            err.code === 'BROWSER_BLOCKED' ||
            err.code === 'UNVERIFIED_PROVIDER_EMAIL' ||
            err.code === 'UNVERIFIED_EMAIL' ||
            err.code === 'TOKEN_REVOKED')
        ) {
          setAuthError(msg);
          await signOut(auth).catch(() => undefined);
        } else if (
          err instanceof ApiError &&
          (err.code === 'CAPTCHA_REQUIRED' ||
            err.code === 'OAUTH_ATTEMPT_EXPIRED' ||
            err.code === 'CAPTCHA_PASS_INVALID' ||
            err.code === 'CAPTCHA_VISITOR_INVALID')
        ) {
          await signOut(auth).catch(() => undefined);
        }
        clearAuthState();
      } finally {
        setAuthReady(true);
      }
    });

    return () => {
      unsubToken();
      unsubAuth();
      if (securityUnsubRef.current) {
        securityUnsubRef.current();
        securityUnsubRef.current = null;
      }
    };
  }, [clearAuthState, hydrateFromFirebaseUser, mapErrorMessage]);

  const refreshSession = useCallback(async (): Promise<boolean> => {
    const fbUser = auth.currentUser;
    if (!fbUser) {
      clearAuthState();
      return false;
    }
    try {
      const freshToken = await fbUser.getIdToken(true);
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${freshToken}`,
        },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        clearAuthState();
        return false;
      }
      await hydrateFromFirebaseUser(fbUser, { forceTokenRefresh: false });
      return true;
    } catch {
      clearAuthState();
      return false;
    }
  }, [clearAuthState, hydrateFromFirebaseUser]);

  const signInWithProvider = useCallback(
    async (provider: SocialProviderId, overridePass?: CaptchaPassState): Promise<boolean> => {
      const activePass = overridePass || captchaPassRef.current;
      if (!activePass || !activePass.passToken || activePass.expiresAt <= Date.now()) {
        clearCaptchaPass();
        setAuthError(t.captcha.requiredError);
        return false;
      }

      setOauthBusy(true);
      setActiveProvider(provider);
      setAuthError(null);
      interactiveSignInLockRef.current = true;
      preferredProviderRef.current = provider;

      // Consume client pass immediately so it cannot be re-submitted by double clicks
      clearCaptchaPass();

      try {
        const oauthStartRes = await fetch('/api/auth/oauth/start', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider,
            passToken: activePass.passToken,
          }),
        });
        const oauthStartData = await oauthStartRes.json().catch(() => ({}));
        if (!oauthStartRes.ok || !oauthStartData?.oauthAttemptToken) {
          throw new ApiError(
            oauthStartData?.message || 'Human verification is required before signing in.',
            oauthStartRes.status,
            oauthStartData?.code || 'CAPTCHA_REQUIRED'
          );
        }
        const oauthAttemptToken = String(oauthStartData.oauthAttemptToken);

        const cred = await signInWithPopup(auth, getProviderInstance(provider));

        if (!isTrustedSocialAccountVerified(cred.user, provider)) {
          pendingLinkRef.current = null;
          await signOut(auth).catch(() => undefined);
          throw new StoreActionError(
            'Your social provider did not return a verified email address.',
            403,
            'UNVERIFIED_PROVIDER_EMAIL'
          );
        }

        if (pendingLinkRef.current) {
          const pending = pendingLinkRef.current;
          pendingLinkRef.current = null;
          const isFresh = Date.now() - pending.createdAtMs <= 5 * 60 * 1000;
          const signedEmail = resolveVerifiedAccountEmail(cred.user) || '';
          let matchesEmail = false;
          if (isFresh && signedEmail) {
            try {
              matchesEmail =
                normalizeCanonicalEmail(signedEmail) === normalizeCanonicalEmail(pending.email);
            } catch {
              matchesEmail = signedEmail === pending.email.trim().toLowerCase();
            }
          }
          if (matchesEmail) {
            try {
              await linkWithCredential(cred.user, pending.credential);
            } catch {
              // If credential expired or already linked, proceed cleanly with primary sign-in
            }
          }
        }

        await hydrateFromFirebaseUser(cred.user, {
          forceTokenRefresh: true,
          preferredProvider: provider,
          oauthAttemptToken,
        });
        return true;
      } catch (err: unknown) {
        const fbCode = (err as { code?: string })?.code || '';
        if (fbCode === 'auth/account-exists-with-different-credential') {
          const pendingCred = extractCredentialFromAuthError(provider, err);
          const customEmail = String((err as { customData?: { email?: string } })?.customData?.email || '');
          let hintProviders = '';
          if (customEmail) {
            const methods = await fetchSignInMethodsForEmail(auth, customEmail).catch(() => []);
            if (methods.length > 0) {
              hintProviders = methods.map(formatProviderName).join(' / ');
            }
          }
          if (pendingCred && customEmail) {
            pendingLinkRef.current = {
              credential: pendingCred,
              email: customEmail,
              provider,
              createdAtMs: Date.now(),
            };
          }
          const isArabic = localeRef.current === 'ar-EG';
          if (isArabic) {
            setAuthError(
              hintProviders
                ? `يوجد حساب مسجل مسبقاً للبريد (${customEmail || 'هذا البريد'}) عبر ${hintProviders}. سجّل الدخول بالمزود الأصلي أولاً ليتم ربط ${formatProviderName(provider)} تلقائياً.`
                : `يوجد حساب مسجل مسبقاً بنفس البريد عبر مزود آخر (مثل Google أو GitHub). سجّل الدخول بالمزود الأصلي أولاً ليتم ربط ${formatProviderName(provider)} تلقائياً.`
            );
          } else {
            setAuthError(
              hintProviders
                ? `An account already exists for ${customEmail || 'this email'} using ${hintProviders}. Sign in with your existing provider first to link ${formatProviderName(provider)} automatically.`
                : `An account already exists for this email using another provider (such as Google or GitHub). Sign in with your existing provider first to link ${formatProviderName(provider)} automatically.`
            );
          }
          return false;
        }

        if (
          (err instanceof StoreActionError || err instanceof ApiError) &&
          (err.code === 'DEVICE_BLOCKED' ||
            err.code === 'BROWSER_BLOCKED' ||
            err.code === 'UNVERIFIED_PROVIDER_EMAIL' ||
            err.code === 'UNVERIFIED_EMAIL' ||
            err.code === 'CAPTCHA_REQUIRED' ||
            err.code === 'OAUTH_ATTEMPT_EXPIRED' ||
            err.code === 'CAPTCHA_PROVIDER_MISMATCH')
        ) {
          await signOut(auth).catch(() => undefined);
          clearAuthState();
        }
        setAuthError(mapErrorMessage(err));
        return false;
      } finally {
        interactiveSignInLockRef.current = false;
        setOauthBusy(false);
        setActiveProvider(null);
      }
    },
    [clearAuthState, clearCaptchaPass, hydrateFromFirebaseUser, mapErrorMessage, t.captcha.requiredError]
  );

  const reauthenticateForSensitiveAction = useCallback(async (): Promise<boolean> => {
    const fbUser = auth.currentUser;
    if (!fbUser) return false;

    const existingProv =
      mapFirebaseProviderId(fbUser.providerData[0]?.providerId) ||
      sessionRef.current?.provider ||
      userRef.current?.originalSignupProvider ||
      'google';

    setOauthBusy(true);
    setActiveProvider(existingProv);
    setAuthError(null);
    interactiveSignInLockRef.current = true;

    try {
      const cred = await reauthenticateWithPopup(fbUser, getProviderInstance(existingProv));
      await hydrateFromFirebaseUser(cred.user, {
        forceTokenRefresh: true,
        markReauth: true,
        preferredProvider: existingProv,
      });
      return true;
    } catch (err) {
      setAuthError(mapErrorMessage(err));
      return false;
    } finally {
      interactiveSignInLockRef.current = false;
      setOauthBusy(false);
      setActiveProvider(null);
    }
  }, [hydrateFromFirebaseUser, mapErrorMessage]);

  const logoutCurrentSession = useCallback(async () => {
    const uid = auth.currentUser?.uid;
    const sid = sessionRef.current?.sessionId || getOrCreateClientTelemetryIds().sessionId;
    try {
      if (uid && sid) {
        await endUserSessionById(uid, sid, sid, 'logout');
      }
      await revokeCurrentTokenOnServer();
    } catch {
      // always proceed with Firebase signOut
    } finally {
      clearCaptchaPass();
      rotateLocalTelemetrySessionId();
      await signOut(auth).catch(() => undefined);
      setLogoutModalOpen(false);
      clearAuthState();
    }
  }, [clearAuthState, clearCaptchaPass, revokeCurrentTokenOnServer]);

  const logoutAllSessions = useCallback(async () => {
    const fbUser = auth.currentUser;
    const uid = fbUser?.uid;
    const sid = sessionRef.current?.sessionId || getOrCreateClientTelemetryIds().sessionId;
    try {
      if (uid) {
        await logoutAllUserSessionsInFirestore(uid, sid);
      }
      await revokeCurrentTokenOnServer();
    } catch {
      // always proceed with Firebase signOut
    } finally {
      clearCaptchaPass();
      rotateLocalTelemetrySessionId();
      await signOut(auth).catch(() => undefined);
      setLogoutModalOpen(false);
      clearAuthState();
    }
  }, [clearAuthState, clearCaptchaPass, revokeCurrentTokenOnServer]);

  const updateProfile = useCallback(
    async (payload: { displayName?: string; preferredLanguage?: SupportedLocale }): Promise<UnifiedUser> => {
      const uid = auth.currentUser?.uid;
      const currentUser = userRef.current;
      if (!uid || !currentUser) {
        throw new ApiError('Authentication required.', 401, 'UNAUTHENTICATED');
      }
      const updated = await updateUserProfileRecord(uid, currentUser.username, currentUser, payload);
      setUser(updated);
      return updated;
    },
    []
  );

  const syncLanguagePreference = useCallback(
    async (nextLocale: SupportedLocale) => {
      setLocale(nextLocale);
      const uid = auth.currentUser?.uid;
      const currentUser = userRef.current;
      if (uid && currentUser) {
        try {
          const updated = await updateUserProfileRecord(uid, currentUser.username, currentUser, {
            preferredLanguage: nextLocale,
          });
          setUser(updated);
        } catch {
          // non-blocking preference sync
        }
      }
    },
    [setLocale]
  );

  const changeUsername = useCallback(async (username: string): Promise<UnifiedUser> => {
    const uid = auth.currentUser?.uid;
    const currentUser = userRef.current;
    if (!uid || !currentUser) {
      throw new ApiError('Authentication required.', 401, 'UNAUTHENTICATED');
    }
    const updated = await changeUserUsernameAtomic(
      uid,
      currentUser.username,
      currentUser,
      username
    );
    setUser(updated);
    return updated;
  }, []);

  const deleteAccount = useCallback(
    async (confirmWord: string) => {
      const fbUser = auth.currentUser;
      const currentUser = userRef.current;
      if (!fbUser || !currentUser) {
        throw new ApiError('Authentication required.', 401, 'UNAUTHENTICATED');
      }
      if (confirmWord.trim() !== 'DELETE') {
        throw new ApiError('Confirmation word must be DELETE.', 400, 'CONFIRM_REQUIRED');
      }

      const tokenRes = await fbUser.getIdTokenResult();
      const authTimeMs = Date.parse(tokenRes.authTime || '');
      if (!authTimeMs || Date.now() - authTimeMs > 15 * 60 * 1000) {
        throw new ApiError('Recent re-authentication required.', 403, 'REAUTH_REQUIRED');
      }

      await deleteUserFirestoreGraph(fbUser.uid, currentUser.username);
      await revokeCurrentTokenOnServer();
      try {
        await deleteUser(fbUser);
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/requires-recent-login') {
          throw new ApiError('Recent re-authentication required.', 403, 'REAUTH_REQUIRED');
        }
        throw err;
      }

      rotateLocalTelemetrySessionId();
      clearAuthState();
    },
    [clearAuthState, revokeCurrentTokenOnServer]
  );

  const fetchSessions = useCallback(async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) return [];
    const currentSid = sessionRef.current?.sessionId || getOrCreateClientTelemetryIds().sessionId;
    const list = await fetchUserSessions(uid, currentSid);
    const current = list.find((s) => s.isCurrent);
    if (current) setSession(current);
    return list;
  }, []);

  const fetchSessionDetails = useCallback(async (sessionId: string) => {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new ApiError('Authentication required.', 401, 'UNAUTHENTICATED');
    const currentSid = sessionRef.current?.sessionId || getOrCreateClientTelemetryIds().sessionId;
    return fetchUserSessionDetails(uid, sessionId, currentSid);
  }, []);

  const logoutSessionById = useCallback(
    async (sessionId: string) => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new ApiError('Authentication required.', 401, 'UNAUTHENTICATED');
      const currentSid = sessionRef.current?.sessionId || getOrCreateClientTelemetryIds().sessionId;
      const loggedOutCurrent = await endUserSessionById(uid, sessionId, currentSid, 'logout');
      if (loggedOutCurrent) {
        await revokeCurrentTokenOnServer();
        rotateLocalTelemetrySessionId();
        await signOut(auth).catch(() => undefined);
        clearAuthState();
      }
      return { loggedOutCurrent };
    },
    [clearAuthState, revokeCurrentTokenOnServer]
  );

  const revokeSessionById = useCallback(
    async (sessionId: string) => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new ApiError('Authentication required.', 401, 'UNAUTHENTICATED');
      const currentSid = sessionRef.current?.sessionId || getOrCreateClientTelemetryIds().sessionId;
      const revokedCurrent = await endUserSessionById(uid, sessionId, currentSid, 'revoke');
      if (revokedCurrent) {
        await revokeCurrentTokenOnServer();
        rotateLocalTelemetrySessionId();
        await signOut(auth).catch(() => undefined);
        clearAuthState();
      }
      return { revokedCurrent };
    },
    [clearAuthState, revokeCurrentTokenOnServer]
  );

  const blockSessionBrowser = useCallback(
    async (sessionId: string) => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new ApiError('Authentication required.', 401, 'UNAUTHENTICATED');
      const currentSid = sessionRef.current?.sessionId || getOrCreateClientTelemetryIds().sessionId;
      const currentSessionRevoked = await blockSessionTarget(uid, sessionId, currentSid, 'browser');
      if (currentSessionRevoked) {
        await revokeCurrentTokenOnServer();
        rotateLocalTelemetrySessionId();
        await signOut(auth).catch(() => undefined);
        clearAuthState();
      }
      return { currentSessionRevoked };
    },
    [clearAuthState, revokeCurrentTokenOnServer]
  );

  const blockSessionDevice = useCallback(
    async (sessionId: string) => {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new ApiError('Authentication required.', 401, 'UNAUTHENTICATED');
      const currentSid = sessionRef.current?.sessionId || getOrCreateClientTelemetryIds().sessionId;
      const currentSessionRevoked = await blockSessionTarget(uid, sessionId, currentSid, 'device');
      if (currentSessionRevoked) {
        await revokeCurrentTokenOnServer();
        rotateLocalTelemetrySessionId();
        await signOut(auth).catch(() => undefined);
        clearAuthState();
      }
      return { currentSessionRevoked };
    },
    [clearAuthState, revokeCurrentTokenOnServer]
  );

  const fetchRestrictions = useCallback(async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) return [];
    return fetchUserRestrictions(uid);
  }, []);

  const liftRestriction = useCallback(async (restrictionId: string) => {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new ApiError('Authentication required.', 401, 'UNAUTHENTICATED');
    await liftUserRestriction(uid, restrictionId);
  }, []);

  const fetchAuditLogs = useCallback(async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) return [];
    return fetchUserAuditLogs(uid);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        identities,
        providerModes: DEFAULT_PROVIDERS,
        bearerToken: bearerTokenState,
        authReady,
        oauthBusy,
        activeProvider,
        authError,
        captchaPass,
        logoutModalOpen,
        clearAuthError: () => setAuthError(null),
        setCaptchaPass,
        clearCaptchaPass,
        openLogoutModal: () => setLogoutModalOpen(true),
        closeLogoutModal: () => setLogoutModalOpen(false),
        refreshSession,
        signInWithProvider,
        reauthenticateForSensitiveAction,
        logoutCurrentSession,
        logoutAllSessions,
        updateProfile,
        syncLanguagePreference,
        changeUsername,
        deleteAccount,
        fetchSessions,
        fetchSessionDetails,
        logoutSessionById,
        revokeSessionById,
        blockSessionBrowser,
        blockSessionDevice,
        fetchRestrictions,
        liftRestriction,
        fetchAuditLogs,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
