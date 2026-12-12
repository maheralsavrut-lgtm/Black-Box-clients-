import crypto from 'crypto';
import type { Request, Response } from 'express';
import { extractClientIp } from './uaParser';

export type SocialProvider = 'google' | 'facebook' | 'github';

// Official Cloudflare Turnstile interactive testing credentials (work on all domains when production keys are unset)
export const DEFAULT_TEST_TURNSTILE_SITE_KEY = '3x00000000000000000000FF';
export const DEFAULT_TEST_TURNSTILE_SECRET_KEY = '1x0000000000000000000000000000000AA';
const CLOUDFLARE_SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export interface TurnstileVerificationResult {
  success: boolean;
  errorCodes?: string[];
  hostname?: string;
}

export type TurnstileVerifierFn = (
  token: string,
  remoteIp?: string
) => Promise<TurnstileVerificationResult>;

export interface OAuthAttemptRecord {
  tokenId: string;
  visitorId: string;
  provider: SocialProvider;
  used: boolean;
  createdAt: number;
  expiresAt: number;
}

export interface VerifiedSessionRecord {
  sessionId: string;
  visitorId: string;
  uid: string;
  authTime: number;
  provider: SocialProvider;
  createdAt: number;
  expiresAt: number;
}

export interface SecurityEventEntry {
  eventType: string;
  reason: string;
  timestamp: number;
  ip?: string;
}

export interface PublicTurnstileConfig {
  provider: 'cloudflare-turnstile';
  siteKey: string;
  mode: 'live' | 'testing';
}

export const CAPTCHA_VISITOR_COOKIE = 'bb_cap_vid';
export const CAPTCHA_OAUTH_COOKIE = 'bb_oauth_attempt';
export const AUTH_VERIFIED_COOKIE = 'bb_auth_verified';

const OAUTH_ATTEMPT_TTL_MS = 180_000;
const USED_TURNSTILE_TOKEN_TTL_MS = 10 * 60 * 1000;
const VERIFIED_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_STORE_ENTRIES = 10_000;

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  if (proto.split(',')[0].trim() === 'https') return true;
  const appUrl = String(process.env.APP_URL || '').toLowerCase();
  return process.env.NODE_ENV === 'production' && appUrl.startsWith('https://');
}

export function serializeCookie(
  name: string,
  value: string,
  opts: {
    maxAgeSec: number;
    secure: boolean;
    httpOnly?: boolean;
    sameSite?: 'Lax' | 'Strict' | 'None';
    path?: string;
  }
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${opts.path || '/'}`,
    `Max-Age=${Math.max(0, Math.floor(opts.maxAgeSec))}`,
    `SameSite=${opts.sameSite || 'Lax'}`,
  ];
  if (opts.httpOnly !== false) parts.push('HttpOnly');
  if (opts.secure) parts.push('Secure');
  return parts.join('; ');
}

function appendSetCookie(res: Response, cookieLine: string): void {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', cookieLine);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing.map(String), cookieLine]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieLine]);
  }
}

export function mapFirebaseSignInProviderToSocial(
  signInProvider: string | undefined | null
): SocialProvider | null {
  if (signInProvider === 'google.com' || signInProvider === 'google') return 'google';
  if (signInProvider === 'facebook.com' || signInProvider === 'facebook') return 'facebook';
  if (signInProvider === 'github.com' || signInProvider === 'github') return 'github';
  return null;
}

export async function verifyTurnstileWithCloudflare(
  token: string,
  remoteIp: string | undefined,
  secretKey: string
): Promise<TurnstileVerificationResult> {
  const form = new URLSearchParams();
  form.set('secret', secretKey);
  form.set('response', token);
  if (remoteIp && remoteIp !== 'unknown') {
    form.set('remoteip', remoteIp);
  }

  try {
    const response = await fetch(CLOUDFLARE_SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return {
        success: false,
        errorCodes: [`http-${response.status}`],
      };
    }

    const data = (await response.json().catch(() => null)) as {
      success?: boolean;
      hostname?: string;
      'error-codes'?: string[];
    } | null;

    if (!data || typeof data !== 'object') {
      return { success: false, errorCodes: ['invalid-siteverify-json'] };
    }

    return {
      success: Boolean(data.success),
      hostname: typeof data.hostname === 'string' ? data.hostname : undefined,
      errorCodes: Array.isArray(data['error-codes']) ? data['error-codes'].map(String) : [],
    };
  } catch {
    return {
      success: false,
      errorCodes: ['turnstile-network-error'],
    };
  }
}

export interface CaptchaServiceOptions {
  hmacSecret?: string;
  siteKey?: string;
  secretKey?: string;
  verifyTurnstileToken?: TurnstileVerifierFn;
}

export interface CaptchaService {
  ensureVisitorCookie: (req: Request, res: Response) => string;
  readVisitorId: (req: Request) => string | null;
  getPublicConfig: (req: Request, res: Response) => PublicTurnstileConfig;
  verifyTurnstileAndIssueAttempt: (
    req: Request,
    res: Response,
    body: Record<string, unknown>
  ) => Promise<{
    ok: boolean;
    status: number;
    code: string;
    message: string;
    provider?: SocialProvider;
    oauthAttemptToken?: string;
    expiresAt?: number;
    errorCodes?: string[];
  }>;
  verifyOrConsumeAuthBinding: (
    req: Request,
    res: Response,
    params: {
      uid: string;
      authTime: number;
      signInProvider: string | undefined;
      oauthAttemptToken?: string;
      requireFreshAttempt?: boolean;
    }
  ) => {
    ok: boolean;
    status: number;
    code: string;
    message: string;
  };
  hasActiveVerifiedSession: (req: Request, uid: string) => boolean;
  clearAuthCookiesForVisitor: (req: Request, res: Response, uid?: string) => void;
  getGateStatus: (req: Request) => { hasVisitorCookie: boolean; hasActiveAuthSession: boolean };
  getRecentSecurityEvents: () => SecurityEventEntry[];
}

export function createCaptchaService(
  optionsOrSecret?: string | CaptchaServiceOptions
): CaptchaService {
  const opts: CaptchaServiceOptions =
    typeof optionsOrSecret === 'string' ? { hmacSecret: optionsOrSecret } : optionsOrSecret || {};

  const secret =
    opts.hmacSecret || process.env.CAPTCHA_HMAC_SECRET || crypto.randomBytes(32).toString('hex');

  const configuredSiteKey = (opts.siteKey ?? process.env.TURNSTILE_SITE_KEY ?? '').trim();
  const configuredSecretKey = (opts.secretKey ?? process.env.TURNSTILE_SECRET_KEY ?? '').trim();

  const effectiveSiteKey = configuredSiteKey || DEFAULT_TEST_TURNSTILE_SITE_KEY;
  const effectiveSecretKey = configuredSecretKey || DEFAULT_TEST_TURNSTILE_SECRET_KEY;
  const isTestingMode =
    !configuredSiteKey ||
    !configuredSecretKey ||
    effectiveSecretKey === DEFAULT_TEST_TURNSTILE_SECRET_KEY;

  const verifyTurnstileFn: TurnstileVerifierFn =
    opts.verifyTurnstileToken ||
    ((token: string, remoteIp?: string) =>
      verifyTurnstileWithCloudflare(token, remoteIp, effectiveSecretKey));

  const oauthAttempts = new Map<string, OAuthAttemptRecord>();
  const verifiedSessions = new Map<string, VerifiedSessionRecord>();
  const usedTurnstileTokens = new Map<string, { expiresAt: number }>();
  const securityEvents: SecurityEventEntry[] = [];

  const recordSecurityEvent = (eventType: string, reason: string, ip?: string) => {
    securityEvents.push({ eventType, reason, timestamp: Date.now(), ip });
    if (securityEvents.length > 500) {
      securityEvents.shift();
    }
  };

  const evictOverflowAndExpired = <T extends { expiresAt: number; used?: boolean }>(
    map: Map<string, T>
  ) => {
    const now = Date.now();
    for (const [k, v] of map.entries()) {
      if (v.expiresAt <= now || v.used) {
        map.delete(k);
      }
    }
    while (map.size >= MAX_STORE_ENTRIES) {
      const oldest = map.keys().next().value;
      if (!oldest) break;
      map.delete(oldest);
    }
  };

  const signValue = (payload: string): string => {
    const mac = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
    return `${payload}.${mac}`;
  };

  const verifySignedValue = (signed: string | undefined | null): string | null => {
    if (!signed || typeof signed !== 'string') return null;
    const dotIdx = signed.lastIndexOf('.');
    if (dotIdx <= 0) return null;
    const payload = signed.slice(0, dotIdx);
    const sig = signed.slice(dotIdx + 1);
    const expected = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return null;
    if (!crypto.timingSafeEqual(a, b)) return null;
    return payload;
  };

  const readVisitorId = (req: Request): string | null => {
    const cookies = parseCookies(req.headers.cookie);
    const raw = verifySignedValue(cookies[CAPTCHA_VISITOR_COOKIE]);
    if (!raw || !raw.startsWith('vid_') || raw.length > 80) return null;
    return raw;
  };

  const ensureVisitorCookie = (req: Request, res: Response): string => {
    const existing = readVisitorId(req);
    if (existing) return existing;
    const visitorId = `vid_${crypto.randomBytes(16).toString('hex')}`;
    const secure = isHttpsRequest(req);
    appendSetCookie(
      res,
      serializeCookie(CAPTCHA_VISITOR_COOKIE, signValue(visitorId), {
        maxAgeSec: 86400,
        secure,
        httpOnly: true,
        sameSite: 'Lax',
      })
    );
    return visitorId;
  };

  const getPublicConfig = (req: Request, res: Response): PublicTurnstileConfig => {
    ensureVisitorCookie(req, res);
    return {
      provider: 'cloudflare-turnstile',
      siteKey: effectiveSiteKey,
      mode: isTestingMode ? 'testing' : 'live',
    };
  };

  const verifyTurnstileAndIssueAttempt = async (
    req: Request,
    res: Response,
    body: Record<string, unknown>
  ): Promise<{
    ok: boolean;
    status: number;
    code: string;
    message: string;
    provider?: SocialProvider;
    oauthAttemptToken?: string;
    expiresAt?: number;
    errorCodes?: string[];
  }> => {
    // Reject explicit client-side bypass fields
    if ('captchaPassed' in body || 'verified' in body || 'bypass' in body || 'turnstileBypass' in body) {
      recordSecurityEvent('CAPTCHA_REJECTED', 'CLIENT_BYPASS_FIELD_ATTEMPT', req.ip);
      return {
        ok: false,
        status: 400,
        code: 'INVALID_CAPTCHA_PAYLOAD',
        message: 'Invalid verification payload.',
      };
    }

    const providerRaw = typeof body.provider === 'string' ? body.provider.trim().toLowerCase() : '';
    if (providerRaw !== 'google' && providerRaw !== 'facebook' && providerRaw !== 'github') {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_PROVIDER',
        message: 'Unsupported authentication provider.',
      };
    }
    const provider: SocialProvider = providerRaw;

    const visitorId = readVisitorId(req);
    if (!visitorId) {
      recordSecurityEvent('CAPTCHA_REJECTED', 'MISSING_VISITOR_COOKIE', req.ip);
      return {
        ok: false,
        status: 403,
        code: 'CAPTCHA_VISITOR_INVALID',
        message: 'Verification session cookie missing or expired. Reopen verification and try again.',
      };
    }

    const turnstileToken =
      typeof body.turnstileToken === 'string' ? body.turnstileToken.trim() : '';
    if (!turnstileToken || turnstileToken.length > 4096) {
      return {
        ok: false,
        status: 400,
        code: 'CAPTCHA_TOKEN_MISSING',
        message: 'Missing Cloudflare Turnstile verification token.',
      };
    }

    // In live mode, block immediate local replay of the same Turnstile token even before network call
    let tokenDigest = '';
    if (!isTestingMode) {
      evictOverflowAndExpired(usedTurnstileTokens);
      tokenDigest = crypto.createHash('sha256').update(turnstileToken).digest('hex');
      if (usedTurnstileTokens.has(tokenDigest)) {
        recordSecurityEvent('CAPTCHA_REJECTED', 'TURNSTILE_TOKEN_REPLAY', req.ip);
        return {
          ok: false,
          status: 409,
          code: 'CAPTCHA_TOKEN_REPLAYED',
          message: 'This verification token has already been used. Please verify again.',
        };
      }
      // Reserve token digest synchronously to prevent concurrent race condition on the exact token
      usedTurnstileTokens.set(tokenDigest, {
        expiresAt: Date.now() + USED_TURNSTILE_TOKEN_TTL_MS,
      });
    }

    const remoteIp = extractClientIp(req);
    const verification = await verifyTurnstileFn(turnstileToken, remoteIp);
    if (!verification.success) {
      recordSecurityEvent(
        'CAPTCHA_REJECTED',
        `TURNSTILE_FAILED:${(verification.errorCodes || []).join(',') || 'unknown'}`,
        req.ip
      );
      const isDuplicateOrTimeout = (verification.errorCodes || []).includes('timeout-or-duplicate');
      return {
        ok: false,
        status: isDuplicateOrTimeout ? 409 : 403,
        code: isDuplicateOrTimeout ? 'CAPTCHA_EXPIRED' : 'CAPTCHA_VERIFICATION_FAILED',
        message: isDuplicateOrTimeout
          ? 'Human verification token expired or was already used. Please complete the check again.'
          : 'Human verification could not be confirmed by Cloudflare Turnstile.',
        errorCodes: verification.errorCodes,
      };
    }

    // Issue single-use, provider-bound, visitor-bound OAuth attempt token + HttpOnly cookie
    const now = Date.now();
    evictOverflowAndExpired(oauthAttempts);
    const attemptId = `oa_${crypto.randomBytes(24).toString('hex')}`;
    const attemptExpiresAt = now + OAUTH_ATTEMPT_TTL_MS;
    oauthAttempts.set(attemptId, {
      tokenId: attemptId,
      visitorId,
      provider,
      used: false,
      createdAt: now,
      expiresAt: attemptExpiresAt,
    });

    const signedAttempt = signValue(attemptId);
    const secure = isHttpsRequest(req);
    appendSetCookie(
      res,
      serializeCookie(CAPTCHA_VISITOR_COOKIE, signValue(visitorId), {
        maxAgeSec: 86400,
        secure,
        httpOnly: true,
        sameSite: 'Lax',
      })
    );
    appendSetCookie(
      res,
      serializeCookie(CAPTCHA_OAUTH_COOKIE, signedAttempt, {
        maxAgeSec: Math.floor(OAUTH_ATTEMPT_TTL_MS / 1000),
        secure,
        httpOnly: true,
        sameSite: 'Lax',
      })
    );

    return {
      ok: true,
      status: 200,
      code: 'OAUTH_ATTEMPT_READY',
      message: 'Human verification complete.',
      provider,
      oauthAttemptToken: signedAttempt,
      expiresAt: attemptExpiresAt,
    };
  };

  const hasActiveVerifiedSession = (req: Request, uid: string): boolean => {
    const visitorId = readVisitorId(req);
    if (!visitorId || !uid) return false;
    const cookies = parseCookies(req.headers.cookie);
    const sessionId = verifySignedValue(cookies[AUTH_VERIFIED_COOKIE]);
    if (!sessionId) return false;
    const sess = verifiedSessions.get(sessionId);
    if (!sess) return false;
    if (Date.now() > sess.expiresAt) {
      verifiedSessions.delete(sessionId);
      return false;
    }
    return sess.uid === uid && sess.visitorId === visitorId;
  };

  const verifyOrConsumeAuthBinding = (
    req: Request,
    res: Response,
    params: {
      uid: string;
      authTime: number;
      signInProvider: string | undefined;
      oauthAttemptToken?: string;
      requireFreshAttempt?: boolean;
    }
  ): { ok: boolean; status: number; code: string; message: string } => {
    const visitorId = readVisitorId(req);
    if (!visitorId) {
      recordSecurityEvent('AUTH_GATE_BLOCKED', 'NO_VISITOR_COOKIE', req.ip);
      return {
        ok: false,
        status: 403,
        code: 'CAPTCHA_REQUIRED',
        message: 'Human verification is required before completing sign-in.',
      };
    }

    const tokenSocialProvider = mapFirebaseSignInProviderToSocial(params.signInProvider);
    if (!tokenSocialProvider) {
      recordSecurityEvent('AUTH_GATE_BLOCKED', 'UNSUPPORTED_PROVIDER', req.ip);
      return {
        ok: false,
        status: 403,
        code: 'UNSUPPORTED_PROVIDER',
        message: 'Unsupported authentication provider.',
      };
    }

    const cookies = parseCookies(req.headers.cookie);
    const candidateAttemptSigned =
      (typeof params.oauthAttemptToken === 'string' && params.oauthAttemptToken.trim()) ||
      cookies[CAPTCHA_OAUTH_COOKIE] ||
      '';

    if (candidateAttemptSigned) {
      const attemptId = verifySignedValue(candidateAttemptSigned);
      if (!attemptId) {
        recordSecurityEvent('AUTH_GATE_BLOCKED', 'INVALID_OAUTH_ATTEMPT_SIGNATURE', req.ip);
        return {
          ok: false,
          status: 403,
          code: 'OAUTH_ATTEMPT_INVALID',
          message: 'Invalid OAuth verification token. Verify again.',
        };
      }

      const attempt = oauthAttempts.get(attemptId);
      if (!attempt) {
        recordSecurityEvent('AUTH_GATE_BLOCKED', 'OAUTH_ATTEMPT_NOT_FOUND', req.ip);
        return {
          ok: false,
          status: 403,
          code: 'OAUTH_ATTEMPT_EXPIRED',
          message: 'Your human verification expired during sign-in. Please verify again.',
        };
      }

      if (attempt.used) {
        oauthAttempts.delete(attemptId);
        recordSecurityEvent('AUTH_GATE_BLOCKED', 'OAUTH_ATTEMPT_REPLAY', req.ip);
        return {
          ok: false,
          status: 403,
          code: 'OAUTH_ATTEMPT_USED',
          message: 'This verification pass has already been used.',
        };
      }

      if (attempt.visitorId !== visitorId) {
        recordSecurityEvent('AUTH_GATE_BLOCKED', 'OAUTH_ATTEMPT_VISITOR_MISMATCH', req.ip);
        return {
          ok: false,
          status: 403,
          code: 'CAPTCHA_VISITOR_MISMATCH',
          message: 'Verification context does not match this browser session.',
        };
      }

      if (Date.now() > attempt.expiresAt) {
        oauthAttempts.delete(attemptId);
        recordSecurityEvent('AUTH_GATE_BLOCKED', 'OAUTH_ATTEMPT_EXPIRED', req.ip);
        return {
          ok: false,
          status: 403,
          code: 'OAUTH_ATTEMPT_EXPIRED',
          message: 'Your human verification expired during sign-in. Please verify again.',
        };
      }

      if (attempt.provider !== tokenSocialProvider) {
        recordSecurityEvent('AUTH_GATE_BLOCKED', 'PROVIDER_CONTEXT_MISMATCH', req.ip);
        return {
          ok: false,
          status: 403,
          code: 'CAPTCHA_PROVIDER_MISMATCH',
          message: 'Verification pass was issued for a different sign-in provider.',
        };
      }

      // Consume attempt synchronously (atomic single use)
      attempt.used = true;
      oauthAttempts.delete(attemptId);

      // Clear temporary OAuth attempt cookie and issue verified session cookie
      evictOverflowAndExpired(verifiedSessions);
      const sessionId = `vsess_${crypto.randomBytes(24).toString('hex')}`;
      const now = Date.now();
      verifiedSessions.set(sessionId, {
        sessionId,
        visitorId,
        uid: params.uid,
        authTime: params.authTime,
        provider: tokenSocialProvider,
        createdAt: now,
        expiresAt: now + VERIFIED_SESSION_TTL_MS,
      });

      const secure = isHttpsRequest(req);
      appendSetCookie(
        res,
        serializeCookie(CAPTCHA_OAUTH_COOKIE, '', { maxAgeSec: 0, secure, httpOnly: true, sameSite: 'Lax' })
      );
      appendSetCookie(
        res,
        serializeCookie(AUTH_VERIFIED_COOKIE, signValue(sessionId), {
          maxAgeSec: Math.floor(VERIFIED_SESSION_TTL_MS / 1000),
          secure,
          httpOnly: true,
          sameSite: 'Lax',
        })
      );

      return { ok: true, status: 200, code: 'AUTH_GATE_VERIFIED', message: 'Verified.' };
    }

    // No oauthAttemptToken provided: only allow if visitor already holds a matching verified session cookie
    if (!params.requireFreshAttempt) {
      const sessCookie = verifySignedValue(cookies[AUTH_VERIFIED_COOKIE]);
      if (sessCookie) {
        const sess = verifiedSessions.get(sessCookie);
        if (
          sess &&
          Date.now() <= sess.expiresAt &&
          sess.visitorId === visitorId &&
          sess.uid === params.uid
        ) {
          sess.authTime = params.authTime;
          return { ok: true, status: 200, code: 'SESSION_ALREADY_VERIFIED', message: 'Verified.' };
        }
      }
    }

    recordSecurityEvent('AUTH_GATE_BLOCKED', 'MISSING_CAPTCHA_OR_SESSION_BINDING', req.ip);
    return {
      ok: false,
      status: 403,
      code: 'CAPTCHA_REQUIRED',
      message: 'Human verification is required before completing sign-in.',
    };
  };

  const clearAuthCookiesForVisitor = (req: Request, res: Response, uid?: string) => {
    const cookies = parseCookies(req.headers.cookie);
    const sessId = verifySignedValue(cookies[AUTH_VERIFIED_COOKIE]);
    if (sessId) {
      verifiedSessions.delete(sessId);
    }
    if (uid) {
      for (const [k, s] of verifiedSessions.entries()) {
        if (s.uid === uid) verifiedSessions.delete(k);
      }
    }
    const secure = isHttpsRequest(req);
    appendSetCookie(
      res,
      serializeCookie(AUTH_VERIFIED_COOKIE, '', { maxAgeSec: 0, secure, httpOnly: true, sameSite: 'Lax' })
    );
    appendSetCookie(
      res,
      serializeCookie(CAPTCHA_OAUTH_COOKIE, '', { maxAgeSec: 0, secure, httpOnly: true, sameSite: 'Lax' })
    );
  };

  const getGateStatus = (req: Request) => {
    const visitorId = readVisitorId(req);
    const cookies = parseCookies(req.headers.cookie);
    const sessId = verifySignedValue(cookies[AUTH_VERIFIED_COOKIE]);
    const sess = sessId ? verifiedSessions.get(sessId) : undefined;
    const hasActiveAuthSession = Boolean(
      visitorId && sess && Date.now() <= sess.expiresAt && sess.visitorId === visitorId
    );
    return {
      hasVisitorCookie: Boolean(visitorId),
      hasActiveAuthSession,
    };
  };

  return {
    ensureVisitorCookie,
    readVisitorId,
    getPublicConfig,
    verifyTurnstileAndIssueAttempt,
    verifyOrConsumeAuthBinding,
    hasActiveVerifiedSession,
    clearAuthCookiesForVisitor,
    getGateStatus,
    getRecentSecurityEvents: () => [...securityEvents],
  };
}
