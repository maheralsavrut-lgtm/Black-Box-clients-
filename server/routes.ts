import express, { type NextFunction, type Request, type Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { revokeUserRefreshTokens, verifyFirebaseIdToken } from './firebaseAdmin';
import {
  apiRateLimiter,
  authRateLimiter,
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

  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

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
    });
  });

  router.post(
    '/auth/verify',
    rateLimitMiddleware(authRateLimiter),
    requireFirebaseAuth,
    (req: FirebaseAuthenticatedRequest, res) => {
      const decoded = req.firebaseAuth!;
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
    (req, res) => {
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
