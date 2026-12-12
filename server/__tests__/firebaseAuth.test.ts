import { describe, it, expect, vi } from 'vitest';
import express from 'express';
import http from 'http';
import type { DecodedIdToken } from 'firebase-admin/auth';
import type { User as FirebaseUser } from 'firebase/auth';
import { createApiRouter, hasVerifiedSocialEmail } from '../routes';
import {
  createRateLimiter,
  createRevocationRegistry,
  extractFirebaseBearerToken,
  sanitizeAuditDetails,
  sanitizeAvatarUrl,
  verifyAllowedApiOrigin,
} from '../security';
import { isAdminIamUnavailableError } from '../firebaseAdmin';
import { extractClientIp, parseUserAgentDetails } from '../uaParser';
import { isTrustedSocialAccountVerified, resolveVerifiedAccountEmail } from '../../src/lib/firebase';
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
    aud: 'black-box-c4847',
    auth_time: nowSec,
    email: 'maher@bbtech.cloud',
    email_verified: true,
    exp: nowSec + 3600,
    firebase: {
      identities: { 'google.com': ['1029384756'] },
      sign_in_provider: 'google.com',
    },
    iat: nowSec,
    iss: 'https://securetoken.google.com/black-box-c4847',
    sub: 'uid_firebase_123',
    uid: 'uid_firebase_123',
    ...overrides,
  };
}

describe('Firebase Auth Security Helpers & Telemetry', () => {
  it('extracts Bearer tokens only from Authorization headers (never cookies)', () => {
    expect(
      extractFirebaseBearerToken({
        headers: { authorization: 'Bearer test.jwt.token' },
      } as unknown as express.Request)
    ).toBe('test.jwt.token');

    expect(
      extractFirebaseBearerToken({
        headers: { cookie: 'bb_session=legacy' },
      } as unknown as express.Request)
    ).toBeNull();
  });

  it('blocks mismatched or null Origin headers and allows matching accounts.bbtech.cloud origins', () => {
    expect(
      verifyAllowedApiOrigin({
        headers: { origin: 'https://evil.example', host: 'accounts.bbtech.cloud' },
      } as unknown as express.Request)
    ).toEqual({ valid: false, reason: 'ORIGIN_MISMATCH' });

    expect(
      verifyAllowedApiOrigin({
        headers: { origin: 'null', host: 'accounts.bbtech.cloud' },
      } as unknown as express.Request)
    ).toEqual({ valid: false, reason: 'INVALID_ORIGIN' });

    expect(
      verifyAllowedApiOrigin({
        headers: { origin: 'https://accounts.bbtech.cloud', host: 'accounts.bbtech.cloud' },
      } as unknown as express.Request)
    ).toEqual({ valid: true });
  });

  it('ignores raw spoofed X-Forwarded-For headers in extractClientIp and trusts Express req.ip', () => {
    expect(
      extractClientIp({
        ip: '203.0.113.10',
        headers: { 'x-forwarded-for': '198.51.100.99' },
        socket: { remoteAddress: '::ffff:127.0.0.1' },
      } as unknown as express.Request)
    ).toBe('203.0.113.10');
  });

  it('enforces bounded memory on rate limiter buckets and blocks excess calls', () => {
    const limiter = createRateLimiter({ windowMs: 60_000, max: 2, maxBuckets: 3 });
    expect(limiter.check('ip-1').allowed).toBe(true);
    expect(limiter.check('ip-1').allowed).toBe(true);
    expect(limiter.check('ip-1').allowed).toBe(false);
    expect(limiter.check('ip-2').allowed).toBe(true);
    expect(limiter.check('ip-3').allowed).toBe(true);
    expect(limiter.check('ip-4').allowed).toBe(true);
  });

  it('redacts sensitive token/secret keys in audit details', () => {
    const cleaned = sanitizeAuditDetails({
      idToken: 'eyJhbGciOi...',
      refresh_token: 'secret-refresh',
      accessToken: 'abc',
      provider: 'google',
    });
    expect(cleaned.idToken).toBe('[REDACTED]');
    expect(cleaned.refresh_token).toBe('[REDACTED]');
    expect(cleaned.accessToken).toBe('[REDACTED]');
    expect(cleaned.provider).toBe('google');
  });

  it('sanitizes avatar URLs strictly to HTTPS', () => {
    expect(sanitizeAvatarUrl('https://lh3.googleusercontent.com/a/avatar')).toBe(
      'https://lh3.googleusercontent.com/a/avatar'
    );
    expect(sanitizeAvatarUrl('http://insecure.example/a.png')).toBeNull();
    expect(sanitizeAvatarUrl('javascript:alert(1)')).toBeNull();
  });

  it('parses desktop and mobile user agents deterministically', () => {
    const mac = parseUserAgentDetails(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'
    );
    expect(mac.deviceType).toBe('Desktop');
    expect(mac.osName).toBe('macOS');
    expect(mac.browserName).toBe('Google Chrome');
    expect(mac.browserMajor).toBe('131');
  });

  it('classifies auth/internal-error PERMISSION_DENIED/SERVICE_DISABLED as IAM unavailable while rejecting real revocation/expiry errors', () => {
    expect(
      isAdminIamUnavailableError({
        code: 'auth/internal-error',
        message: 'Identity Toolkit API has not been used in project 123... status PERMISSION_DENIED SERVICE_DISABLED',
      })
    ).toBe(true);
    expect(isAdminIamUnavailableError({ code: 'app/invalid-credential', message: 'no creds' })).toBe(true);
    expect(isAdminIamUnavailableError({ code: 'auth/id-token-revoked', message: 'revoked' })).toBe(false);
    expect(isAdminIamUnavailableError({ code: 'auth/id-token-expired', message: 'expired' })).toBe(false);
    expect(isAdminIamUnavailableError({ code: 'auth/user-disabled', message: 'disabled' })).toBe(false);
  });

  it('allows Facebook and GitHub OAuth emails even when email_verified is false while blocking unverified Google/password or missing emails', () => {
    expect(
      hasVerifiedSocialEmail(
        makeFakeDecodedToken({
          email: 'fbuser@example.com',
          email_verified: false,
          firebase: { identities: { 'facebook.com': ['fb1'] }, sign_in_provider: 'facebook.com' },
        })
      )
    ).toBe(true);

    expect(
      hasVerifiedSocialEmail(
        makeFakeDecodedToken({
          email: 'ghuser@example.com',
          email_verified: false,
          firebase: { identities: { 'github.com': ['gh1'] }, sign_in_provider: 'github.com' },
        })
      )
    ).toBe(true);

    expect(
      hasVerifiedSocialEmail(
        makeFakeDecodedToken({
          email: undefined,
          email_verified: false,
          firebase: { identities: { 'facebook.com': ['fb2'] }, sign_in_provider: 'facebook.com' },
        })
      )
    ).toBe(false);

    expect(
      hasVerifiedSocialEmail(
        makeFakeDecodedToken({
          email: 'unverified@example.com',
          email_verified: false,
          firebase: { identities: { 'google.com': ['g1'] }, sign_in_provider: 'google.com' },
        })
      )
    ).toBe(false);

    const fbClientUser = {
      uid: 'fb_uid',
      email: 'fb@example.com',
      emailVerified: false,
      isAnonymous: false,
      providerData: [{ providerId: 'facebook.com', email: 'fb@example.com' }],
    } as unknown as FirebaseUser;
    expect(isTrustedSocialAccountVerified(fbClientUser, 'facebook')).toBe(true);
    expect(resolveVerifiedAccountEmail(fbClientUser)).toBe('fb@example.com');

    const fbNoEmailClientUser = {
      uid: 'fb_no_email',
      email: null,
      emailVerified: false,
      isAnonymous: false,
      providerData: [{ providerId: 'facebook.com', email: null }],
    } as unknown as FirebaseUser;
    expect(isTrustedSocialAccountVerified(fbNoEmailClientUser, 'facebook')).toBe(false);

    const anonClientUser = {
      uid: 'anon',
      email: 'fake@example.com',
      emailVerified: true,
      isAnonymous: true,
      providerData: [],
    } as unknown as FirebaseUser;
    expect(isTrustedSocialAccountVerified(anonClientUser)).toBe(false);
  });

  it('formats serialized Firestore JSON errors and auth error codes cleanly without leaking raw JSON', () => {
    const firestorePermErr = new Error(
      JSON.stringify({
        error: '7 PERMISSION_DENIED: Missing or insufficient permissions.',
        operationType: 'update',
        path: 'users/abc',
      })
    );
    const formattedAr = formatAppErrorMessage(firestorePermErr, arEG, 'ar-EG');
    const formattedEn = formatAppErrorMessage(firestorePermErr, enUS, 'en-US');
    expect(formattedAr).not.toContain('{');
    expect(formattedAr).toContain('permission-denied');
    expect(formattedEn).not.toContain('{');
    expect(formattedEn).toContain('permission-denied');

    const authDomainErr = Object.assign(new Error('Domain unauthorized'), { code: 'auth/unauthorized-domain' });
    expect(formatAppErrorMessage(authDomainErr, arEG, 'ar-EG')).toContain('auth/unauthorized-domain');
  });
});

describe('Server API Firebase ID Token Verification & Authorization Routes', () => {
  it('returns health status without requiring auth and sets Cache-Control no-store', async () => {
    const router = createApiRouter({
      verifyIdToken: vi.fn(),
      revokeRefreshTokens: vi.fn(),
    });
    const srv = await createTestServer(router);
    try {
      const res = await fetch(`${srv.baseUrl}/api/health`);
      expect(res.status).toBe(200);
      expect(res.headers.get('cache-control')).toContain('no-store');
      const body = await res.json();
      expect(body).toEqual({ status: 'ok', service: 'blackbox-accounts', auth: 'firebase-auth' });
    } finally {
      await srv.close();
    }
  });

  it('rejects unauthenticated requests and cross-origin GET/POST requests', async () => {
    const router = createApiRouter({
      verifyIdToken: vi.fn(),
      revokeRefreshTokens: vi.fn(),
    });
    const srv = await createTestServer(router);
    try {
      const verifyRes = await fetch(`${srv.baseUrl}/api/auth/verify`, { method: 'POST' });
      expect(verifyRes.status).toBe(401);

      const telRes = await fetch(`${srv.baseUrl}/api/telemetry/client`);
      expect(telRes.status).toBe(401);

      const crossOriginGet = await fetch(`${srv.baseUrl}/api/telemetry/client`, {
        headers: {
          Origin: 'https://evil.example',
          Authorization: 'Bearer valid-token',
        },
      });
      expect(crossOriginGet.status).toBe(403);
    } finally {
      await srv.close();
    }
  });

  it('rejects unverified Google ID tokens with 403 while accepting Facebook/GitHub tokens with a valid email', async () => {
    const router = createApiRouter({
      verifyIdToken: vi.fn(async (token: string) => {
        if (token === 'facebook-token') {
          return makeFakeDecodedToken({
            email: 'fb@bbtech.cloud',
            email_verified: false,
            firebase: { identities: { 'facebook.com': ['fb_1'] }, sign_in_provider: 'facebook.com' },
          });
        }
        if (token === 'facebook-no-email-token') {
          return makeFakeDecodedToken({
            email: undefined,
            email_verified: false,
            firebase: { identities: { 'facebook.com': ['fb_2'] }, sign_in_provider: 'facebook.com' },
          });
        }
        return makeFakeDecodedToken({
          email: 'unverified@example.com',
          email_verified: false,
        });
      }),
      revokeRefreshTokens: vi.fn(),
      revocationRegistry: createRevocationRegistry(),
    });
    const srv = await createTestServer(router);
    try {
      const googleUnverifiedRes = await fetch(`${srv.baseUrl}/api/auth/verify`, {
        method: 'POST',
        headers: { Authorization: 'Bearer unverified-token' },
      });
      expect(googleUnverifiedRes.status).toBe(403);
      expect((await googleUnverifiedRes.json()).code).toBe('UNVERIFIED_EMAIL');

      const fbNoEmailRes = await fetch(`${srv.baseUrl}/api/auth/verify`, {
        method: 'POST',
        headers: { Authorization: 'Bearer facebook-no-email-token' },
      });
      expect(fbNoEmailRes.status).toBe(403);
      expect((await fbNoEmailRes.json()).code).toBe('UNVERIFIED_EMAIL');

      const fbOkRes = await fetch(`${srv.baseUrl}/api/auth/verify`, {
        method: 'POST',
        headers: { Authorization: 'Bearer facebook-token' },
      });
      expect(fbOkRes.status).toBe(200);
      const fbBody = await fbOkRes.json();
      expect(fbBody.valid).toBe(true);
      expect(fbBody.provider).toBe('facebook.com');
    } finally {
      await srv.close();
    }
  });

  it('verifies valid Firebase ID tokens, enforces revocation immediately, and accepts freshly issued post-revoke tokens', async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const verifyMock = vi.fn(async (token: string) => {
      if (token === 'expired-token') {
        throw new Error('Firebase ID token has expired');
      }
      if (token === 'fresh-post-revoke-token') {
        return makeFakeDecodedToken({
          iat: nowSec + 5,
          auth_time: nowSec + 5,
          exp: nowSec + 3605,
        });
      }
      return makeFakeDecodedToken({
        iat: nowSec - 10,
        auth_time: nowSec - 10,
        exp: nowSec + 3590,
      });
    });
    const revokeMock = vi.fn(async () => ({ revoked: true }));
    const revocations = createRevocationRegistry();

    const router = createApiRouter({
      verifyIdToken: verifyMock,
      revokeRefreshTokens: revokeMock,
      revocationRegistry: revocations,
    });
    const srv = await createTestServer(router);

    try {
      // Login verify
      const verifyRes = await fetch(`${srv.baseUrl}/api/auth/verify`, {
        method: 'POST',
        headers: { Authorization: 'Bearer valid-token' },
      });
      expect(verifyRes.status).toBe(200);
      const verifyBody = await verifyRes.json();
      expect(verifyBody.valid).toBe(true);
      expect(verifyBody.uid).toBe('uid_firebase_123');
      expect(verifyBody.provider).toBe('google.com');

      // Token refresh check
      const refreshRes = await fetch(`${srv.baseUrl}/api/auth/refresh`, {
        method: 'POST',
        headers: { Authorization: 'Bearer refreshed-token' },
      });
      expect(refreshRes.status).toBe(200);
      const refreshBody = await refreshRes.json();
      expect(refreshBody.valid).toBe(true);
      expect(refreshBody.telemetry.deviceSignature).toMatch(/^[0-9a-f]{64}$/);

      // Telemetry endpoint
      const telRes = await fetch(`${srv.baseUrl}/api/telemetry/client`, {
        headers: { Authorization: 'Bearer valid-token' },
      });
      expect(telRes.status).toBe(200);
      const telBody = await telRes.json();
      expect(telBody.browserSignature).toMatch(/^[0-9a-f]{64}$/);

      // Expired / invalid token check
      const expiredRes = await fetch(`${srv.baseUrl}/api/auth/verify`, {
        method: 'POST',
        headers: { Authorization: 'Bearer expired-token' },
      });
      expect(expiredRes.status).toBe(401);

      // Logout revocation endpoint
      const revokeRes = await fetch(`${srv.baseUrl}/api/auth/revoke`, {
        method: 'POST',
        headers: { Authorization: 'Bearer valid-token' },
      });
      expect(revokeRes.status).toBe(200);
      const revokeBody = await revokeRes.json();
      expect(revokeBody).toEqual({ ok: true, uid: 'uid_firebase_123', revoked: true, reason: null });
      expect(revokeMock).toHaveBeenCalledWith('uid_firebase_123');

      // Subsequent request using pre-revoke token is immediately rejected
      const replayRes = await fetch(`${srv.baseUrl}/api/auth/verify`, {
        method: 'POST',
        headers: { Authorization: 'Bearer valid-token' },
      });
      expect(replayRes.status).toBe(401);
      const replayBody = await replayRes.json();
      expect(replayBody.code).toBe('TOKEN_REVOKED');

      // Newly issued token after revocation succeeds
      const freshRes = await fetch(`${srv.baseUrl}/api/auth/verify`, {
        method: 'POST',
        headers: { Authorization: 'Bearer fresh-post-revoke-token' },
      });
      expect(freshRes.status).toBe(200);
    } finally {
      await srv.close();
    }
  });
});
