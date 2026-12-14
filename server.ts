import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { handleExtractLicensePayload } from './shared/licenseOcr';
import { handleExtractTicketPayload } from './shared/ticketOcr';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const BLOCKED_EXACT_OR_PREFIX =
  /^\/(?:package(?:-lock)?\.json|bun\.lock|tsconfig(?:\.[^.]+)?\.json|vite\.config\..+|eslint\.config\..+|server\.(?:ts|js)|worker\.ts|wrangler\.(?:toml|jsonc?)|firebase-applet-config\.json|firebase-blueprint\.json|firestore\.rules|security_spec\.md|metadata\.json|walkthrough\.md|README\.md|dev-dist\/.*|skills\/.*|functions\/.*|shared\/.*)$/i;

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers across all responses (keeps iframe preview + Google Auth popups working)
  app.use((req: Request, res: Response, next: express.NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader('X-Download-Options', 'noopen');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    if (IS_PRODUCTION || req.secure) {
      res.setHeader(
        'Strict-Transport-Security',
        'max-age=31536000; includeSubDomains'
      );
    }

    const hasPrivateQuery = Boolean(
      req.query.join ||
        req.query.preview ||
        req.query.mode ||
        req.query.oobCode ||
        req.query.apiKey ||
        req.query.continueUrl
    );
    const isPublicAssetOrRobot =
      req.path === '/robots.txt' ||
      req.path === '/sitemap.xml' ||
      req.path === '/manifest.webmanifest' ||
      req.path === '/sw.js' ||
      req.path === '/sw-notifications.js' ||
      /\.(?:css|js|mjs|png|jpe?g|webp|svg|ico|woff2?|json)$/i.test(req.path);
    const cleanPath = req.path.replace(/\/+$/, '') || '/';
    const isPublicIndexablePage =
      (cleanPath === '/' ||
        cleanPath === '/index.html' ||
        cleanPath === '/about-developer' ||
        cleanPath === '/about') &&
      !hasPrivateQuery;

    if (req.path.startsWith('/api') || (!isPublicIndexablePage && !isPublicAssetOrRobot)) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    }

    res.setHeader(
      'Permissions-Policy',
      'camera=(self), microphone=(), geolocation=(), interest-cohort=()'
    );
    next();
  });

  // Block direct access to source maps, dotfiles, server files, configs, and raw source docs
  app.use((req: Request, res: Response, next: express.NextFunction) => {
    let decodedPath = '';
    try {
      decodedPath = decodeURIComponent(req.path);
    } catch {
      res.status(400).send('Bad Request');
      return;
    }

    const rawNormalized = path.posix.normalize(decodedPath.replace(/\/+/g, '/'));
    const normalized =
      rawNormalized.length > 1 ? rawNormalized.replace(/\/+$/, '') : rawNormalized;

    const fetchDest = String(req.headers['sec-fetch-dest'] || '').toLowerCase();
    const isViteDevViteCache =
      !IS_PRODUCTION && /^\/node_modules\/\.vite\//i.test(normalized);
    const isViteDevFirebaseImport =
      !IS_PRODUCTION &&
      normalized.toLowerCase() === '/firebase-applet-config.json' &&
      Object.prototype.hasOwnProperty.call(req.query, 'import') &&
      fetchDest !== 'document';

    // Block dotfiles (.env, .git, .aistudio, etc.) except .well-known and Vite's dev dependency cache
    if (
      !isViteDevViteCache &&
      /(?:^|\/)\.(?!well-known(?:\/|$))/i.test(normalized)
    ) {
      res.status(404).send('Not Found');
      return;
    }

    // Never serve source maps or project configs/rules/specs directly
    if (
      /\.map$/i.test(normalized) ||
      (!isViteDevFirebaseImport && BLOCKED_EXACT_OR_PREFIX.test(normalized))
    ) {
      res.status(404).send('Not Found');
      return;
    }

    if (IS_PRODUCTION) {
      if (
        /^\/(?:src|node_modules)\//i.test(normalized) ||
        /\.(?:tsx?|jsx|rules|md|ya?ml|lock)$/i.test(normalized)
      ) {
        res.status(404).send('Not Found');
        return;
      }
    } else {
      // In dev preview, block direct browser tab navigation to raw source modules
      if (
        fetchDest === 'document' &&
        (/^\/src\//i.test(normalized) ||
          /\.(?:tsx?|jsx?|rules|md)$/i.test(normalized))
      ) {
        res.status(403).send('Access Denied');
        return;
      }
    }

    next();
  });

  app.use(express.json({ limit: '24mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true });
  });

  app.options('/api/health', (_req: Request, res: Response) => {
    res.setHeader('Allow', 'GET, HEAD, OPTIONS');
    res.setHeader('Cache-Control', 'no-store');
    res.status(204).end();
  });

  app.all('/api/health', (_req: Request, res: Response) => {
    res.setHeader('Allow', 'GET, HEAD, OPTIONS');
    res.setHeader('Cache-Control', 'no-store');
    res.status(405).json({
      error: 'طريقة الطلب غير مدعومة، استخدم GET لفحص الحالة.',
    });
  });

  app.post('/api/extract-license', async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const result = await handleExtractLicensePayload({
      body: req.body,
      apiKey: process.env.GEMINI_API_KEY,
      clientIp,
    });
    res.setHeader('Cache-Control', 'no-store');
    if (result.headers) {
      for (const [k, v] of Object.entries(result.headers)) {
        res.setHeader(k, v);
      }
    }
    res.status(result.status).json(result.body);
  });

  app.options('/api/extract-license', (_req: Request, res: Response) => {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.setHeader('Cache-Control', 'no-store');
    res.status(204).end();
  });

  app.all('/api/extract-license', (_req: Request, res: Response) => {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.setHeader('Cache-Control', 'no-store');
    res.status(405).json({
      error: 'طريقة الطلب غير مدعومة، استخدم POST لقراءة الرخصة.',
    });
  });

  app.post('/api/extract-ticket', async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const result = await handleExtractTicketPayload({
      body: req.body,
      apiKey: process.env.GEMINI_API_KEY,
      clientIp,
    });
    res.setHeader('Cache-Control', 'no-store');
    if (result.headers) {
      for (const [k, v] of Object.entries(result.headers)) {
        res.setHeader(k, v);
      }
    }
    res.status(result.status).json(result.body);
  });

  app.options('/api/extract-ticket', (_req: Request, res: Response) => {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.setHeader('Cache-Control', 'no-store');
    res.status(204).end();
  });

  app.all('/api/extract-ticket', (_req: Request, res: Response) => {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.setHeader('Cache-Control', 'no-store');
    res.status(405).json({
      error: 'طريقة الطلب غير مدعومة، استخدم POST لقراءة ورقة الميزان.',
    });
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(404).json({ error: 'نقطة النهاية غير موجودة.' });
  });

  // Always return JSON for oversized request payloads on /api/*
  app.use(
    (
      err: unknown,
      req: Request,
      res: Response,
      next: express.NextFunction
    ) => {
      if (
        req.path.startsWith('/api/') &&
        err &&
        typeof err === 'object' &&
        'type' in err &&
        (err as { type?: unknown }).type === 'entity.too.large'
      ) {
        res.status(413).json({
          error: 'حجم الصورة كبير جداً. يرجى اختيار صورة أصغر أو ضغطها.',
        });
        return;
      }
      next(err);
    }
  );

  if (!IS_PRODUCTION) {
    // Serve a clean lightweight notification SW on /sw.js in dev so browsers never receive text/html
    app.get('/sw.js', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.type('application/javascript').send(`
importScripts('/sw-notifications.js');
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      typeof caches !== 'undefined'
        ? caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        : Promise.resolve(),
      self.clients.claim(),
    ])
  );
});
`);
    });

    app.get('/manifest.webmanifest', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      const builtManifestPath = path.resolve(__dirname, 'dist', 'manifest.webmanifest');
      if (fs.existsSync(builtManifestPath)) {
        res.sendFile(builtManifestPath);
        return;
      }
      res.json({
        id: '/',
        name: 'نظام إدارة الحركة والنقل',
        short_name: 'إدارة النقل',
        description:
          'نظام متكامل لإدارة أسطول السيارات وتسجيل النقلات والتوزيع الذكي والتقارير اليومية.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        dir: 'rtl',
        lang: 'ar',
        theme_color: '#0B1220',
        background_color: '#0B1220',
        icons: [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: '/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      });
    });

    // HMR is disabled in the preview container; provide Vite's CSS/hot-context helpers without opening any WebSocket.
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
let lastInsertedStyle;
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
  }
  sheetsMap.delete(id);
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        dotfiles: 'deny',
        etag: false,
        index: false,
        setHeaders(res, filePath) {
          const base = path.basename(filePath);
          if (
            filePath.endsWith('.html') ||
            base === 'sw.js' ||
            base === 'sw-notifications.js' ||
            base === 'manifest.webmanifest'
          ) {
            res.setHeader(
              'Cache-Control',
              'no-store, no-cache, must-revalidate, private'
            );
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader(
              'Cache-Control',
              'public, max-age=31536000, immutable'
            );
          }
        },
      })
    );
    app.use((req: Request, res: Response, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.setHeader(
          'Cache-Control',
          'no-store, no-cache, must-revalidate, private'
        );
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void createApp();
