import type { NextFunction, Request, Response } from 'express';
import { extractClientIp } from './uaParser';

interface RateBucket {
  count: number;
  resetAt: number;
}

export interface RateLimiter {
  check: (key: string) => { allowed: boolean; remaining: number; resetAt: number };
}

export interface RateLimiterOptions {
  windowMs: number;
  max: number;
  maxBuckets?: number;
}

export function createRateLimiter(options: RateLimiterOptions): RateLimiter {
  const buckets = new Map<string, RateBucket>();
  const maxBuckets = options.maxBuckets ?? 5000;
  let lastSweepAt = Date.now();

  const sweepExpired = (now: number, force = false) => {
    if (!force && now - lastSweepAt < options.windowMs) return;
    lastSweepAt = now;
    for (const [k, b] of buckets.entries()) {
      if (b.resetAt <= now) {
        buckets.delete(k);
      }
    }
  };

  return {
    check(key: string) {
      const now = Date.now();
      sweepExpired(now);

      let bucket = buckets.get(key);
      if (!bucket || bucket.resetAt <= now) {
        if (!bucket && buckets.size >= maxBuckets) {
          sweepExpired(now, true);
          while (buckets.size >= maxBuckets) {
            const oldestKey = buckets.keys().next().value;
            if (!oldestKey) break;
            buckets.delete(oldestKey);
          }
        }
        bucket = { count: 0, resetAt: now + options.windowMs };
        buckets.set(key, bucket);
      }

      bucket.count += 1;
      const allowed = bucket.count <= options.max;
      const remaining = Math.max(0, options.max - bucket.count);
      return { allowed, remaining, resetAt: bucket.resetAt };
    },
  };
}

export const authRateLimiter = createRateLimiter({ windowMs: 60_000, max: 60 });
export const apiRateLimiter = createRateLimiter({ windowMs: 60_000, max: 180 });
export const captchaChallengeRateLimiter = createRateLimiter({ windowMs: 60_000, max: 20 });
export const captchaVerifyRateLimiter = createRateLimiter({ windowMs: 60_000, max: 30 });

export function rateLimitMiddleware(limiter: RateLimiter) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = extractClientIp(req);
    const result = limiter.check(ip);
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));
    if (!result.allowed) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000))));
      return res.status(429).json({
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please wait a moment before retrying.',
      });
    }
    return next();
  };
}

export function extractFirebaseBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token && token.length <= 8192) {
      return token;
    }
  }
  return null;
}

export function verifyAllowedApiOrigin(req: Request): { valid: boolean; reason?: string } {
  const originHeader = req.headers.origin;
  if (originHeader === undefined) {
    return { valid: true };
  }
  if (typeof originHeader !== 'string' || !originHeader || originHeader === 'null') {
    return { valid: false, reason: 'INVALID_ORIGIN' };
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(originHeader);
  } catch {
    return { valid: false, reason: 'INVALID_ORIGIN' };
  }

  if (parsedOrigin.protocol !== 'https:' && parsedOrigin.protocol !== 'http:') {
    return { valid: false, reason: 'INVALID_ORIGIN' };
  }

  const allowedHosts = new Set<string>();
  const hostHeader = (req.headers['x-forwarded-host'] || req.headers.host || '') as string;
  if (hostHeader) {
    const primaryHost = String(hostHeader).split(',')[0].trim().toLowerCase();
    if (primaryHost) allowedHosts.add(primaryHost);
  }

  const appUrl = process.env.APP_URL;
  if (appUrl) {
    try {
      allowedHosts.add(new URL(appUrl).host.toLowerCase());
    } catch {
      // ignore invalid APP_URL env
    }
  }

  if (allowedHosts.size > 0 && !allowedHosts.has(parsedOrigin.host.toLowerCase())) {
    return { valid: false, reason: 'ORIGIN_MISMATCH' };
  }

  return { valid: true };
}

export const verifyOriginForMutation = verifyAllowedApiOrigin;

export interface RevocationRegistry {
  recordUserRevocation: (uid: string, revokedAtSec: number) => void;
  isUserTokenRevoked: (uid: string, tokenIssuedAtSec: number) => boolean;
}

export function createRevocationRegistry(maxEntries = 10_000): RevocationRegistry {
  const revokedAtByUid = new Map<string, number>();

  return {
    recordUserRevocation(uid: string, revokedAtSec: number) {
      if (!uid) return;
      const safeSec = Number.isFinite(revokedAtSec)
        ? revokedAtSec
        : Math.floor(Date.now() / 1000);
      if (!revokedAtByUid.has(uid) && revokedAtByUid.size >= maxEntries) {
        const oldest = revokedAtByUid.keys().next().value;
        if (oldest) revokedAtByUid.delete(oldest);
      }
      const existing = revokedAtByUid.get(uid) ?? 0;
      revokedAtByUid.set(uid, Math.max(existing, safeSec));
    },
    isUserTokenRevoked(uid: string, tokenIssuedAtSec: number) {
      const revokedAt = revokedAtByUid.get(uid);
      if (revokedAt === undefined) return false;
      return tokenIssuedAtSec <= revokedAt;
    },
  };
}

export const revocationRegistry = createRevocationRegistry();

const SENSITIVE_KEY_RE = /(token|secret|password|authorization|code_verifier|refresh|idToken)/i;

export function sanitizeAuditDetails(details: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!details || typeof details !== 'object') return {};
  const cleaned: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(details)) {
    if (SENSITIVE_KEY_RE.test(key)) {
      cleaned[key] = '[REDACTED]';
      continue;
    }
    if (typeof val === 'string') {
      cleaned[key] = val.slice(0, 240);
    } else if (typeof val === 'number' || typeof val === 'boolean' || val === null) {
      cleaned[key] = val;
    } else if (Array.isArray(val)) {
      cleaned[key] = val.slice(0, 20).map((item) =>
        typeof item === 'string' ? item.slice(0, 120) : item
      );
    } else {
      cleaned[key] = String(val).slice(0, 240);
    }
  }
  return cleaned;
}

export function sanitizeAvatarUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 1024) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}
