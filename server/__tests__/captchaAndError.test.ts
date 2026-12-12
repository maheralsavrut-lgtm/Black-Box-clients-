import { describe, it, expect, vi, afterEach } from 'vitest';
import express from 'express';
import http from 'http';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { createApiRouter } from '../routes';
import {
  CAPTCHA_VISITOR_COOKIE,
  DEFAULT_TEST_TURNSTILE_SITE_KEY,
  createCaptchaService,
} from '../captchaService';
import { resolveHtmlRouteStatusCode } from '../../server';
import {
  ERROR_CATALOG_META,
  ERROR_CODES,
  isValidErrorPageCode,
  normalizeErrorPageCode,
} from '../../src/pages/errorCatalog';
import { LOCALE_MAP, SUPPORTED_LOCALES } from '../../src/i18n';
import { formatAppErrorMessage } from '../../src/services/errorFormat';
import { mapLocaleToTurnstileLanguage } from '../../src/services/turnstile';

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

function makeToken(provider: 'google.com' | 'facebook.com' | 'github.com', uid = 'uid_cap_1'): DecodedIdToken {
  const nowSec = Math.floor(Date.now() / 1000);
  return {
    aud: 'even-map-607pf',
    auth_time: nowSec,
    email: 'verified@bbtech.cloud',
    email_verified: true,
    exp: nowSec + 3600,
    firebase: {
      identities: { [provider]: ['ext_1'] },
      sign_in_provider: provider,
    },
    iat: nowSec,
    iss: 'https://securetoken.google.com/even-map-607pf',
    sub: uid,
    uid,
  } as DecodedIdToken;
}

function extractCookieJar(res: globalThis.Response, jar: Record<string, string>) {
  const rawList =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : res.headers.get('set-cookie')
      ? [res.headers.get('set-cookie')!]
      : [];

  for (const line of rawList) {
    const pair = line.split(';')[0];
    const eq = pair.indexOf('=');
    if (eq <= 0) continue;
    const name = pair.slice(0, eq).trim();
    const val = pair.slice(eq + 1).trim();
    if (line.includes('Max-Age=0') || val === '') {
      delete jar[name];
    } else {
      jar[name] = val;
    }
  }
}

function formatCookieHeader(jar: Record<string, string>): string {
  return Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

afterEach(() => {
  vi.useRealTimers();
});

describe('Cloudflare Turnstile Server Verification & OAuth Gate Security', () => {
  it('exposes Turnstile siteKey safely without leaking secretKey and sets visitor cookie', async () => {
    const captcha = createCaptchaService({
      hmacSecret: 'unit-test-hmac-secret-1',
      siteKey: '0x4AAAAAA_PUBLIC_KEY',
      secretKey: '0x4AAAAAA_PRIVATE_SECRET_NEVER_LEAK',
    });
    const router = createApiRouter({ captchaService: captcha });
    const srv = await createTestServer(router);

    try {
      const res = await fetch(`${srv.baseUrl}/api/captcha/config`, { method: 'GET' });
      expect(res.status).toBe(200);
      const setCookie = res.headers.get('set-cookie') || '';
      expect(setCookie).toContain(`${CAPTCHA_VISITOR_COOKIE}=`);
      expect(setCookie).toContain('HttpOnly');
      expect(setCookie).toContain('SameSite=Lax');

      const body = await res.json();
      expect(body).toEqual({
        provider: 'cloudflare-turnstile',
        siteKey: '0x4AAAAAA_PUBLIC_KEY',
        mode: 'live',
      });
      expect(JSON.stringify(body)).not.toContain('NEVER_LEAK');
    } finally {
      await srv.close();
    }

    // Defaults to official Cloudflare interactive testing sitekey when env vars are unset
    const defaultCaptcha = createCaptchaService({
      hmacSecret: 'unit-test-hmac-default',
      siteKey: '',
      secretKey: '',
    });
    const defaultRouter = createApiRouter({ captchaService: defaultCaptcha });
    const srv2 = await createTestServer(defaultRouter);
    try {
      const res2 = await fetch(`${srv2.baseUrl}/api/captcha/config`);
      expect(res2.status).toBe(200);
      expect(await res2.json()).toEqual({
        provider: 'cloudflare-turnstile',
        siteKey: DEFAULT_TEST_TURNSTILE_SITE_KEY,
        mode: 'testing',
      });
    } finally {
      await srv2.close();
    }
  });

  it('blocks direct /api/auth/verify bypass, spoofed flags, missing cookies, failed Turnstile checks, and live token replay', async () => {
    const verifyTurnstileMock = vi.fn(async (token: string) => {
      if (token === 'valid-cf-token-1') return { success: true };
      if (token === 'expired-cf-token') return { success: false, errorCodes: ['timeout-or-duplicate'] };
      return { success: false, errorCodes: ['invalid-input-response'] };
    });

    const captcha = createCaptchaService({
      hmacSecret: 'unit-test-hmac-secret-2',
      siteKey: '0x4AAAAAA_LIVE_SITE',
      secretKey: '0x4AAAAAA_LIVE_SECRET',
      verifyTurnstileToken: verifyTurnstileMock,
    });

    const router = createApiRouter({
      verifyIdToken: vi.fn(async () => makeToken('google.com')),
      captchaService: captcha,
      enforceCaptchaGate: true,
    });
    const srv = await createTestServer(router);
    const jar: Record<string, string> = {};

    try {
      // 1. Direct /api/auth/verify bypass without Turnstile verification -> 403 CAPTCHA_REQUIRED
      const bypassAuth = await fetch(`${srv.baseUrl}/api/auth/verify`, {
        method: 'POST',
        headers: { Authorization: 'Bearer valid.firebase.jwt' },
      });
      expect(bypassAuth.status).toBe(403);
      expect((await bypassAuth.json()).code).toBe('CAPTCHA_REQUIRED');

      // 2. Calling /api/captcha/verify without visitor cookie -> 403 CAPTCHA_VISITOR_INVALID
      const noCookieRes = await fetch(`${srv.baseUrl}/api/captcha/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'google', turnstileToken: 'valid-cf-token-1' }),
      });
      expect(noCookieRes.status).toBe(403);
      expect((await noCookieRes.json()).code).toBe('CAPTCHA_VISITOR_INVALID');

      // 3. Acquire visitor cookie via GET /api/captcha/config
      const cfgRes = await fetch(`${srv.baseUrl}/api/captcha/config`);
      extractCookieJar(cfgRes, jar);

      // 4. Reject spoofed client bypass fields -> 400 INVALID_CAPTCHA_PAYLOAD
      const spoofRes = await fetch(`${srv.baseUrl}/api/captcha/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: formatCookieHeader(jar) },
        body: JSON.stringify({ provider: 'google', captchaPassed: true }),
      });
      expect(spoofRes.status).toBe(400);
      expect((await spoofRes.json()).code).toBe('INVALID_CAPTCHA_PAYLOAD');

      // 5. Reject failed Cloudflare verification -> 403 CAPTCHA_VERIFICATION_FAILED
      const badTokenRes = await fetch(`${srv.baseUrl}/api/captcha/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: formatCookieHeader(jar) },
        body: JSON.stringify({ provider: 'google', turnstileToken: 'bad-token' }),
      });
      expect(badTokenRes.status).toBe(403);
      expect((await badTokenRes.json()).code).toBe('CAPTCHA_VERIFICATION_FAILED');

      // 6. Reject timeout-or-duplicate Cloudflare response -> 409 CAPTCHA_EXPIRED
      const expiredCfRes = await fetch(`${srv.baseUrl}/api/captcha/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: formatCookieHeader(jar) },
        body: JSON.stringify({ provider: 'google', turnstileToken: 'expired-cf-token' }),
      });
      expect(expiredCfRes.status).toBe(409);
      expect((await expiredCfRes.json()).code).toBe('CAPTCHA_EXPIRED');

      // 7. Valid live token passes once, and concurrent/replay reuse of same Turnstile token is blocked -> 409 CAPTCHA_TOKEN_REPLAYED
      const [v1, v2] = await Promise.all([
        fetch(`${srv.baseUrl}/api/captcha/verify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: formatCookieHeader(jar) },
          body: JSON.stringify({ provider: 'google', turnstileToken: 'valid-cf-token-1' }),
        }),
        fetch(`${srv.baseUrl}/api/captcha/verify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: formatCookieHeader(jar) },
          body: JSON.stringify({ provider: 'google', turnstileToken: 'valid-cf-token-1' }),
        }),
      ]);
      expect([v1.status, v2.status].sort()).toEqual([200, 409]);
      expect(verifyTurnstileMock).toHaveBeenCalledTimes(3); // bad, expired, valid once (replay caught locally)
    } finally {
      await srv.close();
    }
  });

  it('enforces TTL expiration, visitor binding, provider binding, concurrent oauthAttemptToken consumption & logout clearing', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-12T12:00:00Z'));

    const verifyTurnstileMock = vi.fn(async () => ({ success: true }));
    let currentProvider: 'google.com' | 'facebook.com' | 'github.com' = 'google.com';

    const captcha = createCaptchaService({
      hmacSecret: 'unit-test-hmac-secret-3',
      siteKey: '0x4AAAAAA_LIVE_SITE',
      secretKey: '0x4AAAAAA_LIVE_SECRET',
      verifyTurnstileToken: verifyTurnstileMock,
    });

    const router = createApiRouter({
      verifyIdToken: vi.fn(async () => makeToken(currentProvider)),
      revokeRefreshTokens: vi.fn(async () => ({ revoked: true })),
      captchaService: captcha,
      enforceCaptchaGate: true,
    });
    const srv = await createTestServer(router);
    const jarA: Record<string, string> = {};
    const jarB: Record<string, string> = {};

    try {
      extractCookieJar(await fetch(`${srv.baseUrl}/api/captcha/config`), jarA);
      extractCookieJar(await fetch(`${srv.baseUrl}/api/captcha/config`), jarB);

      // Verify Turnstile for Google on Visitor A
      const verifyA = await fetch(`${srv.baseUrl}/api/captcha/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: formatCookieHeader(jarA) },
        body: JSON.stringify({ provider: 'google', turnstileToken: 'cf-token-a' }),
      });
      expect(verifyA.status).toBe(200);
      extractCookieJar(verifyA, jarA);
      const aJson = await verifyA.json();
      expect(aJson.verified).toBe(true);
      expect(aJson.provider).toBe('google');
      expect(typeof aJson.oauthAttemptToken).toBe('string');

      // Visitor B cannot redeem Visitor A's oauthAttemptToken -> 403 CAPTCHA_VISITOR_MISMATCH
      const crossVisitorRes = await fetch(`${srv.baseUrl}/api/auth/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid.google.jwt',
          Cookie: formatCookieHeader(jarB),
        },
        body: JSON.stringify({ oauthAttemptToken: aJson.oauthAttemptToken }),
      });
      expect(crossVisitorRes.status).toBe(403);
      expect((await crossVisitorRes.json()).code).toBe('CAPTCHA_VISITOR_MISMATCH');

      // Provider mismatch (oauthAttemptToken issued for Google, Firebase token is Facebook) -> 403 CAPTCHA_PROVIDER_MISMATCH
      currentProvider = 'facebook.com';
      const mismatchRes = await fetch(`${srv.baseUrl}/api/auth/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid.fb.jwt',
          Cookie: formatCookieHeader(jarA),
        },
        body: JSON.stringify({ oauthAttemptToken: aJson.oauthAttemptToken }),
      });
      expect(mismatchRes.status).toBe(403);
      expect((await mismatchRes.json()).code).toBe('CAPTCHA_PROVIDER_MISMATCH');

      // Concurrent /api/auth/verify race on the same single-use oauthAttemptToken -> exactly one 200 and one 403
      currentProvider = 'google.com';
      const [auth1, auth2] = await Promise.all([
        fetch(`${srv.baseUrl}/api/auth/verify`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer valid.google.jwt',
            Cookie: formatCookieHeader(jarA),
          },
          body: JSON.stringify({ oauthAttemptToken: aJson.oauthAttemptToken }),
        }),
        fetch(`${srv.baseUrl}/api/auth/verify`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer valid.google.jwt',
            Cookie: formatCookieHeader(jarA),
          },
          body: JSON.stringify({ oauthAttemptToken: aJson.oauthAttemptToken }),
        }),
      ]);
      expect([auth1.status, auth2.status].sort()).toEqual([200, 403]);
      extractCookieJar(auth1.status === 200 ? auth1 : auth2, jarA);

      // Normal session refresh succeeds with HttpOnly bb_auth_verified cookie
      const refreshRes = await fetch(`${srv.baseUrl}/api/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid.google.jwt',
          Cookie: formatCookieHeader(jarA),
        },
        body: JSON.stringify({}),
      });
      expect(refreshRes.status).toBe(200);

      // Logout revokes token & clears bb_auth_verified cookie
      const revokeRes = await fetch(`${srv.baseUrl}/api/auth/revoke`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid.google.jwt',
          Cookie: formatCookieHeader(jarA),
        },
        body: JSON.stringify({}),
      });
      expect(revokeRes.status).toBe(200);
      extractCookieJar(revokeRes, jarA);

      // Verify TTL expiration on oauthAttemptToken after 185s
      const verifyExpiredCheck = await fetch(`${srv.baseUrl}/api/captcha/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: formatCookieHeader(jarA) },
        body: JSON.stringify({ provider: 'github', turnstileToken: 'cf-token-exp' }),
      });
      const expJson = await verifyExpiredCheck.json();
      vi.advanceTimersByTime(185_000);
      currentProvider = 'github.com';
      const lateAuthRes = await fetch(`${srv.baseUrl}/api/auth/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid.github.jwt',
          Cookie: formatCookieHeader(jarA),
        },
        body: JSON.stringify({ oauthAttemptToken: expJson.oauthAttemptToken }),
      });
      expect(lateAuthRes.status).toBe(403);
      expect((await lateAuthRes.json()).code).toBe('OAUTH_ATTEMPT_EXPIRED');
    } finally {
      await srv.close();
    }
  });
});

describe('Unified Error Pages, Genuine HTTP Status Codes & 7-Language Turnstile i18n', () => {
  it('returns genuine HTTP status codes for all error routes, unknown paths, and reserved paths', () => {
    const expectedMap: Array<[string, number]> = [
      ['/error/400', 400],
      ['/error/401', 401],
      ['/error/403', 403],
      ['/error/404', 404],
      ['/error/408', 408],
      ['/error/409', 409],
      ['/error/422', 422],
      ['/error/429', 429],
      ['/error/500', 500],
      ['/error/502', 502],
      ['/error/503', 503],
      ['/error/504', 504],
      ['/error/offline', 503],
      ['/error/unexpected', 500],
      ['/error/999', 404],
      ['/api/nonexistent', 404],
      ['/admin/secret', 404],
      ['/assets/missing.js', 404],
      ['/nonexistent/deep/path', 404],
      ['/admin', 404],
      ['/', 200],
      ['/dashboard', 200],
      ['/settings/security', 200],
      ['/maher_dev', 200],
    ];

    for (const [pathname, expectedStatus] of expectedMap) {
      expect(resolveHtmlRouteStatusCode(pathname)).toBe(expectedStatus);
    }
  });

  it('enforces retryability policy across all 14 error states', () => {
    expect(ERROR_CODES).toHaveLength(14);
    expect(isValidErrorPageCode('404')).toBe(true);
    expect(isValidErrorPageCode('offline')).toBe(true);
    expect(normalizeErrorPageCode('INVALID')).toBe('404');

    const nonRetryable = ['400', '401', '403', '404', '409', '422'] as const;
    const retryable = ['408', '429', '500', '502', '503', '504', 'unexpected', 'offline'] as const;

    for (const c of nonRetryable) {
      expect(ERROR_CATALOG_META[c].isRetryable).toBe(false);
    }
    for (const c of retryable) {
      expect(ERROR_CATALOG_META[c].isRetryable).toBe(true);
    }
  });

  it('maps all 7 languages to Turnstile locales and provides complete Turnstile + errorPages copy', () => {
    expect(SUPPORTED_LOCALES).toHaveLength(7);
    expect(mapLocaleToTurnstileLanguage('ar-EG')).toBe('ar');
    expect(mapLocaleToTurnstileLanguage('en-US')).toBe('en');
    expect(mapLocaleToTurnstileLanguage('fr-FR')).toBe('fr');
    expect(mapLocaleToTurnstileLanguage('it-IT')).toBe('it');
    expect(mapLocaleToTurnstileLanguage('ru-RU')).toBe('ru');
    expect(mapLocaleToTurnstileLanguage('zh-CN')).toBe('zh-cn');
    expect(mapLocaleToTurnstileLanguage('de-DE')).toBe('de');

    for (const meta of SUPPORTED_LOCALES) {
      const dict = LOCALE_MAP[meta.code];
      expect(dict.errorPages.backButton.length).toBeGreaterThan(0);
      expect(dict.errorPages.homeButton.length).toBeGreaterThan(0);
      expect(dict.errorPages.retryButton.length).toBeGreaterThan(0);
      for (const code of ERROR_CODES) {
        const entry = dict.errorPages.codes[code];
        expect(entry.title.length).toBeGreaterThan(2);
        expect(entry.description.length).toBeGreaterThan(8);
      }

      expect(dict.captcha.modalTitle.length).toBeGreaterThan(2);
      expect(dict.captcha.continueWithProvider).toContain('{provider}');
      expect(dict.captcha.requiredError.length).toBeGreaterThan(4);
      expect(formatAppErrorMessage({ code: 'CAPTCHA_REQUIRED' }, dict, meta.code)).toBe(
        dict.captcha.requiredError
      );
      expect(formatAppErrorMessage({ code: 'CAPTCHA_VERIFICATION_FAILED' }, dict, meta.code)).toBe(
        dict.captcha.verificationFailedError
      );
      expect(formatAppErrorMessage({ code: 'RATE_LIMITED' }, dict, meta.code)).toBe(
        dict.captcha.rateLimitedError
      );
    }
  });
});
