import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleApiRequest } from './server/geminiApi.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const parseCliArgs = (argv) => {
  let port = Number(process.env.PORT) || 3000;
  let host = process.env.HOST || '0.0.0.0';

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--port' && argv[i + 1]) {
      const parsed = Number(argv[++i]);
      if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) {
        port = parsed;
      }
    } else if (arg.startsWith('--port=')) {
      const parsed = Number(arg.slice('--port='.length));
      if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) {
        port = parsed;
      }
    } else if (arg === '--host' && argv[i + 1]) {
      host = argv[++i];
    } else if (arg.startsWith('--host=')) {
      host = arg.slice('--host='.length);
    }
  }

  return { port, host };
};

const serveStaticProduction = async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, HEAD');
    res.end('Method Not Allowed');
    return;
  }

  const rawPathname = (req.url || '/').split('?')[0];
  let decodedPathname;
  try {
    decodedPathname = decodeURIComponent(rawPathname);
  } catch {
    res.statusCode = 400;
    res.end('Bad Request');
    return;
  }

  const normalizedRelative = decodedPathname === '/' ? 'index.html' : decodedPathname.replace(/^\/+/, '');
  const candidatePath = path.resolve(distDir, normalizedRelative);

  if (candidatePath !== distDir && !candidatePath.startsWith(distDir + path.sep)) {
    res.statusCode = 403;
    res.end('Forbidden');
    return;
  }

  let filePath = candidatePath;
  try {
    const stat = await fs.stat(filePath);
    if (stat.isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }
  } catch {
    // SPA fallback to dist/index.html for client-side routes
    filePath = path.join(distDir, 'index.html');
  }

  try {
    const content = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
    if (ext === '.html') {
      res.setHeader('Cache-Control', 'no-cache');
    } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    }
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    res.end(content);
  } catch (err) {
    console.error('[server] Failed to serve static file:', err);
    res.statusCode = 500;
    res.end('Internal Server Error');
  }
};

const startServer = async () => {
  process.env.RETRATO_CUSTOM_SERVER = '1';
  const isProduction = process.env.NODE_ENV === 'production';
  const { port, host } = parseCliArgs(process.argv.slice(2));

  let viteServer = null;
  if (!isProduction) {
    const { createServer } = await import('vite');
    viteServer = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
  }

  const server = http.createServer(async (req, res) => {
    try {
      const handled = await handleApiRequest(req, res);
      if (handled) return;

      if (viteServer) {
        viteServer.middlewares(req, res, (err) => {
          if (err) {
            viteServer.ssrFixStacktrace(err);
            console.error('[server] Vite middleware error:', err);
            if (!res.writableEnded) {
              res.statusCode = 500;
              res.end('Internal Server Error');
            }
          }
        });
      } else {
        await serveStaticProduction(req, res);
      }
    } catch (err) {
      console.error('[server] Unhandled request error:', err);
      if (!res.writableEnded) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: 'Error interno del servidor.' }));
      }
    }
  });

  server.listen(port, host, () => {
    console.log(`[server] Listening on http://${host}:${port} (${isProduction ? 'production' : 'development'})`);
  });
};

startServer().catch((err) => {
  console.error('[server] Failed to start:', err);
  process.exit(1);
});
