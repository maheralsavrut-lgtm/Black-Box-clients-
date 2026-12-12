import { describe, it, expect, vi } from 'vitest';
import express from 'express';
import http from 'http';
import type { DecodedIdToken } from 'firebase-admin/auth';
import type { User as FirebaseUser } from 'firebase/auth';
import { createApiRouter, hasVerifiedSocialEmail } from '../routes';
import { isAdminIamUnavailableError } from '../firebaseAdmin';
import {
  createRateLimiter,
  createRevocationRegistry,
  extractFirebaseBearerToken,
  sanitizeAuditDetails,
  sanitizeAvatarUrl,
  verifyAllowedApiOrigin,
} from '../security';
import { extractClientIp, parseUserAgentDetails } from '../uaParser';
import {
  isTrustedSocialAccountVerified,
  resolveVerifiedAccountEmail,
} from '../../src/lib/firebase';
import { formatAppErrorMessage } from '../../src/services/errorFormat';
import { arEG } from '../../src/i18n/locales/ar-EG';
import { enUS } from '../../src/i18n/locales/en-US';

function createTestServer(router: express.Router): Promise<{
  baseUrl: string;
  close: () => Promise<void>;
}> {
  return new Promise((resolve) => {
    const app = express();
    app.set('trust proxy', 1);
    app.use('/api', express.json({ limit: '32kb' }), router);
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise<void>((done) => {
            server.close(() => done());
          }),
      });
    });
  });
}

function makeFakeDecodedToken(overrides: Partial<DecodedIdToken> = {}): DecodedIdToken {
  const nowSec = Math.floor(Date.now() / 1000);
  return {
    aud: 'even-map-607pf',
    auth_time: nowSec,
    email: 'maher@bbtech.cloud',
    email_verified: true,
    exp: nowSec + 3600,
    firebase: {
      identities: { 'google.com': ['1029384756'] },
      sign_in_provider: 'google.com',
    },
    iat: nowSec,
    iss: 'https://securetoken.google.com/even-map-607pf',
    sub: 'uid_test_123',
    uid: 'uid_test_123',
    ...overrides,
  } as DecodedIdToken;
}

describe('Firebase Admin SDK & Social Email Verification Helpers', () => {
  it('classifies IAM/credential unavailability errors without masking real invalid/revoked token errors', () => {
    expect(isAdminIamUnavailableError({ code: 'auth/insufficient-permission', message: 'IAM denied' })).toBe(true);
    expect(isAdminIamUnavailableError({ code: 'app/invalid-credential', message: 'No credentials' })).toBe(true);
    expect(
      isAdminIamUnavailableError({
        code: 'auth/internal-error',
        message: 'Error fetching access token: PERMISSION_DENIED',
      })
    ).toBe(true);

    expect(isAdminIamUnavailableError({ code: 'auth/id-token-revoked', message: 'Revoked' })).toBe(false);
    expect(isAdminIamUnavailableError({ code: 'auth/id-token-expired', message: 'Expired' })).toBe(false);
    expect(isAdminIamUnavailableError({ code: 'auth/argument-error', message: 'Malformed' })).toBe(false);
  });

  it('validates server-side decoded token email trust rules for Google, Facebook, and GitHub', () => {
    expect(hasVerifiedSocialEmail(makeFakeDecodedToken({ email_verified: true }))).toBe(true);
    expect(
      hasVerifiedSocialEmail(
        makeFakeDecodedToken({
          email: 'fb.user@example.com',
          email_verified: false,
          firebase: { identities: { 'facebook.com': ['fb_1'] }, sign_in_provider: 'facebook.com' },
        })
      )
    ).toBe(true);
    expect(
      hasVerifiedSocialEmail(
        makeFakeDecodedToken({
          email: 'gh.user@example.com',
          email_verified: false,
          firebase: { identities: { 'github.com': ['gh_1'] }, sign_in_provider: 'github.com' },
        })
      )
    ).toBe(true);
    expect(
      hasVerifiedSocialEmail(
        makeFakeDecodedToken({
          email: 'unverified@example.com',
          email_verified: false,
          firebase: { identities: { 'google.com': ['g_1'] }, sign_in_provider: 'google.com' },
        })
      )
    ).toBe(false);
    expect(hasVerifiedSocialEmail(makeFakeDecodedToken({ email: '' }))).toBe(false);
  });

  it('resolves client FirebaseUser social emails & trust cleanly', () => {
    const fbUser = {
      uid: 'u1',
      isAnonymous: false,
      email: null,
      emailVerified: false,
      providerData: [{ providerId: 'facebook.com', uid: 'fb1', email: 'Maher.FB@Example.com' }],
    } as unknown as FirebaseUser;

    expect(resolveVerifiedAccountEmail(fbUser)).toBe('maher.fb@example.com');
    expect(isTrustedSocialAccountVerified(fbUser, 'facebook')).toBe(true);

    const googleUnverified = {
      uid: 'u2',
      isAnonymous: false,
      email: 'unverified@gmail.com',
      emailVerified: false,
      providerData: [{ providerId: 'google.com', uid: 'g2', email: 'unverified@gmail.com' }],
    } as unknown as FirebaseUser;
    expect(isTrustedSocialAccountVerified(googleUnverified, 'google')).toBe(false);
  });
});

describe('Security Helpers, UA Telemetry & Error Localization', () => {
  it('extracts Bearer tokens, enforces allowed origins, and sanitizes telemetry & audit payloads', () => {
    expect(
      extractFirebaseBearerToken({
        headers: { authorization: 'Bearer test.jwt.token' },
      } as unknown as express.Request)
    ).toBe('test.jwt.token');

    expect(
      verifyAllowedApiOrigin({
        headers: { origin: 'https://evil.example', host: 'accounts.bbtech.cloud' },
      } as unknown as express.Request)
    ).toEqual({ valid: false, reason: 'ORIGIN_MISMATCH' });

    expect(
      verifyAllowedApiOrigin({
        headers: { origin: 'https://accounts.bbtech.cloud', host: 'accounts.bbtech.cloud' },
      } as unknown as express.Request)
    ).toEqual({ valid: true });

    expect(
      extractClientIp({
        ip: '203.0.113.10',
        headers: { 'x-forwarded-for': '198.51.100.99' },
        socket: { remoteAddress: '::ffff:127.0.0.1' },
      } as unknown as express.Request)
    ).toBe('203.0.113.10');

    const mac = parseUserAgentDetails(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'
    );
    expect(mac.deviceType).toBe('Desktop');
    expect(mac.osName).toBe('macOS');

    const limiter = createRateLimiter({ windowMs: 60_000, max: 1, maxBuckets: 2 });
    expect(limiter.check('ip-1').allowed).toBe(true);
    expect(limiter.check('ip-1').allowed).toBe(false);

    const cleaned = sanitizeAuditDetails({ idToken: 'secret', provider: 'google' });
    expect(cleaned.idToken).toBe('[REDACTED]');
    expect(cleaned.provider).toBe('google');

    expect(sanitizeAvatarUrl('https://example.com/a.png')).toBe('https://example.com/a.png');
    expect(sanitizeAvatarUrl('javascript:alert(1)')).toBeNull();

    const formatted = formatAppErrorMessage(
      new Error(JSON.stringify({ error: 'permission-denied', operationType: 'write', path: 'users/1' })),
      arEG,
      'ar-EG'
    );
    expect(formatted).not.toContain('{');
    expect(formatAppErrorMessage({ code: 'USERNAME_TAKEN' }, enUS, 'en-US')).toBe(enUS.errors.usernameTaken);
  });
});

describe('Firebase Auth Express API Integration', () => {
  it('returns active firebase-auth health and rejects unauthenticated or mismatched-origin requests', async () => {
    const revocations = createRevocationRegistry();
    const router = createApiRouter({
      verifyIdToken: vi.fn(async () => makeFakeDecodedToken()),
      revokeRefreshTokens: vi.fn(async () => ({ revoked: true })),
      revocationRegistry: revocations,
    });
    const srv = await createTestServer(router);

    try {
      const health = await fetch(`${srv.baseUrl}/api/health`);
      expect(health.status).toBe(200);
      expect(await health.json()).toEqual({
        status: 'ok',
        service: 'blackbox-accounts',
        auth: 'firebase-auth',
        captcha: 'cloudflare-turnstile',
      });

      const unauth = await fetch(`${srv.baseUrl}/api/auth/verify`, { method: 'POST' });
      expect(unauth.status).toBe(401);
      expect((await unauth.json()).code).toBe('UNAUTHENTICATED');

      const badOrigin = await fetch(`${srv.baseUrl}/api/telemetry/client`, {
        method: 'GET',
        headers: {
          Origin: 'https://evil.example',
          Authorization: 'Bearer fake',
        },
      });
      expect(badOrigin.status).toBe(403);
      expect((await badOrigin.json()).code).toBe('ORIGIN_MISMATCH');
    } finally {
      await srv.close();
    }
  });

  it('rejects unverified Google accounts with 403 UNVERIFIED_EMAIL while allowing Facebook accounts with email', async () => {
    const unverifiedRouter = createApiRouter({
      verifyIdToken: vi.fn(async () =>
        makeFakeDecodedToken({
          email: 'unverified@gmail.com',
          email_verified: false,
          firebase: { identities: { 'google.com': ['g1'] }, sign_in_provider: 'google.com' },
        })
      ),
      revocationRegistry: createRevocationRegistry(),
    });
    const srv1 = await createTestServer(unverifiedRouter);
    try {
      const res = await fetch(`${srv1.baseUrl}/api/auth/verify`, {
        method: 'POST',
        headers: { Authorization: 'Bearer tok' },
      });
      expect(res.status).toBe(403);
      expect((await res.json()).code).toBe('UNVERIFIED_EMAIL');
    } finally {
      await srv1.close();
    }

    const fbRouter = createApiRouter({
      verifyIdToken: vi.fn(async () =>
        makeFakeDecodedToken({
          email: 'fb@bbtech.cloud',
          email_verified: false,
          firebase: { identities: { 'facebook.com': ['fb1'] }, sign_in_provider: 'facebook.com' },
        })
      ),
      revocationRegistry: createRevocationRegistry(),
      enforceCaptchaGate: false,
    });
    const srv2 = await createTestServer(fbRouter);
    try {
      const res = await fetch(`${srv2.baseUrl}/api/auth/verify`, {
        method: 'POST',
        headers: { Authorization: 'Bearer tok' },
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.valid).toBe(true);
      expect(body.provider).toBe('facebook.com');
    } finally {
      await srv2.close();
    }
  });

  it('verifies tokens, returns telemetry on /auth/refresh & /telemetry/client, and blocks replayed revoked tokens', async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const revocations = createRevocationRegistry();
    const router = createApiRouter({
      verifyIdToken: vi.fn(async () => makeFakeDecodedToken({ iat: nowSec, auth_time: nowSec })),
      revokeRefreshTokens: vi.fn(async () => ({ revoked: true })),
      revocationRegistry: revocations,
      enforceCaptchaGate: false,
    });
    const srv = await createTestServer(router);

    try {
      const verifyRes = await fetch(`${srv.baseUrl}/api/auth/verify`, {
        method: 'POST',
        headers: { Authorization: 'Bearer valid.jwt' },
      });
      expect(verifyRes.status).toBe(200);
      const verifyJson = await verifyRes.json();
      expect(verifyJson.uid).toBe('uid_test_123');
      expect(verifyJson.email).toBe('maher@bbtech.cloud');

      const refreshRes = await fetch(`${srv.baseUrl}/api/auth/refresh`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer valid.jwt',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36',
        },
      });
      expect(refreshRes.status).toBe(200);
      const refreshJson = await refreshRes.json();
      expect(refreshJson.telemetry.osName).toBe('Windows');

      const telemetryRes = await fetch(`${srv.baseUrl}/api/telemetry/client`, {
        method: 'GET',
        headers: {
          Authorization: 'Bearer valid.jwt',
          'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Safari/604.1',
        },
      });
      expect(telemetryRes.status).toBe(200);
      const telemetryJson = await telemetryRes.json();
      expect(telemetryJson.deviceType).toBe('Mobile');

      const revokeRes = await fetch(`${srv.baseUrl}/api/auth/revoke`, {
        method: 'POST',
        headers: { Authorization: 'Bearer valid.jwt' },
      });
      expect(revokeRes.status).toBe(200);
      expect((await revokeRes.json()).revoked).toBe(true);

      const replayRes = await fetch(`${srv.baseUrl}/api/auth/verify`, {
        method: 'POST',
        headers: { Authorization: 'Bearer valid.jwt' },
      });
      expect(replayRes.status).toBe(401);
      expect((await replayRes.json()).code).toBe('TOKEN_REVOKED');
    } finally {
      await srv.close();
    }
  });
});
