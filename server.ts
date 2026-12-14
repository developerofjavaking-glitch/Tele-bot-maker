import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { app, getBaseUrl } from './server/app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Dev environment requires port 3000
const PORT = 3000;

function injectSocialMetaUrls(html: string, req: express.Request): string {
  const baseUrl = getBaseUrl(req);
  const ogImageUrl = `${baseUrl}/og-preview.jpg`;
  const pageUrl = `${baseUrl}/`;

  return html
    .replace(/(<meta\s+property="og:image"\s+content=")[^"]*(")/g, `$1${ogImageUrl}$2`)
    .replace(/(<meta\s+property="og:image:secure_url"\s+content=")[^"]*(")/g, `$1${ogImageUrl}$2`)
    .replace(/(<meta\s+name="twitter:image"\s+content=")[^"]*(")/g, `$1${ogImageUrl}$2`)
    .replace(/(<meta\s+property="og:url"\s+content=")[^"]*(")/g, `$1${pageUrl}$2`)
    .replace('</head>', `  <link rel="canonical" href="${pageUrl}" />\n  </head>`);
}

function isHtmlPageRoute(req: express.Request): boolean {
  if (req.method !== 'GET') return false;
  if (req.path === '/') return true;
  if (
    req.path.startsWith('/api') ||
    req.path.startsWith('/@') ||
    req.path.startsWith('/src/') ||
    req.path.startsWith('/node_modules/')
  ) {
    return false;
  }
  return path.extname(req.path) === '';
}

async function setupApp() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.use(async (req, res, next) => {
      if (!isHtmlPageRoute(req)) {
        return next();
      }
      try {
        const template = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(injectSocialMetaUrls(html, req));
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath, { index: false }));
    app.get('*', (req, res) => {
      const template = fs.readFileSync(path.join(distPath, 'index.html'), 'utf-8');
      res.status(200).set({ 'Content-Type': 'text/html' }).end(injectSocialMetaUrls(template, req));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Bot Builder Server listening on http://0.0.0.0:${PORT}`);
  });
}

setupApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

export default app;
