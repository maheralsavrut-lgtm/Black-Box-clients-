import express, { type NextFunction, type Request, type Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { revokeUserRefreshTokens, verifyFirebaseIdToken } from './firebaseAdmin';
import {
  createCaptchaService,
  type CaptchaMode,
  type CaptchaService,
} from './captchaService';
import {
  apiRateLimiter,
  authRateLimiter,
  captchaChallengeRateLimiter,
  captchaVerifyRateLimiter,
  extractFirebaseBearerToken,
  rateLimitMiddleware,
  revocationRegistry as defaultRevocationRegistry,
  verifyAllowedApiOrigin,
  type RevocationRegistry,
} from './security';
import { extractClientTelemetry } from './uaParser';

export interface FirebaseAuthenticatedRequest extends Request {
  firebaseAuth?: DecodedIdToken;
}

export interface RouteDependencies {
  verifyIdToken?: (idToken: string) => Promise<DecodedIdToken>;
  revokeRefreshTokens?: (uid: string) => Promise<{ revoked: boolean; reason?: string }>;
  revocationRegistry?: RevocationRegistry;
  captchaService?: CaptchaService;
  enforceCaptchaGate?: boolean;
}

const TRUSTED_SOCIAL_EMAIL_PROVIDERS = new Set(['facebook.com', 'github.com']);

export function hasVerifiedSocialEmail(decoded: Partial<DecodedIdToken> | null | undefined): boolean {
  if (!decoded) return false;
  const email = typeof decoded.email === 'string' ? decoded.email.trim() : '';
  if (email.length < 3 || !email.includes('@')) return false;
  if (decoded.email_verified === true) return true;
  const signInProvider = decoded.firebase?.sign_in_provider;
  return typeof signInProvider === 'string' && TRUSTED_SOCIAL_EMAIL_PROVIDERS.has(signInProvider);
}

export function createApiRouter(deps: RouteDependencies = {}) {
  const router = express.Router();
  const verifyFn = deps.verifyIdToken || verifyFirebaseIdToken;
  const revokeFn = deps.revokeRefreshTokens || revokeUserRefreshTokens;
  const revocations = deps.revocationRegistry || defaultRevocationRegistry;
  const captcha = deps.captchaService || createCaptchaService();
  const enforceCaptchaGate = deps.enforceCaptchaGate !== false;

  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  const requireValidOrigin = (req: Request, res: Response, next: NextFunction) => {
    const originCheck = verifyAllowedApiOrigin(req);
    if (!originCheck.valid) {
      return res.status(403).json({
        code: originCheck.reason || 'ORIGIN_FORBIDDEN',
        message: 'Cross-origin request blocked.',
      });
    }
    return next();
  };

  const requireFirebaseAuth = async (
    req: FirebaseAuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    const originCheck = verifyAllowedApiOrigin(req);
    if (!originCheck.valid) {
      return res.status(403).json({
        code: originCheck.reason || 'ORIGIN_FORBIDDEN',
        message: 'Cross-origin request blocked.',
      });
    }

    const token = extractFirebaseBearerToken(req);
    if (!token) {
      return res.status(401).json({
        code: 'UNAUTHENTICATED',
        message: 'Missing Firebase ID token in Authorization header.',
      });
    }

    try {
      const decoded = await verifyFn(token);
      if (!decoded || !decoded.uid) {
        return res.status(401).json({
          code: 'INVALID_FIREBASE_TOKEN',
          message: 'Invalid Firebase ID token.',
        });
      }

      if (!hasVerifiedSocialEmail(decoded)) {
        return res.status(403).json({
          code: 'UNVERIFIED_EMAIL',
          message: 'A verified email address is required.',
        });
      }

      const tokenIssuedAt = Number(decoded.iat || decoded.auth_time || 0);
      if (revocations.isUserTokenRevoked(decoded.uid, tokenIssuedAt)) {
        return res.status(401).json({
          code: 'TOKEN_REVOKED',
          message: 'Session has been revoked. Please sign in again.',
        });
      }

      req.firebaseAuth = decoded;
      return next();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || 'unknown';
      console.warn(`[auth] verifyIdToken failed (${code})`);
      return res.status(401).json({
        code: 'INVALID_FIREBASE_TOKEN',
        message: 'Firebase ID token verification failed or token expired.',
      });
    }
  };

  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'blackbox-accounts',
      auth: 'firebase-auth',
      captcha: 'server-3d-gate',
    });
  });

  // ---------------------------------------------------------------------------
  // Server-Side Human Verification CAPTCHA & OAuth Intent Endpoints
  // ---------------------------------------------------------------------------
  router.get('/captcha/status', requireValidOrigin, (req, res) => {
    return res.json(captcha.getGateStatus(req));
  });

  router.post(
    '/captcha/challenge',
    requireValidOrigin,
    rateLimitMiddleware(captchaChallengeRateLimiter),
    (req, res) => {
      const rawMode = typeof req.body?.mode === 'string' ? req.body.mode.trim().toLowerCase() : '3d';
      const mode: CaptchaMode = rawMode === 'accessible' ? 'accessible' : '3d';
      const payload = captcha.issueChallenge(req, res, mode);
      return res.json(payload);
    }
  );

  router.post(
    '/captcha/verify',
    requireValidOrigin,
    rateLimitMiddleware(captchaVerifyRateLimiter),
    (req, res) => {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const result = captcha.verifyChallenge(req, res, body);
      if (!result.ok) {
        return res.status(result.status).json({
          verified: false,
          code: result.code,
          message: result.message,
          remainingAttempts: result.remainingAttempts ?? null,
          challengeExhausted: Boolean(result.challengeExhausted),
        });
      }
      return res.json({
        verified: true,
        code: result.code,
        passToken: result.passToken,
        expiresAt: result.expiresAt,
      });
    }
  );

  router.post(
    '/auth/oauth/start',
    requireValidOrigin,
    rateLimitMiddleware(authRateLimiter),
    (req, res) => {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const result = captcha.startOAuthAttempt(req, res, body);
      if (!result.ok) {
        return res.status(result.status).json({
          ok: false,
          code: result.code,
          message: result.message,
        });
      }
      return res.json({
        ok: true,
        code: result.code,
        provider: result.provider,
        oauthAttemptToken: result.oauthAttemptToken,
        expiresAt: result.expiresAt,
      });
    }
  );

  router.post(
    '/auth/verify',
    rateLimitMiddleware(authRateLimiter),
    requireFirebaseAuth,
    (req: FirebaseAuthenticatedRequest, res) => {
      const decoded = req.firebaseAuth!;

      if (enforceCaptchaGate) {
        const oauthAttemptToken =
          (typeof req.body?.oauthAttemptToken === 'string' ? req.body.oauthAttemptToken : undefined) ||
          (typeof req.headers['x-bb-oauth-attempt'] === 'string'
            ? req.headers['x-bb-oauth-attempt']
            : undefined);

        const gateCheck = captcha.verifyOrConsumeAuthBinding(req, res, {
          uid: decoded.uid,
          authTime: Number(decoded.auth_time || decoded.iat || 0),
          signInProvider: decoded.firebase?.sign_in_provider,
          oauthAttemptToken,
        });

        if (!gateCheck.ok) {
          return res.status(gateCheck.status).json({
            valid: false,
            code: gateCheck.code,
            message: gateCheck.message,
          });
        }
      }

      return res.json({
        valid: true,
        uid: decoded.uid,
        email: decoded.email || null,
        emailVerified: Boolean(decoded.email_verified),
        provider: decoded.firebase?.sign_in_provider || null,
        authTime: decoded.auth_time || null,
        exp: decoded.exp || null,
      });
    }
  );

  router.post(
    '/auth/refresh',
    rateLimitMiddleware(authRateLimiter),
    requireFirebaseAuth,
    (req: FirebaseAuthenticatedRequest, res) => {
      const decoded = req.firebaseAuth!;
      if (enforceCaptchaGate && !captcha.hasActiveVerifiedSession(req, decoded.uid)) {
        return res.status(403).json({
          valid: false,
          code: 'CAPTCHA_REQUIRED',
          message: 'Human verification session expired. Please verify and sign in again.',
        });
      }
      const telemetry = extractClientTelemetry(req);
      return res.json({
        valid: true,
        uid: decoded.uid,
        authTime: decoded.auth_time || null,
        exp: decoded.exp || null,
        telemetry: {
          ipAddress: telemetry.ipAddress,
          deviceType: telemetry.ua.deviceType,
          deviceName: telemetry.ua.deviceName,
          osName: telemetry.ua.osName,
          osVersion: telemetry.ua.osVersion,
          browserName: telemetry.ua.browserName,
          browserVersion: telemetry.ua.browserVersion,
          deviceSignature: telemetry.deviceSignature,
          browserSignature: telemetry.browserSignature,
        },
      });
    }
  );

  router.post(
    '/auth/revoke',
    rateLimitMiddleware(authRateLimiter),
    requireFirebaseAuth,
    async (req: FirebaseAuthenticatedRequest, res) => {
      const decoded = req.firebaseAuth!;
      const result = await revokeFn(decoded.uid);
      const tokenIssuedAt = Number(decoded.iat || decoded.auth_time || 0);
      const revokedAtSec = Math.max(tokenIssuedAt, Math.floor(Date.now() / 1000));
      revocations.recordUserRevocation(decoded.uid, revokedAtSec);
      captcha.clearAuthCookiesForVisitor(req, res, decoded.uid);
      return res.json({
        ok: true,
        uid: decoded.uid,
        revoked: result.revoked,
        reason: result.reason || null,
      });
    }
  );

  router.get(
    '/telemetry/client',
    rateLimitMiddleware(apiRateLimiter),
    requireFirebaseAuth,
    (req: FirebaseAuthenticatedRequest, res) => {
      const decoded = req.firebaseAuth!;
      if (enforceCaptchaGate && !captcha.hasActiveVerifiedSession(req, decoded.uid)) {
        return res.status(403).json({
          code: 'CAPTCHA_REQUIRED',
          message: 'Human verification session required.',
        });
      }
      const telemetry = extractClientTelemetry(req);
      return res.json({
        ipAddress: telemetry.ipAddress,
        deviceType: telemetry.ua.deviceType,
        deviceName: telemetry.ua.deviceName,
        osName: telemetry.ua.osName,
        osVersion: telemetry.ua.osVersion,
        browserName: telemetry.ua.browserName,
        browserVersion: telemetry.ua.browserVersion,
        browserMajor: telemetry.ua.browserMajor,
        deviceSignature: telemetry.deviceSignature,
        browserSignature: telemetry.browserSignature,
        userAgent: telemetry.ua.userAgent,
      });
    }
  );

  router.use((_req, res) => {
    res.status(404).json({
      code: 'NOT_FOUND',
      message: 'API endpoint not found.',
    });
  });

  return router;
}
