#!/usr/bin/env node
/**
 * serve.mjs — 本地预览（dist + Pages Functions 模拟）
 *   node scripts/serve.mjs [port]
 * 让 /checkout /order/<no> /products/<sku> /api/* 都跟线上行为一致，方便本地自检与 e2e。
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.argv[2] || 8788);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
};

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://connect.facebook.net",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self' data: https:",
  "connect-src 'self' https://annangourmet.makeup wss://annangourmet.makeup https://connect.facebook.net https://www.facebook.com",
  "frame-src 'self' https://annangourmet.makeup",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

function send(res, status, body, headers = {}) {
  const h = Object.assign({
    'Content-Security-Policy': CSP,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'payment=(self), clipboard-write=(self)',
  }, headers);
  res.writeHead(status, h);
  res.end(body);
}

function serveFile(res, file, status = 200) {
  const ext = path.extname(file).toLowerCase();
  const buf = fs.readFileSync(file);
  send(res, status, buf, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
}

/* 把一个 文件路径 变成 dist 里的安全路径 */
function distPath(p) {
  const clean = decodeURIComponent(p.split('?')[0]);
  const full = path.join(DIST, clean);
  if (!full.startsWith(DIST)) return null;
  return full;
}

/* 复用 functions/*（Node 22 已有 Request/Response/fetch） */
const fnCache = new Map();
async function loadFn(rel) {
  if (fnCache.has(rel)) return fnCache.get(rel);
  const file = path.join(ROOT, 'functions', rel);
  if (!fs.existsSync(file)) return null;
  const mod = await import(pathToFileURL(file).href + '?t=' + Date.now());
  fnCache.set(rel, mod);
  return mod;
}

function makeEnv(origin) {
  return {
    ASSETS: {
      fetch: async (u) => {
        const url = new URL(String(u));
        let f = path.join(DIST, decodeURIComponent(url.pathname));
        if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
        if (!fs.existsSync(f)) return new Response('not found', { status: 404 });
        const ext = path.extname(f).toLowerCase();
        return new Response(fs.readFileSync(f), { status: 200, headers: { 'Content-Type': MIME[ext] || 'text/plain' } });
      },
    },
  };
}

function toRequest(req, origin) {
  const url = origin + req.url;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (v) headers.set(k, Array.isArray(v) ? v.join(',') : v);
  const method = req.method || 'GET';
  const init = { method, headers };
  if (method !== 'GET' && method !== 'HEAD') {
    init.body = req;
    init.duplex = 'half';
  }
  return new Request(url, init);
}

async function toResponse(res, resp) {
  const headers = {};
  resp.headers.forEach((v, k) => { headers[k] = v; });
  if (!headers['content-security-policy']) headers['Content-Security-Policy'] = CSP;
  const buf = Buffer.from(await resp.arrayBuffer());
  res.writeHead(resp.status, headers);
  res.end(buf);
}

const server = http.createServer(async (req, res) => {
  const origin = 'http://' + (req.headers.host || '127.0.0.1:' + PORT);
  const pathname = decodeURIComponent((req.url || '/').split('?')[0]);
  const search = (req.url || '').includes('?') ? '?' + req.url.split('?').slice(1).join('?') : '';

  try {
    /* ---- API（Functions 模拟）---- */
    if (pathname.startsWith('/api/')) {
      let rel = pathname.replace(/^\//, '') + '.js';
      let mod = await loadFn(rel);
      if (!mod && pathname.endsWith('/')) { rel = pathname.replace(/^\//, '').replace(/\/$/, '') + '.js'; mod = await loadFn(rel); }
      if (mod) {
        const context = { request: toRequest(req, origin), env: makeEnv(origin), params: {}, next: async () => new Response('{}') };
        const handler = mod['onRequest' + (req.method || 'GET').charAt(0) + (req.method || 'GET').slice(1).toLowerCase()] || mod.onRequest;
        const out = await handler(context);
        return await toResponse(res, out);
      }
      return send(res, 404, '{"ok":false}', { 'Content-Type': 'application/json' });
    }

    /* ---- /products/*、/order/*（函数）---- */
    if (pathname.startsWith('/products') || pathname.startsWith('/order')) {
      const rel = pathname.startsWith('/products') ? 'products/[[path]].js' : 'order/[[path]].js';
      const mod = await loadFn(rel);
      if (mod) {
        const context = { request: toRequest(req, origin), env: makeEnv(origin), params: { path: pathname.split('/').filter(Boolean).slice(1) } };
        const out = await mod.onRequest(context);
        return await toResponse(res, out);
      }
    }

    /* ---- 静态 ---- */
    let f = distPath(pathname);
    if (!f) return send(res, 403, 'forbidden');

    if (pathname === '/checkout' || pathname === '/checkout/') {
      return serveFile(res, path.join(DIST, 'checkout.html'));
    }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) {
      const idx = path.join(f, 'index.html');
      if (fs.existsSync(idx)) return serveFile(res, idx);
    }
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return serveFile(res, f);

    /* /category/<slug> 无目录时兜底 */
    if (pathname.startsWith('/category/') || ['/best', '/new', '/deals'].includes(pathname)) {
      return serveFile(res, path.join(DIST, 'category.html'));
    }
    /* 干净 URL：/foo → foo.html */
    if (fs.existsSync(f + '.html')) return serveFile(res, f + '.html');
    if (fs.existsSync(path.join(f, 'index.html'))) return serveFile(res, path.join(f, 'index.html'));

    return serveFile(res, path.join(DIST, '404.html'), 404);
  } catch (e) {
    console.error('[serve]', e);
    send(res, 500, 'Internal Error: ' + (e.message || e), { 'Content-Type': 'text/plain; charset=utf-8' });
  }
});

server.listen(PORT, () => {
  console.log('[serve] http://127.0.0.1:' + PORT + '  (dist + functions)');
});
