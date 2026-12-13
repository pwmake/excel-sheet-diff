import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, 'dist');

const PORT = Number.parseInt(process.env.PORT || '8080', 10);
const HOST = process.env.HOST || '0.0.0.0';
const APP_PASSWORD = process.env.APP_PASSWORD || '';
const SESSION_SECRET = process.env.SESSION_SECRET || '';
const AUTH_ENABLED = APP_PASSWORD.length > 0;
const COOKIE_SECURE_MODE = (process.env.COOKIE_SECURE || 'auto').toLowerCase();

const SESSION_COOKIE_NAME = 'esd_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const MAX_BODY_BYTES = 16 * 1024;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function base64UrlEncode(bytes) {
  return Buffer.from(bytes).toString('base64url');
}

function base64UrlDecode(str) {
  try {
    const buf = Buffer.from(str, 'base64url');
    return new Uint8Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  } catch {
    return null;
  }
}

async function importHmacKey(secret) {
  return globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

async function signSessionToken(secret, ttlSeconds = SESSION_TTL_SECONDS) {
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + ttlSeconds;
  const payloadB64 = base64UrlEncode(encoder.encode(JSON.stringify({ iat, exp })));
  const key = await importHmacKey(secret);
  const signature = await globalThis.crypto.subtle.sign('HMAC', key, encoder.encode(payloadB64));
  return `${payloadB64}.${base64UrlEncode(new Uint8Array(signature))}`;
}

async function verifySessionToken(token, secret) {
  if (!token || !secret) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  const sigBytes = base64UrlDecode(sigB64);
  const payloadBytes = base64UrlDecode(payloadB64);
  if (!sigBytes || !payloadBytes) return false;

  const key = await importHmacKey(secret);
  const validSig = await globalThis.crypto.subtle.verify(
    'HMAC',
    key,
    sigBytes,
    encoder.encode(payloadB64),
  );
  if (!validSig) return false;

  try {
    const payload = JSON.parse(decoder.decode(payloadBytes));
    const nowSec = Math.floor(Date.now() / 1000);
    return typeof payload.exp === 'number' && payload.exp > nowSec;
  } catch {
    return false;
  }
}

async function verifyPassword(input, expected) {
  if (!input || !expected) return false;
  const [hashA, hashB] = await Promise.all([
    globalThis.crypto.subtle.digest('SHA-256', encoder.encode(input)),
    globalThis.crypto.subtle.digest('SHA-256', encoder.encode(expected)),
  ]);
  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  if (bytesA.length !== bytesB.length) return false;
  let diff = 0;
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

function parseCookie(cookieHeader, name) {
  if (!cookieHeader) return null;
  for (const pair of cookieHeader.split(';')) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    if (pair.slice(0, idx).trim() === name) {
      return pair.slice(idx + 1).trim();
    }
  }
  return null;
}

function isRequestHttps(req) {
  if (COOKIE_SECURE_MODE === 'true') return true;
  if (COOKIE_SECURE_MODE === 'false') return false;
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return proto === 'https';
}

function buildCookie(value, isSecure, maxAge) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${value}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (isSecure) parts.push('Secure');
  return parts.join('; ');
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function renderLoginPage() {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Sign In — Excel Sheet Diff</title>
    <style>
      *, *::before, *::after { box-sizing: border-box; }
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        background: linear-gradient(135deg, #f8fafc 0%, #eef2ff 100%);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", Arial, sans-serif;
        color: #0f172a;
        padding: 1rem;
      }
      .card {
        width: 100%;
        max-width: 400px;
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 16px;
        padding: 2rem;
        box-shadow: 0 10px 30px -10px rgba(15, 23, 42, 0.12);
      }
      .top-row { display: flex; align-items: center; justify-content: space-between; margin-bottom: 1rem; }
      .badge {
        display: inline-flex; align-items: center; gap: 6px;
        font-size: 12px; font-weight: 600; color: #4f46e5;
        background: #eef2ff; padding: 4px 10px; border-radius: 9999px;
      }
      .lang-switch {
        display: inline-flex; background: #f1f5f9; border: 1px solid #e2e8f0;
        border-radius: 8px; padding: 2px;
      }
      .lang-btn {
        margin: 0; width: auto; padding: 3px 8px; font-size: 12px; font-weight: 600;
        border: none; border-radius: 6px; background: transparent; color: #475569; cursor: pointer;
      }
      .lang-btn.active { background: #ffffff; color: #4f46e5; box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08); }
      h1 { margin: 0 0 0.5rem; font-size: 1.5rem; font-weight: 700; letter-spacing: -0.02em; }
      p { margin: 0 0 1.5rem; font-size: 0.9rem; color: #64748b; line-height: 1.5; }
      label { display: block; font-size: 0.85rem; font-weight: 600; color: #334155; margin-bottom: 0.5rem; }
      input[type="password"] {
        width: 100%; padding: 0.7rem 0.9rem; font-size: 0.95rem;
        border: 1px solid #cbd5e1; border-radius: 10px; outline: none;
      }
      input[type="password"]:focus { border-color: #4f46e5; box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.15); }
      button.submit {
        margin-top: 1rem; width: 100%; padding: 0.75rem 1rem; font-size: 0.95rem; font-weight: 600;
        color: #ffffff; background: #4f46e5; border: none; border-radius: 10px; cursor: pointer;
      }
      button.submit:hover:not(:disabled) { background: #4338ca; }
      button.submit:disabled { opacity: 0.65; cursor: not-allowed; }
      .error {
        margin-top: 0.85rem; padding: 0.65rem 0.85rem; border-radius: 8px;
        background: #fef2f2; border: 1px solid #fecaca; color: #b91c1c; font-size: 0.85rem; display: none;
      }
      .error.visible { display: block; }
      .footer { margin-top: 1.25rem; font-size: 0.78rem; color: #94a3b8; text-align: center; }
    </style>
  </head>
  <body>
    <main class="card">
      <div class="top-row">
        <div id="badge" class="badge">Protected Workspace</div>
        <div class="lang-switch" role="group" aria-label="Language">
          <button type="button" id="lang-en" class="lang-btn">EN</button>
          <button type="button" id="lang-zh" class="lang-btn">中文</button>
        </div>
      </div>
      <h1 id="title">Excel Sheet Diff</h1>
      <p id="subtitle">Enter the workspace password to compare Excel sheets privately in your browser.</p>
      <form id="login-form">
        <label id="pw-label" for="password">Password</label>
        <input id="password" name="password" type="password" autocomplete="current-password" placeholder="Enter password" required autofocus />
        <button id="submit-btn" class="submit" type="submit">Unlock App</button>
        <div id="error-box" class="error" role="alert"></div>
      </form>
      <div id="footer" class="footer">Files are parsed strictly client-side and never uploaded.</div>
    </main>
    <script>
      const STORAGE_KEY = 'excel-sheet-diff-locale';
      const copy = {
        en: {
          docTitle: 'Sign In — Excel Sheet Diff',
          badge: 'Protected Workspace',
          title: 'Excel Sheet Diff',
          subtitle: 'Enter the workspace password to compare Excel sheets privately in your browser.',
          pwLabel: 'Password',
          placeholder: 'Enter password',
          submit: 'Unlock App',
          verifying: 'Verifying...',
          invalid: 'Incorrect password. Please try again.',
          networkError: 'Network error. Please try again.',
          footer: 'Files are parsed strictly client-side and never uploaded.',
        },
        zh: {
          docTitle: '登录 — Excel 表格比对',
          badge: '受保护工作区',
          title: 'Excel 表格比对',
          subtitle: '请输入访问密码以在浏览器本地安全比对 Excel 表格。',
          pwLabel: '访问密码',
          placeholder: '请输入密码',
          submit: '解锁进入',
          verifying: '正在验证...',
          invalid: '密码错误，请重试。',
          networkError: '网络错误，请稍后重试。',
          footer: '文件仅在浏览器本地解析，绝不上传至服务器。',
        },
      };
      let lang = 'en';
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved === 'en' || saved === 'zh') lang = saved;
        else if ((navigator.language || '').toLowerCase().startsWith('zh')) lang = 'zh';
      } catch {}
      const form = document.getElementById('login-form');
      const input = document.getElementById('password');
      const btn = document.getElementById('submit-btn');
      const errBox = document.getElementById('error-box');
      const btnEn = document.getElementById('lang-en');
      const btnZh = document.getElementById('lang-zh');
      function applyLang(next) {
        lang = next;
        try { localStorage.setItem(STORAGE_KEY, next); } catch {}
        const c = copy[next];
        document.documentElement.lang = next === 'zh' ? 'zh-CN' : 'en';
        document.title = c.docTitle;
        document.getElementById('badge').textContent = c.badge;
        document.getElementById('title').textContent = c.title;
        document.getElementById('subtitle').textContent = c.subtitle;
        document.getElementById('pw-label').textContent = c.pwLabel;
        input.placeholder = c.placeholder;
        if (!btn.disabled) btn.textContent = c.submit;
        document.getElementById('footer').textContent = c.footer;
        btnEn.classList.toggle('active', next === 'en');
        btnZh.classList.toggle('active', next === 'zh');
      }
      btnEn.addEventListener('click', () => applyLang('en'));
      btnZh.addEventListener('click', () => applyLang('zh'));
      applyLang(lang);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        errBox.classList.remove('visible');
        errBox.textContent = '';
        btn.disabled = true;
        btn.textContent = copy[lang].verifying;
        try {
          const res = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password: input.value }),
          });
          if (res.ok) { window.location.href = '/'; return; }
          errBox.textContent = copy[lang].invalid;
          errBox.classList.add('visible');
          input.select();
        } catch {
          errBox.textContent = copy[lang].networkError;
          errBox.classList.add('visible');
        } finally {
          btn.disabled = false;
          btn.textContent = copy[lang].submit;
        }
      });
    </script>
  </body>
</html>`;
}

async function serveStatic(res, pathname) {
  const safePath = pathname === '/' ? '/index.html' : pathname;
  let filePath = path.resolve(DIST_DIR, `.${safePath}`);

  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  try {
    const stat = await fs.stat(filePath);
    if (stat.isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }
  } catch {
    // SPA fallback to index.html for non-asset routes
    if (!pathname.startsWith('/assets/')) {
      filePath = path.join(DIST_DIR, 'index.html');
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
  }

  try {
    const data = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const cacheControl = pathname.startsWith('/assets/')
      ? 'public, max-age=31536000, immutable'
      : 'no-store';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': cacheControl,
    });
    res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const { pathname } = url;

  if (pathname === '/healthz' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('ok');
    return;
  }

  if (pathname === '/api/auth-status' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ authEnabled: AUTH_ENABLED }));
    return;
  }

  if (AUTH_ENABLED && !SESSION_SECRET) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Server misconfigured: SESSION_SECRET must be set when APP_PASSWORD is configured.');
    return;
  }

  if (pathname === '/api/login' && req.method === 'POST') {
    if (!AUTH_ENABLED) {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ok: true, authEnabled: false }));
      return;
    }
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid request body.' }));
      return;
    }
    const password = typeof body?.password === 'string' ? body.password : '';
    const valid = await verifyPassword(password, APP_PASSWORD);
    if (!valid) {
      res.writeHead(401, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ error: 'Incorrect password.' }));
      return;
    }
    const token = await signSessionToken(SESSION_SECRET);
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'Set-Cookie': buildCookie(token, isRequestHttps(req), SESSION_TTL_SECONDS),
    });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (pathname === '/api/logout' && req.method === 'POST') {
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'Set-Cookie': buildCookie('', isRequestHttps(req), 0),
    });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (AUTH_ENABLED) {
    const token = parseCookie(req.headers.cookie, SESSION_COOKIE_NAME);
    const authenticated = token ? await verifySessionToken(token, SESSION_SECRET) : false;

    if (!authenticated) {
      if (pathname.startsWith('/api/')) {
        res.writeHead(401, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ error: 'Unauthorized' }));
        return;
      }
      const accept = String(req.headers.accept || '');
      if (req.method === 'GET' && (pathname === '/' || accept.includes('text/html'))) {
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(renderLoginPage());
        return;
      }
      res.writeHead(401, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end('Unauthorized');
      return;
    }
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  await serveStatic(res, pathname);
});

server.listen(PORT, HOST, () => {
  console.log(`Excel Sheet Diff server listening on http://${HOST}:${PORT}`);
});
