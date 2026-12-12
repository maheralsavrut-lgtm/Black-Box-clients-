import crypto from 'crypto';
import type { Request, Response } from 'express';

export type SocialProvider = 'google' | 'facebook' | 'github';
export type CaptchaMode = '3d' | 'accessible';
export type CaptchaVariant = 'core-cube' | 'faceted-prism' | 'hex-vault';

export interface CaptchaChallengeRecord {
  id: string;
  visitorId: string;
  mode: CaptchaMode;
  variant: CaptchaVariant;
  startYawDeg: number;
  startPitchDeg: number;
  targetYawDeg: number;
  targetPitchDeg: number;
  accessibleCorrectChoiceId?: string;
  attempts: number;
  maxAttempts: number;
  used: boolean;
  createdAt: number;
  expiresAt: number;
}

export interface CaptchaPassRecord {
  tokenId: string;
  visitorId: string;
  used: boolean;
  createdAt: number;
  expiresAt: number;
}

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

export interface AccessibleChoicePublic {
  id: string;
  dirKey: 'north' | 'east' | 'south' | 'west';
  tiltKey: 'up' | 'level' | 'down';
}

export interface PublicCaptchaChallengePayload {
  challengeId: string;
  mode: CaptchaMode;
  variant: CaptchaVariant;
  expiresAt: number;
  ttlSeconds: number;
  maxAttempts: number;
  remainingAttempts: number;
  startYawDeg: number;
  startPitchDeg: number;
  targetPreviewSvg: string | null;
  accessiblePrompt: {
    startDir: 'north' | 'east' | 'south' | 'west';
    startTilt: 'up' | 'level' | 'down';
    moves: Array<'turn_cw_90' | 'turn_ccw_90' | 'turn_180' | 'tilt_invert'>;
    choices: AccessibleChoicePublic[];
  } | null;
}

export const CAPTCHA_VISITOR_COOKIE = 'bb_cap_vid';
export const CAPTCHA_OAUTH_COOKIE = 'bb_oauth_attempt';
export const AUTH_VERIFIED_COOKIE = 'bb_auth_verified';

const CHALLENGE_TTL_MS = 120_000;
const PASS_TTL_MS = 180_000;
const OAUTH_ATTEMPT_TTL_MS = 180_000;
const VERIFIED_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_MAX_ATTEMPTS = 5;
const ACCESSIBLE_MAX_ATTEMPTS = 3;
const MAX_STORE_ENTRIES = 10_000;
const ANGULAR_TOLERANCE_DEG = 24;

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

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Computes forward (Z+) and up (Y+) rotated unit vectors for Euler YXZ (yaw around Y, pitch around X)
 * and measures maximum misalignment angle across both basis axes so gimbal angles match smoothly.
 */
export function computeOrientationErrorDeg(
  yawA: number,
  pitchA: number,
  yawB: number,
  pitchB: number
): number {
  const basisFor = (yawDeg: number, pitchDeg: number) => {
    const cy = Math.cos(degToRad(yawDeg));
    const sy = Math.sin(degToRad(yawDeg));
    const cp = Math.cos(degToRad(pitchDeg));
    const sp = Math.sin(degToRad(pitchDeg));

    // Apply X-rotation (pitch) then Y-rotation (yaw) to forward=(0,0,1) and up=(0,1,0)
    const fwd: [number, number, number] = [sy * cp, -sp, cy * cp];
    const up: [number, number, number] = [sy * sp, cp, cy * sp];
    const right: [number, number, number] = [cy, 0, -sy];
    return { fwd, up, right };
  };

  const dot = (u: [number, number, number], v: [number, number, number]) =>
    Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]));

  const a = basisFor(yawA, pitchA);
  const b = basisFor(yawB, pitchB);

  const errFwd = (Math.acos(dot(a.fwd, b.fwd)) * 180) / Math.PI;
  const errUp = (Math.acos(dot(a.up, b.up)) * 180) / Math.PI;
  const errRight = (Math.acos(dot(a.right, b.right)) * 180) / Math.PI;

  return Math.max(errFwd, errUp, errRight);
}

/**
 * Generates an interactive-free, server-side 3D perspective wireframe + face projection SVG
 * for the target pose without embedding any angles, seeds, or solution metadata in the SVG DOM.
 */
function renderServerTargetWireframeSvg(
  variant: CaptchaVariant,
  yawDeg: number,
  pitchDeg: number
): string {
  const rYaw = degToRad(yawDeg);
  const rPitch = degToRad(pitchDeg);
  const cy = Math.cos(rYaw);
  const sy = Math.sin(rYaw);
  const cp = Math.cos(rPitch);
  const sp = Math.sin(rPitch);

  const project = (x: number, y: number, z: number): { sx: number; sy: number; pz: number } => {
    // Rotate X (pitch), then Y (yaw)
    const y1 = y * cp - z * sp;
    const z1 = y * sp + z * cp;
    const x2 = x * cy + z1 * sy;
    const z2 = -x * sy + z1 * cy;
    const camDist = 3.55;
    const scale = 128 / (camDist - z2);
    return {
      sx: Math.round((90 + x2 * scale) * 10) / 10,
      sy: Math.round((90 - y1 * scale) * 10) / 10,
      pz: z2,
    };
  };

  // Unit cube vertices with subtle variant chamfer silhouette cues
  const pts: Array<[number, number, number]> = [
    [-0.92, -0.92, 0.92], // 0: front bottom-left
    [0.92, -0.92, 0.92], // 1: front bottom-right
    [0.92, 0.92, 0.92], // 2: front top-right
    [-0.92, 0.92, 0.92], // 3: front top-left
    [-0.92, -0.92, -0.92], // 4: back bottom-left
    [0.92, -0.92, -0.92], // 5: back bottom-right
    [0.92, 0.92, -0.92], // 6: back top-right
    [-0.92, 0.92, -0.92], // 7: back top-left
  ];

  const projected = pts.map(([x, y, z]) => project(x, y, z));

  const faces: Array<{ indices: number[]; role: 'core' | 'top' | 'side' }> = [
    { indices: [0, 1, 2, 3], role: 'core' }, // +Z Royal Blue Core Front Face
    { indices: [3, 2, 6, 7], role: 'top' }, // +Y Silver Crown Top Face
    { indices: [1, 5, 6, 2], role: 'side' },
    { indices: [4, 0, 3, 7], role: 'side' },
    { indices: [4, 5, 1, 0], role: 'side' },
    { indices: [5, 4, 7, 6], role: 'side' },
  ];

  const sortedFaces = faces
    .map((f) => {
      const avgZ = f.indices.reduce((acc, idx) => acc + projected[idx].pz, 0) / f.indices.length;
      return { ...f, avgZ };
    })
    .sort((a, b) => a.avgZ - b.avgZ);

  const facePolygons = sortedFaces
    .map((f) => {
      const coords = f.indices.map((idx) => `${projected[idx].sx},${projected[idx].sy}`).join(' ');
      if (f.role === 'core') {
        return `<polygon points="${coords}" fill="rgba(37,99,235,0.42)" stroke="#60A5FA" stroke-width="1.8" stroke-linejoin="round"/>`;
      }
      if (f.role === 'top') {
        return `<polygon points="${coords}" fill="rgba(203,213,225,0.22)" stroke="#E2E8F0" stroke-width="1.3" stroke-linejoin="round"/>`;
      }
      return `<polygon points="${coords}" fill="rgba(17,19,24,0.68)" stroke="rgba(148,163,184,0.45)" stroke-width="1" stroke-linejoin="round"/>`;
    })
    .join('');

  // Royal Blue inner core diamond + Silver top alignment notch
  const coreQuad: Array<[number, number, number]> =
    variant === 'faceted-prism'
      ? [
          [0, 0.52, 0.94],
          [0.52, 0, 0.94],
          [0, -0.52, 0.94],
          [-0.52, 0, 0.94],
        ]
      : variant === 'hex-vault'
      ? [
          [-0.25, 0.45, 0.94],
          [0.25, 0.45, 0.94],
          [0.5, 0, 0.94],
          [0.25, -0.45, 0.94],
          [-0.25, -0.45, 0.94],
          [-0.5, 0, 0.94],
        ]
      : [
          [-0.4, -0.4, 0.94],
          [0.4, -0.4, 0.94],
          [0.4, 0.4, 0.94],
          [-0.4, 0.4, 0.94],
        ];
  const coreCenter = project(0, 0, 0.94);
  const notchCenter = project(0, 0.95, 0.25);

  const coreVisible = coreCenter.pz > -0.15;
  const notchVisible = notchCenter.pz > -0.25;

  const coreGlyph = coreVisible
    ? `<polygon points="${coreQuad
        .map(([x, y, z]) => {
          const p = project(x, y, z);
          return `${p.sx},${p.sy}`;
        })
        .join(' ')}" fill="rgba(59,130,246,0.55)" stroke="#93C5FD" stroke-width="1.4"/>`
    : '';

  const notchGlyph = notchVisible
    ? `<circle cx="${notchCenter.sx}" cy="${notchCenter.sy}" r="4.2" fill="#F8FAFC" stroke="#3B82F6" stroke-width="1.4"/>`
    : '';

  const jitterA = 20 + crypto.randomInt(0, 12);
  const jitterB = 148 + crypto.randomInt(0, 12);

  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180" role="img" aria-hidden="true">',
    '<rect width="180" height="180" rx="12" fill="#0A0B0E"/>',
    `<path d="M${jitterA} 18 L${jitterA} 162 M${jitterB} 18 L${jitterB} 162 M18 ${jitterA} L162 ${jitterA} M18 ${jitterB} L162 ${jitterB}" stroke="rgba(148,163,184,0.08)" stroke-width="1"/>`,
    '<circle cx="90" cy="90" r="66" fill="none" stroke="rgba(59,130,246,0.16)" stroke-dasharray="4 4" stroke-width="1"/>',
    facePolygons,
    coreGlyph,
    notchGlyph,
    '</svg>',
  ].join('');
}

const DIRECTIONS: Array<'north' | 'east' | 'south' | 'west'> = ['north', 'east', 'south', 'west'];
const TILTS: Array<'up' | 'level' | 'down'> = ['up', 'level', 'down'];

function buildAccessiblePuzzle(): {
  prompt: NonNullable<PublicCaptchaChallengePayload['accessiblePrompt']>;
  correctChoiceId: string;
} {
  const startDirIdx = crypto.randomInt(0, 4);
  const startTiltIdx = crypto.randomInt(0, 3);
  const moves: Array<'turn_cw_90' | 'turn_ccw_90' | 'turn_180' | 'tilt_invert'> = [];
  const movePool: Array<'turn_cw_90' | 'turn_ccw_90' | 'turn_180' | 'tilt_invert'> = [
    'turn_cw_90',
    'turn_ccw_90',
    'turn_180',
    'tilt_invert',
  ];

  let dirIdx = startDirIdx;
  let tiltIdx = startTiltIdx;

  // Ensure non-level tilts when tilt_invert is picked or at least 1 tilt inversion is meaningful
  for (let i = 0; i < 3; i++) {
    const move = movePool[crypto.randomInt(0, movePool.length)];
    moves.push(move);
    if (move === 'turn_cw_90') dirIdx = (dirIdx + 1) % 4;
    else if (move === 'turn_ccw_90') dirIdx = (dirIdx + 3) % 4;
    else if (move === 'turn_180') dirIdx = (dirIdx + 2) % 4;
    else if (move === 'tilt_invert') {
      tiltIdx = tiltIdx === 0 ? 2 : tiltIdx === 2 ? 0 : 1;
    }
  }

  const answerDir = DIRECTIONS[dirIdx];
  const answerTilt = TILTS[tiltIdx];

  const allCombos: Array<{ dirKey: 'north' | 'east' | 'south' | 'west'; tiltKey: 'up' | 'level' | 'down' }> = [];
  for (const d of DIRECTIONS) {
    for (const t of TILTS) {
      if (d !== answerDir || t !== answerTilt) {
        allCombos.push({ dirKey: d, tiltKey: t });
      }
    }
  }

  // Fisher-Yates shuffle using crypto.randomInt
  for (let i = allCombos.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [allCombos[i], allCombos[j]] = [allCombos[j], allCombos[i]];
  }

  const distractors = allCombos.slice(0, 5);
  const rawChoices = [{ dirKey: answerDir, tiltKey: answerTilt, isAnswer: true }, ...distractors.map((c) => ({ ...c, isAnswer: false }))];

  for (let i = rawChoices.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [rawChoices[i], rawChoices[j]] = [rawChoices[j], rawChoices[i]];
  }

  let correctChoiceId = '';
  const choices: AccessibleChoicePublic[] = rawChoices.map((c) => {
    const id = `ch_${crypto.randomBytes(6).toString('hex')}`;
    if (c.isAnswer) correctChoiceId = id;
    return { id, dirKey: c.dirKey, tiltKey: c.tiltKey };
  });

  return {
    prompt: {
      startDir: DIRECTIONS[startDirIdx],
      startTilt: TILTS[startTiltIdx],
      moves,
      choices,
    },
    correctChoiceId,
  };
}

export interface SecurityEventEntry {
  eventType: string;
  reason: string;
  timestamp: number;
  ip?: string;
}

export interface CaptchaService {
  ensureVisitorCookie: (req: Request, res: Response) => string;
  readVisitorId: (req: Request) => string | null;
  issueChallenge: (req: Request, res: Response, mode?: CaptchaMode) => PublicCaptchaChallengePayload;
  verifyChallenge: (
    req: Request,
    res: Response,
    body: Record<string, unknown>
  ) => {
    ok: boolean;
    status: number;
    code: string;
    message: string;
    passToken?: string;
    expiresAt?: number;
    remainingAttempts?: number;
    challengeExhausted?: boolean;
  };
  startOAuthAttempt: (
    req: Request,
    res: Response,
    body: Record<string, unknown>
  ) => {
    ok: boolean;
    status: number;
    code: string;
    message: string;
    oauthAttemptToken?: string;
    provider?: SocialProvider;
    expiresAt?: number;
  };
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

export function createCaptchaService(hmacSecret?: string): CaptchaService {
  const secret = hmacSecret || process.env.CAPTCHA_HMAC_SECRET || crypto.randomBytes(32).toString('hex');
  const challenges = new Map<string, CaptchaChallengeRecord>();
  const passes = new Map<string, CaptchaPassRecord>();
  const oauthAttempts = new Map<string, OAuthAttemptRecord>();
  const verifiedSessions = new Map<string, VerifiedSessionRecord>();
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

  const issueChallenge = (
    req: Request,
    res: Response,
    mode: CaptchaMode = '3d'
  ): PublicCaptchaChallengePayload => {
    evictOverflowAndExpired(challenges);
    const visitorId = ensureVisitorCookie(req, res);
    const variants: CaptchaVariant[] = ['core-cube', 'faceted-prism', 'hex-vault'];
    const variant = variants[crypto.randomInt(0, variants.length)];

    const challengeId = `cap_${crypto.randomBytes(16).toString('hex')}`;
    const now = Date.now();
    const expiresAt = now + CHALLENGE_TTL_MS;

    if (mode === 'accessible') {
      const { prompt, correctChoiceId } = buildAccessiblePuzzle();
      challenges.set(challengeId, {
        id: challengeId,
        visitorId,
        mode: 'accessible',
        variant,
        startYawDeg: 0,
        startPitchDeg: 0,
        targetYawDeg: 0,
        targetPitchDeg: 0,
        accessibleCorrectChoiceId: correctChoiceId,
        attempts: 0,
        maxAttempts: ACCESSIBLE_MAX_ATTEMPTS,
        used: false,
        createdAt: now,
        expiresAt,
      });

      return {
        challengeId,
        mode: 'accessible',
        variant,
        expiresAt,
        ttlSeconds: Math.floor(CHALLENGE_TTL_MS / 1000),
        maxAttempts: ACCESSIBLE_MAX_ATTEMPTS,
        remainingAttempts: ACCESSIBLE_MAX_ATTEMPTS,
        startYawDeg: 0,
        startPitchDeg: 0,
        targetPreviewSvg: null,
        accessiblePrompt: prompt,
      };
    }

    // Quantized target orientation: yaw within visible hemisphere (-75°..75°), pitch -45°..45°
    const targetYawChoices = [285, 305, 325, 345, 0, 15, 35, 55, 75];
    const pitchSteps = [-45, -30, -15, 0, 15, 30, 45];
    const targetYawDeg = targetYawChoices[crypto.randomInt(0, targetYawChoices.length)];
    const targetPitchDeg = pitchSteps[crypto.randomInt(0, pitchSteps.length)];

    const startYawPool = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];
    let startYawDeg = startYawPool[crypto.randomInt(0, startYawPool.length)];
    let startPitchDeg = pitchSteps[crypto.randomInt(0, pitchSteps.length)];
    for (let guard = 0; guard < 16; guard++) {
      if (computeOrientationErrorDeg(startYawDeg, startPitchDeg, targetYawDeg, targetPitchDeg) >= 75) {
        break;
      }
      startYawDeg = startYawPool[crypto.randomInt(0, startYawPool.length)];
      startPitchDeg = pitchSteps[crypto.randomInt(0, pitchSteps.length)];
    }

    const targetPreviewSvg = renderServerTargetWireframeSvg(variant, targetYawDeg, targetPitchDeg);

    challenges.set(challengeId, {
      id: challengeId,
      visitorId,
      mode: '3d',
      variant,
      startYawDeg,
      startPitchDeg,
      targetYawDeg,
      targetPitchDeg,
      attempts: 0,
      maxAttempts: DEFAULT_MAX_ATTEMPTS,
      used: false,
      createdAt: now,
      expiresAt,
    });

    return {
      challengeId,
      mode: '3d',
      variant,
      expiresAt,
      ttlSeconds: Math.floor(CHALLENGE_TTL_MS / 1000),
      maxAttempts: DEFAULT_MAX_ATTEMPTS,
      remainingAttempts: DEFAULT_MAX_ATTEMPTS,
      startYawDeg,
      startPitchDeg,
      targetPreviewSvg,
      accessiblePrompt: null,
    };
  };

  const verifyChallenge = (
    req: Request,
    res: Response,
    body: Record<string, unknown>
  ): {
    ok: boolean;
    status: number;
    code: string;
    message: string;
    passToken?: string;
    expiresAt?: number;
    remainingAttempts?: number;
    challengeExhausted?: boolean;
  } => {
    // Reject explicit client-side bypass fields
    if ('captchaPassed' in body || 'verified' in body || 'bypass' in body) {
      recordSecurityEvent('CAPTCHA_REJECTED', 'CLIENT_BYPASS_FIELD_ATTEMPT', req.ip);
      return {
        ok: false,
        status: 400,
        code: 'INVALID_CAPTCHA_PAYLOAD',
        message: 'Invalid verification payload.',
      };
    }

    const visitorId = readVisitorId(req);
    if (!visitorId) {
      recordSecurityEvent('CAPTCHA_REJECTED', 'MISSING_VISITOR_COOKIE', req.ip);
      return {
        ok: false,
        status: 403,
        code: 'CAPTCHA_VISITOR_INVALID',
        message: 'Verification session cookie missing or expired. Request a new challenge.',
      };
    }

    const challengeId = typeof body.challengeId === 'string' ? body.challengeId.trim() : '';
    if (!challengeId || challengeId.length > 80) {
      return {
        ok: false,
        status: 400,
        code: 'CAPTCHA_CHALLENGE_MISSING',
        message: 'Missing challenge identifier.',
      };
    }

    const record = challenges.get(challengeId);
    if (!record) {
      recordSecurityEvent('CAPTCHA_REJECTED', 'CHALLENGE_NOT_FOUND', req.ip);
      return {
        ok: false,
        status: 404,
        code: 'CAPTCHA_NOT_FOUND',
        message: 'Verification challenge not found or already closed.',
      };
    }

    if (record.visitorId !== visitorId) {
      recordSecurityEvent('CAPTCHA_REJECTED', 'VISITOR_MISMATCH', req.ip);
      return {
        ok: false,
        status: 403,
        code: 'CAPTCHA_VISITOR_MISMATCH',
        message: 'Challenge does not belong to this browser session.',
      };
    }

    if (record.used) {
      recordSecurityEvent('CAPTCHA_REJECTED', 'CHALLENGE_REPLAY', req.ip);
      return {
        ok: false,
        status: 409,
        code: 'CAPTCHA_ALREADY_USED',
        message: 'This challenge has already been redeemed.',
      };
    }

    const now = Date.now();
    if (now > record.expiresAt) {
      challenges.delete(challengeId);
      recordSecurityEvent('CAPTCHA_REJECTED', 'CHALLENGE_EXPIRED', req.ip);
      return {
        ok: false,
        status: 410,
        code: 'CAPTCHA_EXPIRED',
        message: 'Verification challenge expired. Request a new challenge.',
      };
    }

    if (record.attempts >= record.maxAttempts) {
      challenges.delete(challengeId);
      recordSecurityEvent('CAPTCHA_REJECTED', 'ATTEMPTS_EXCEEDED', req.ip);
      return {
        ok: false,
        status: 429,
        code: 'CAPTCHA_ATTEMPTS_EXCEEDED',
        message: 'Maximum verification attempts reached. Request a new challenge.',
        remainingAttempts: 0,
        challengeExhausted: true,
      };
    }

    record.attempts += 1;
    const remainingAttempts = Math.max(0, record.maxAttempts - record.attempts);

    let matched = false;
    if (record.mode === 'accessible') {
      const choiceId = typeof body.choiceId === 'string' ? body.choiceId.trim() : '';
      if (!choiceId) {
        if (remainingAttempts === 0) challenges.delete(challengeId);
        return {
          ok: false,
          status: 400,
          code: 'CAPTCHA_INCORRECT',
          message: 'Select a valid answer.',
          remainingAttempts,
          challengeExhausted: remainingAttempts === 0,
        };
      }
      const a = Buffer.from(choiceId);
      const b = Buffer.from(record.accessibleCorrectChoiceId || '');
      matched = a.length === b.length && b.length > 0 && crypto.timingSafeEqual(a, b);
    } else {
      const yawDeg = Number(body.yawDeg);
      const pitchDeg = Number(body.pitchDeg);
      if (
        !Number.isFinite(yawDeg) ||
        !Number.isFinite(pitchDeg) ||
        Math.abs(yawDeg) > 3600 ||
        Math.abs(pitchDeg) > 180
      ) {
        if (remainingAttempts === 0) challenges.delete(challengeId);
        return {
          ok: false,
          status: 400,
          code: 'INVALID_CAPTCHA_COORDINATES',
          message: 'Invalid orientation coordinates.',
          remainingAttempts,
          challengeExhausted: remainingAttempts === 0,
        };
      }
      const errDeg = computeOrientationErrorDeg(yawDeg, pitchDeg, record.targetYawDeg, record.targetPitchDeg);
      matched = errDeg <= ANGULAR_TOLERANCE_DEG;
    }

    if (!matched) {
      recordSecurityEvent('CAPTCHA_REJECTED', 'INCORRECT_ANSWER', req.ip);
      if (remainingAttempts === 0) {
        challenges.delete(challengeId);
      }
      return {
        ok: false,
        status: 400,
        code: 'CAPTCHA_INCORRECT',
        message:
          remainingAttempts === 0
            ? 'Maximum attempts reached. Request a new challenge.'
            : 'Orientation did not match the target model.',
        remainingAttempts,
        challengeExhausted: remainingAttempts === 0,
      };
    }

    // Consume challenge atomically and issue single-use pass token
    record.used = true;
    challenges.delete(challengeId);

    evictOverflowAndExpired(passes);
    const tokenId = `cpass_${crypto.randomBytes(24).toString('hex')}`;
    const passExpiresAt = now + PASS_TTL_MS;
    passes.set(tokenId, {
      tokenId,
      visitorId,
      used: false,
      createdAt: now,
      expiresAt: passExpiresAt,
    });

    const passToken = signValue(tokenId);
    // Re-affirm visitor cookie max age cleanly
    appendSetCookie(
      res,
      serializeCookie(CAPTCHA_VISITOR_COOKIE, signValue(visitorId), {
        maxAgeSec: 86400,
        secure: isHttpsRequest(req),
        httpOnly: true,
        sameSite: 'Lax',
      })
    );

    return {
      ok: true,
      status: 200,
      code: 'CAPTCHA_VERIFIED',
      message: 'Human verification complete.',
      passToken,
      expiresAt: passExpiresAt,
    };
  };

  const startOAuthAttempt = (
    req: Request,
    res: Response,
    body: Record<string, unknown>
  ): {
    ok: boolean;
    status: number;
    code: string;
    message: string;
    oauthAttemptToken?: string;
    provider?: SocialProvider;
    expiresAt?: number;
  } => {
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
      recordSecurityEvent('OAUTH_START_BLOCKED', 'MISSING_VISITOR_COOKIE', req.ip);
      return {
        ok: false,
        status: 403,
        code: 'CAPTCHA_REQUIRED',
        message: 'Complete human verification before starting sign-in.',
      };
    }

    const rawPassToken = typeof body.passToken === 'string' ? body.passToken.trim() : '';
    const tokenId = verifySignedValue(rawPassToken);
    if (!tokenId) {
      recordSecurityEvent('OAUTH_START_BLOCKED', 'INVALID_PASS_SIGNATURE', req.ip);
      return {
        ok: false,
        status: 403,
        code: 'CAPTCHA_REQUIRED',
        message: 'Valid human verification pass is required.',
      };
    }

    const pass = passes.get(tokenId);
    if (!pass) {
      recordSecurityEvent('OAUTH_START_BLOCKED', 'PASS_NOT_FOUND_OR_CONSUMED', req.ip);
      return {
        ok: false,
        status: 403,
        code: 'CAPTCHA_PASS_INVALID',
        message: 'Verification pass has expired or already been used.',
      };
    }

    if (pass.used) {
      passes.delete(tokenId);
      recordSecurityEvent('OAUTH_START_BLOCKED', 'PASS_REPLAY', req.ip);
      return {
        ok: false,
        status: 403,
        code: 'CAPTCHA_PASS_USED',
        message: 'Verification pass can only be used once.',
      };
    }

    if (pass.visitorId !== visitorId) {
      recordSecurityEvent('OAUTH_START_BLOCKED', 'PASS_VISITOR_MISMATCH', req.ip);
      return {
        ok: false,
        status: 403,
        code: 'CAPTCHA_VISITOR_MISMATCH',
        message: 'Verification pass does not match this browser session.',
      };
    }

    const now = Date.now();
    if (now > pass.expiresAt) {
      passes.delete(tokenId);
      recordSecurityEvent('OAUTH_START_BLOCKED', 'PASS_EXPIRED', req.ip);
      return {
        ok: false,
        status: 403,
        code: 'CAPTCHA_PASS_EXPIRED',
        message: 'Verification pass expired. Complete CAPTCHA again.',
      };
    }

    // Consume pass synchronously so concurrent/replay calls immediately fail
    pass.used = true;
    passes.delete(tokenId);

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
    appendSetCookie(
      res,
      serializeCookie(CAPTCHA_OAUTH_COOKIE, signedAttempt, {
        maxAgeSec: Math.floor(OAUTH_ATTEMPT_TTL_MS / 1000),
        secure: isHttpsRequest(req),
        httpOnly: true,
        sameSite: 'Lax',
      })
    );

    return {
      ok: true,
      status: 200,
      code: 'OAUTH_ATTEMPT_READY',
      message: 'OAuth flow authorized.',
      oauthAttemptToken: signedAttempt,
      provider,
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
          message: 'Invalid OAuth verification token. Solve CAPTCHA again.',
        };
      }

      const attempt = oauthAttempts.get(attemptId);
      if (!attempt) {
        recordSecurityEvent('AUTH_GATE_BLOCKED', 'OAUTH_ATTEMPT_NOT_FOUND', req.ip);
        return {
          ok: false,
          status: 403,
          code: 'OAUTH_ATTEMPT_EXPIRED',
          message: 'Your CAPTCHA verification expired during sign-in. Please verify again.',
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
          message: 'Your CAPTCHA verification expired during sign-in. Please verify again.',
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
    // for this exact Firebase uid and auth_time (i.e. normal page refresh while logged in)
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
    issueChallenge,
    verifyChallenge,
    startOAuthAttempt,
    verifyOrConsumeAuthBinding,
    hasActiveVerifiedSession,
    clearAuthCookiesForVisitor,
    getGateStatus,
    getRecentSecurityEvents: () => [...securityEvents],
  };
}
