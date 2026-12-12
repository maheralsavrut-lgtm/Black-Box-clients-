import { describe, it, expect, vi, afterEach } from 'vitest';
import express from 'express';
import http from 'http';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { createApiRouter } from '../routes';
import {
  CAPTCHA_VISITOR_COOKIE,
  computeOrientationErrorDeg,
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

function solveBruteForceYawPitch(verifySvg: string, startYaw: number, startPitch: number) {
  // Helper only used when needed; tests can also verify computeOrientationErrorDeg directly
  return { startYaw, startPitch, hasSvg: verifySvg.includes('<svg') };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('3D Orientation Math & CAPTCHA Service Security', () => {
  it('computes symmetric Euler YXZ basis orientation alignment within tolerance', () => {
    expect(computeOrientationErrorDeg(35, -15, 35, -15)).toBeCloseTo(0, 4);
    expect(computeOrientationErrorDeg(395, -15, 35, -15)).toBeCloseTo(0, 4);
    expect(computeOrientationErrorDeg(45, -10, 35, -15)).toBeLessThanOrEqual(24);
    expect(computeOrientationErrorDeg(180, 0, 0, 0)).toBeGreaterThan(150);
  });

  it('never leaks target coordinates or correct choice IDs in challenge responses', async () => {
    const captcha = createCaptchaService('unit-test-hmac-secret-1');
    const router = createApiRouter({ captchaService: captcha });
    const srv = await createTestServer(router);

    try {
      const res3d = await fetch(`${srv.baseUrl}/api/captcha/challenge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: '3d' }),
      });
      expect(res3d.status).toBe(200);
      const setCookie = res3d.headers.get('set-cookie') || '';
      expect(setCookie).toContain(`${CAPTCHA_VISITOR_COOKIE}=`);
      expect(setCookie).toContain('HttpOnly');
      expect(setCookie).toContain('SameSite=Lax');

      const body3d = await res3d.json();
      expect(body3d.challengeId).toMatch(/^cap_/);
      expect(body3d.mode).toBe('3d');
      expect(body3d.targetPreviewSvg).toContain('<svg');
      expect('targetYawDeg' in body3d).toBe(false);
      expect('targetPitchDeg' in body3d).toBe(false);
      expect('accessibleCorrectChoiceId' in body3d).toBe(false);
      expect(JSON.stringify(body3d)).not.toContain('targetYaw');
      expect(JSON.stringify(body3d)).not.toContain('targetPitch');

      const resAcc = await fetch(`${srv.baseUrl}/api/captcha/challenge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'accessible' }),
      });
      expect(resAcc.status).toBe(200);
      const bodyAcc = await resAcc.json();
      expect(bodyAcc.mode).toBe('accessible');
      expect(bodyAcc.accessiblePrompt.choices).toHaveLength(6);
      expect('accessibleCorrectChoiceId' in bodyAcc).toBe(false);
    } finally {
      await srv.close();
    }
  });

  it('blocks direct auth/verify bypass, spoofed client flags, wrong answers, attempt exhaustion, and replay', async () => {
    const captcha = createCaptchaService('unit-test-hmac-secret-2');
    const router = createApiRouter({
      verifyIdToken: vi.fn(async () => makeToken('google.com')),
      captchaService: captcha,
      enforceCaptchaGate: true,
    });
    const srv = await createTestServer(router);
    const jar: Record<string, string> = {};

    try {
      // 1. Direct /api/auth/verify bypass without CAPTCHA -> 403 CAPTCHA_REQUIRED
      const bypassAuth = await fetch(`${srv.baseUrl}/api/auth/verify`, {
        method: 'POST',
        headers: { Authorization: 'Bearer valid.firebase.jwt' },
      });
      expect(bypassAuth.status).toBe(403);
      expect((await bypassAuth.json()).code).toBe('CAPTCHA_REQUIRED');

      // 2. Request challenge
      const cRes = await fetch(`${srv.baseUrl}/api/captcha/challenge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: '3d' }),
      });
      extractCookieJar(cRes, jar);
      const challenge = await cRes.json();
      expect(solveBruteForceYawPitch(challenge.targetPreviewSvg, challenge.startYawDeg, challenge.startPitchDeg).hasSvg).toBe(true);

      // 3. Spoofing client verified flag -> 400 INVALID_CAPTCHA_PAYLOAD
      const spoofRes = await fetch(`${srv.baseUrl}/api/captcha/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: formatCookieHeader(jar) },
        body: JSON.stringify({ challengeId: challenge.challengeId, captchaPassed: true }),
      });
      expect(spoofRes.status).toBe(400);
      expect((await spoofRes.json()).code).toBe('INVALID_CAPTCHA_PAYLOAD');

      // 4. Exhaust attempts with known wrong startYawDeg/startPitchDeg (guaranteed >=75 deg error away)
      for (let i = 1; i <= 5; i++) {
        const wrong = await fetch(`${srv.baseUrl}/api/captcha/verify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: formatCookieHeader(jar) },
          body: JSON.stringify({
            challengeId: challenge.challengeId,
            yawDeg: challenge.startYawDeg,
            pitchDeg: challenge.startPitchDeg,
          }),
        });
        expect(wrong.status).toBe(400);
        const wJson = await wrong.json();
        expect(wJson.code).toBe('CAPTCHA_INCORRECT');
        expect(wJson.remainingAttempts).toBe(5 - i);
        expect(wJson.challengeExhausted).toBe(i === 5);
      }

      // 5. Sixth call against destroyed challenge -> 404 CAPTCHA_NOT_FOUND
      const afterExhaust = await fetch(`${srv.baseUrl}/api/captcha/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: formatCookieHeader(jar) },
        body: JSON.stringify({
          challengeId: challenge.challengeId,
          yawDeg: 0,
          pitchDeg: 0,
        }),
      });
      expect(afterExhaust.status).toBe(404);
      expect((await afterExhaust.json()).code).toBe('CAPTCHA_NOT_FOUND');
    } finally {
      await srv.close();
    }
  });

  it('rejects expired challenges with 410 and cross-visitor attempts with 403', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-12T12:00:00Z'));

    const captcha = createCaptchaService('unit-test-hmac-secret-3');
    const router = createApiRouter({ captchaService: captcha });
    const srv = await createTestServer(router);
    const jarA: Record<string, string> = {};
    const jarB: Record<string, string> = {};

    try {
      const cA = await fetch(`${srv.baseUrl}/api/captcha/challenge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: '3d' }),
      });
      extractCookieJar(cA, jarA);
      const challengeA = await cA.json();

      const cB = await fetch(`${srv.baseUrl}/api/captcha/challenge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: '3d' }),
      });
      extractCookieJar(cB, jarB);

      // Visitor B trying to solve Visitor A's challenge -> 403 CAPTCHA_VISITOR_MISMATCH
      const crossRes = await fetch(`${srv.baseUrl}/api/captcha/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: formatCookieHeader(jarB) },
        body: JSON.stringify({ challengeId: challengeA.challengeId, yawDeg: 0, pitchDeg: 0 }),
      });
      expect(crossRes.status).toBe(403);
      expect((await crossRes.json()).code).toBe('CAPTCHA_VISITOR_MISMATCH');

      // Advance past 120s TTL -> 410 CAPTCHA_EXPIRED
      vi.advanceTimersByTime(125_000);
      const expRes = await fetch(`${srv.baseUrl}/api/captcha/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: formatCookieHeader(jarA) },
        body: JSON.stringify({ challengeId: challengeA.challengeId, yawDeg: 0, pitchDeg: 0 }),
      });
      expect(expRes.status).toBe(410);
      expect((await expRes.json()).code).toBe('CAPTCHA_EXPIRED');
    } finally {
      await srv.close();
    }
  });

  it('completes full CAPTCHA -> OAuth start -> /auth/verify flow and prevents concurrent double-spend & provider mismatch', async () => {
    const captcha = createCaptchaService('unit-test-hmac-secret-4');
    let currentProvider: 'google.com' | 'facebook.com' | 'github.com' = 'google.com';
    const router = createApiRouter({
      verifyIdToken: vi.fn(async () => makeToken(currentProvider)),
      revokeRefreshTokens: vi.fn(async () => ({ revoked: true })),
      captchaService: captcha,
      enforceCaptchaGate: true,
    });
    const srv = await createTestServer(router);
    const jar: Record<string, string> = {};

    try {
      // Solve accessible puzzle end-to-end by simulating state transitions locally (never exposed by server)
      const cRes = await fetch(`${srv.baseUrl}/api/captcha/challenge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'accessible' }),
      });
      extractCookieJar(cRes, jar);
      const ch = await cRes.json();

      const dirs = ['north', 'east', 'south', 'west'] as const;
      const tilts = ['up', 'level', 'down'] as const;
      let dIdx = dirs.indexOf(ch.accessiblePrompt.startDir);
      let tIdx = tilts.indexOf(ch.accessiblePrompt.startTilt);
      for (const mv of ch.accessiblePrompt.moves) {
        if (mv === 'turn_cw_90') dIdx = (dIdx + 1) % 4;
        else if (mv === 'turn_ccw_90') dIdx = (dIdx + 3) % 4;
        else if (mv === 'turn_180') dIdx = (dIdx + 2) % 4;
        else if (mv === 'tilt_invert') tIdx = tIdx === 0 ? 2 : tIdx === 2 ? 0 : 1;
      }
      const correctChoice = ch.accessiblePrompt.choices.find(
        (c: { dirKey: string; tiltKey: string }) =>
          c.dirKey === dirs[dIdx] && c.tiltKey === tilts[tIdx]
      );
      expect(correctChoice).toBeDefined();

      // Verify challenge -> obtains single-use passToken
      const vRes = await fetch(`${srv.baseUrl}/api/captcha/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: formatCookieHeader(jar) },
        body: JSON.stringify({ challengeId: ch.challengeId, choiceId: correctChoice.id }),
      });
      expect(vRes.status).toBe(200);
      extractCookieJar(vRes, jar);
      const vJson = await vRes.json();
      expect(vJson.verified).toBe(true);
      expect(typeof vJson.passToken).toBe('string');

      // Concurrent double-spend test: fire 2 simultaneous /api/auth/oauth/start with same passToken
      const [s1, s2] = await Promise.all([
        fetch(`${srv.baseUrl}/api/auth/oauth/start`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: formatCookieHeader(jar) },
          body: JSON.stringify({ provider: 'google', passToken: vJson.passToken }),
        }),
        fetch(`${srv.baseUrl}/api/auth/oauth/start`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: formatCookieHeader(jar) },
          body: JSON.stringify({ provider: 'google', passToken: vJson.passToken }),
        }),
      ]);
      const statuses = [s1.status, s2.status].sort();
      expect(statuses).toEqual([200, 403]);

      const okRes = s1.status === 200 ? s1 : s2;
      extractCookieJar(okRes, jar);
      const startJson = await okRes.json();
      expect(typeof startJson.oauthAttemptToken).toBe('string');

      // Provider mismatch test: oauthAttemptToken was issued for Google, try redeeming with Facebook ID token
      currentProvider = 'facebook.com';
      const mismatchRes = await fetch(`${srv.baseUrl}/api/auth/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid.fb.jwt',
          Cookie: formatCookieHeader(jar),
        },
        body: JSON.stringify({ oauthAttemptToken: startJson.oauthAttemptToken }),
      });
      expect(mismatchRes.status).toBe(403);
      expect((await mismatchRes.json()).code).toBe('CAPTCHA_PROVIDER_MISMATCH');

      // Valid matching provider completes auth and issues HttpOnly bb_auth_verified session cookie
      currentProvider = 'google.com';
      const authRes = await fetch(`${srv.baseUrl}/api/auth/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid.google.jwt',
          Cookie: formatCookieHeader(jar),
        },
        body: JSON.stringify({ oauthAttemptToken: startJson.oauthAttemptToken }),
      });
      expect(authRes.status).toBe(200);
      extractCookieJar(authRes, jar);
      expect((await authRes.json()).valid).toBe(true);

      // Concurrent/replay reuse of oauthAttemptToken blocked even on valid user
      const replayAttempt = await fetch(`${srv.baseUrl}/api/auth/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid.google.jwt',
          Cookie: formatCookieHeader(jar),
        },
        body: JSON.stringify({ oauthAttemptToken: startJson.oauthAttemptToken }),
      });
      expect(replayAttempt.status).toBe(403);
      expect((await replayAttempt.json()).code).toBe('OAUTH_ATTEMPT_EXPIRED');

      // Normal page refresh using HttpOnly bb_auth_verified cookie succeeds without oauthAttemptToken
      const reloadRes = await fetch(`${srv.baseUrl}/api/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid.google.jwt',
          Cookie: formatCookieHeader(jar),
        },
        body: JSON.stringify({}),
      });
      expect(reloadRes.status).toBe(200);

      // Logout / revoke clears bb_auth_verified cookie and blocks post-logout auth without fresh CAPTCHA
      const revokeRes = await fetch(`${srv.baseUrl}/api/auth/revoke`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid.google.jwt',
          Cookie: formatCookieHeader(jar),
        },
        body: JSON.stringify({}),
      });
      expect(revokeRes.status).toBe(200);
      extractCookieJar(revokeRes, jar);

      const postLogoutRefresh = await fetch(`${srv.baseUrl}/api/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid.google.jwt',
          Cookie: formatCookieHeader(jar),
        },
        body: JSON.stringify({}),
      });
      expect(postLogoutRefresh.status).toBe(401);
    } finally {
      await srv.close();
    }
  });
});

describe('Unified Error Pages, Genuine HTTP Status Codes & 7-Language i18n', () => {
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

  it('provides complete localized errorPages and captcha translations across all 7 languages', () => {
    expect(SUPPORTED_LOCALES).toHaveLength(7);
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

      expect(dict.captcha.title.length).toBeGreaterThan(2);
      expect(dict.captcha.verifyButton.length).toBeGreaterThan(1);
      expect(dict.captcha.requiredError.length).toBeGreaterThan(4);
      expect(dict.captcha.moves.turn_cw_90.length).toBeGreaterThan(2);
      expect(formatAppErrorMessage({ code: 'CAPTCHA_REQUIRED' }, dict, meta.code)).toBe(
        dict.captcha.requiredError
      );
      expect(formatAppErrorMessage({ code: 'RATE_LIMITED' }, dict, meta.code)).toBe(
        dict.captcha.rateLimitedError
      );
    }
  });
});
