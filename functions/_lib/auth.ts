export interface AuthEnv {
  APP_PASSWORD?: string;
  SESSION_SECRET?: string;
}

export const SESSION_COOKIE_NAME = 'esd_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(str: string): Uint8Array<ArrayBuffer> | null {
  try {
    const padded = str.replace(/-/g, '+').replace(/_/g, '/');
    const padLength = (4 - (padded.length % 4)) % 4;
    const binary = atob(padded + '='.repeat(padLength));
    const bytes = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export async function signSessionToken(
  secret: string,
  ttlSeconds: number = SESSION_TTL_SECONDS,
  nowMs: number = Date.now(),
): Promise<string> {
  const iat = Math.floor(nowMs / 1000);
  const exp = iat + ttlSeconds;
  const payloadB64 = base64UrlEncode(encoder.encode(JSON.stringify({ iat, exp })));
  const key = await importHmacKey(secret);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payloadB64));
  const sigB64 = base64UrlEncode(new Uint8Array(signature));
  return `${payloadB64}.${sigB64}`;
}

export async function verifySessionToken(
  token: string,
  secret: string,
  nowMs: number = Date.now(),
): Promise<boolean> {
  if (!token || !secret) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;

  const [payloadB64, sigB64] = parts;
  const sigBytes = base64UrlDecode(sigB64);
  const payloadBytes = base64UrlDecode(payloadB64);
  if (!sigBytes || !payloadBytes) return false;

  const key = await importHmacKey(secret);
  const validSig = await crypto.subtle.verify(
    'HMAC',
    key,
    sigBytes,
    encoder.encode(payloadB64),
  );
  if (!validSig) return false;

  try {
    const payload = JSON.parse(decoder.decode(payloadBytes)) as { iat?: number; exp?: number };
    const nowSec = Math.floor(nowMs / 1000);
    return typeof payload.exp === 'number' && payload.exp > nowSec;
  } catch {
    return false;
  }
}

export async function verifyPassword(input: string, expected: string): Promise<boolean> {
  if (!input || !expected) return false;
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(input)),
    crypto.subtle.digest('SHA-256', encoder.encode(expected)),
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

export function parseCookie(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      return pair.slice(idx + 1).trim();
    }
  }
  return null;
}

export function buildSessionCookie(
  token: string,
  isSecure: boolean,
  maxAge: number = SESSION_TTL_SECONDS,
): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (isSecure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function buildClearSessionCookie(isSecure: boolean): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isSecure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function renderLoginPage(): string {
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
      .top-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 1rem;
      }
      .badge {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 12px;
        font-weight: 600;
        color: #4f46e5;
        background: #eef2ff;
        padding: 4px 10px;
        border-radius: 9999px;
      }
      .lang-switch {
        display: inline-flex;
        background: #f1f5f9;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        padding: 2px;
      }
      .lang-btn {
        margin: 0;
        width: auto;
        padding: 3px 8px;
        font-size: 12px;
        font-weight: 600;
        border: none;
        border-radius: 6px;
        background: transparent;
        color: #475569;
        cursor: pointer;
      }
      .lang-btn.active {
        background: #ffffff;
        color: #4f46e5;
        box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
      }
      h1 {
        margin: 0 0 0.5rem;
        font-size: 1.5rem;
        font-weight: 700;
        letter-spacing: -0.02em;
      }
      p {
        margin: 0 0 1.5rem;
        font-size: 0.9rem;
        color: #64748b;
        line-height: 1.5;
      }
      label {
        display: block;
        font-size: 0.85rem;
        font-weight: 600;
        color: #334155;
        margin-bottom: 0.5rem;
      }
      input[type="password"] {
        width: 100%;
        padding: 0.7rem 0.9rem;
        font-size: 0.95rem;
        border: 1px solid #cbd5e1;
        border-radius: 10px;
        outline: none;
        transition: border-color 0.15s, box-shadow 0.15s;
      }
      input[type="password"]:focus {
        border-color: #4f46e5;
        box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.15);
      }
      button.submit {
        margin-top: 1rem;
        width: 100%;
        padding: 0.75rem 1rem;
        font-size: 0.95rem;
        font-weight: 600;
        color: #ffffff;
        background: #4f46e5;
        border: none;
        border-radius: 10px;
        cursor: pointer;
        transition: background 0.15s;
      }
      button.submit:hover:not(:disabled) { background: #4338ca; }
      button.submit:disabled { opacity: 0.65; cursor: not-allowed; }
      .error {
        margin-top: 0.85rem;
        padding: 0.65rem 0.85rem;
        border-radius: 8px;
        background: #fef2f2;
        border: 1px solid #fecaca;
        color: #b91c1c;
        font-size: 0.85rem;
        display: none;
      }
      .error.visible { display: block; }
      .footer {
        margin-top: 1.25rem;
        font-size: 0.78rem;
        color: #94a3b8;
        text-align: center;
      }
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
        <input
          id="password"
          name="password"
          type="password"
          autocomplete="current-password"
          placeholder="Enter password"
          required
          autofocus
        />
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
          if (res.ok) {
            window.location.href = '/';
            return;
          }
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
