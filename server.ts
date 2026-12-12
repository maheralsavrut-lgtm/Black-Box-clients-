import express from 'express';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { createApiRouter } from './server/routes';
import { RESERVED_USERNAMES, validateUsername } from './src/services/validation';

dotenv.config();

const EXPLICIT_ERROR_HTTP_CODES = new Set([
  400, 401, 403, 404, 408, 409, 422, 429, 500, 502, 503, 504,
]);

const KNOWN_APP_ROUTES = new Set([
  '/',
  '/dashboard',
  '/settings',
  '/settings/profile',
  '/settings/username',
  '/settings/security',
  '/settings/sessions',
  '/settings/preferences',
  '/privacy-policy',
  '/terms-of-use',
  '/support',
  '/register',
  '/forgot-password',
  '/verify-email',
  '/login',
  '/logout',
]);

export function resolveHtmlRouteStatusCode(pathname: string): number {
  const cleanPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;

  const errorMatch = /^\/error\/(\d{3})$/.exec(cleanPath);
  if (errorMatch) {
    const code = Number(errorMatch[1]);
    return EXPLICIT_ERROR_HTTP_CODES.has(code) ? code : 404;
  }
  if (cleanPath === '/error/offline') return 503;
  if (cleanPath === '/error/unexpected') return 500;

  if (KNOWN_APP_ROUTES.has(cleanPath)) {
    return 200;
  }

  if (
    cleanPath.startsWith('/api') ||
    cleanPath.startsWith('/admin') ||
    cleanPath.startsWith('/assets')
  ) {
    return 404;
  }

  // Single-segment /:username profile routes
  const singleSegment = /^\/([^/]+)$/.exec(cleanPath);
  if (singleSegment) {
    const handle = singleSegment[1];
    if (RESERVED_USERNAMES.has(handle.toLowerCase())) {
      return 404;
    }
    const check = validateUsername(handle);
    if (check.valid) {
      return 200;
    }
  }

  return 404;
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT || 3000);

  const isProduction = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    if (isProduction || req.secure) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    const scriptSrc = isProduction
      ? "script-src 'self' https://challenges.cloudflare.com https://apis.google.com https://accounts.google.com https://www.gstatic.com"
      : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://challenges.cloudflare.com https://apis.google.com https://accounts.google.com https://www.gstatic.com";

    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        scriptSrc,
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: https:",
        "connect-src 'self' https://challenges.cloudflare.com https://*.firebaseapp.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://www.googleapis.com https://accounts.google.com https://graph.facebook.com https://api.github.com",
        "frame-src 'self' https://challenges.cloudflare.com https://*.firebaseapp.com https://accounts.google.com https://www.facebook.com https://github.com",
        "frame-ancestors 'none'",
        "form-action 'self'",
        "object-src 'none'",
        "base-uri 'self'",
      ].join('; ')
    );
    next();
  });

  app.use('/api', express.json({ limit: '32kb' }), createApiRouter());

  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err instanceof SyntaxError && typeof (err as { body?: unknown }).body !== 'undefined') {
        return res.status(400).json({
          code: 'INVALID_JSON',
          message: 'Malformed JSON request body.',
        });
      }
      if (req.path.startsWith('/api')) {
        return res.status(500).json({
          code: 'INTERNAL_ERROR',
          message: 'An unexpected internal error occurred.',
        });
      }
      return next(err);
    }
  );

  if (!isProduction) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
      },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      const url = req.originalUrl;
      const pathname = url.split('?')[0] || '/';
      try {
        const statusCode = resolveHtmlRouteStatusCode(pathname);
        const indexPath = path.resolve(process.cwd(), 'index.html');
        let template = fs.readFileSync(indexPath, 'utf-8');
        template = await vite.transformIndexHtml(url, template);
        res.status(statusCode).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(
      express.static(distPath, {
        maxAge: '1y',
        immutable: true,
        index: false,
      })
    );
    app.get('*', (req, res) => {
      const pathname = req.originalUrl.split('?')[0] || req.path || '/';
      const statusCode = resolveHtmlRouteStatusCode(pathname);
      res.setHeader('Cache-Control', 'no-cache');
      res.status(statusCode).sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`BLACK BOX Accounts listening on http://0.0.0.0:${port}`);
  });
}

if (!process.env.VITEST) {
  startServer().catch((err) => {
    console.error('Failed to start BLACK BOX Accounts server:', err);
    process.exit(1);
  });
}
