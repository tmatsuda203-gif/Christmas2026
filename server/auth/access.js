import { authConfigured, createSession, hasSession, passwordMatches, sessionCookie } from './session.js';
import { SITE_MORNING_AT } from '../../public/js/shared/site-config.js';

const failures = new Map();
const WINDOW_MS = 5 * 60 * 1000;
const MAX_FAILURES = 8;
const LOGIN_PATHS = new Set(['/login', '/login/', '/login.html']);
// From 6:00 on the morning after the day, Japan time (site-config.js), the site closes: the login page
// gives way to a picture of that morning (public/morning.html, no words and no form), no one logs
// in, and sessions already open no longer count, so every visit ends at the picture. Decided here
// by the server's clock, not the phone's. With authentication off the site stays open as set.
export const MORNING_AT = SITE_MORNING_AT;

function privateResponse(response, request) {
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'private, no-store');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'same-origin');
  return new Response(request.method === 'HEAD' ? null : response.body,
    { status: response.status, statusText: response.statusText, headers });
}

function redirect(location, cookie) {
  const headers = { Location: location };
  if (cookie) headers['Set-Cookie'] = cookie;
  return new Response(null, { status: 303, headers });
}

async function loginPage(request, env, message = '', status = 200, extraHeaders = {}) {
  // Fetch through the asset binding directly, without re-entering authentication.
  // /login is the canonical asset URL on both Pages and Workers.
  const template = await env.ASSETS.fetch(new Request(new URL('/login', request.url)));
  if (!template.ok) return new Response('ログイン画面を読み込めませんでした。', { status: 503 });
  const html = (await template.text()).replace('<!-- login-message -->', message);
  return new Response(html, { status, headers: {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': "default-src 'none'; style-src 'self'; img-src data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    ...extraHeaders
  } });
}

async function morningPage(request, env, status = 200) {
  // /morning is the canonical asset URL of public/morning.html on both Pages and Workers.
  const page = await env.ASSETS.fetch(new Request(new URL('/morning', request.url)));
  if (!page.ok) return new Response(null, { status: 503 });
  return new Response(await page.text(), { status, headers: {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': "default-src 'none'; style-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'"
  } });
}

function sameOrigin(request, url) {
  return request.headers.get('Origin') === url.origin && request.headers.get('Sec-Fetch-Site') !== 'cross-site';
}

async function passwordFromForm(request) {
  if ((request.headers.get('Content-Type') || '').split(';')[0].trim() !== 'application/x-www-form-urlencoded') return null;
  if (Number(request.headers.get('Content-Length')) > 4096) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks = []; let length = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > 4096) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  const params = new URLSearchParams(new TextDecoder().decode(bytes));
  // The login page's field is "aikotoba", not "password": nothing on it may look like a password
  // field, or the phone (iPhone) offers to save the password after every login (public/login.html).
  const passwords = params.getAll('aikotoba');
  return passwords.length === 1 && passwords[0].length <= 256 ? passwords[0] : null;
}

function failureRecord(request) {
  const now = Date.now();
  for (const [ip, record] of failures) if (record.until <= now) failures.delete(ip);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  // Bound memory use. Unknown/new clients are blocked while the table is full.
  if (!failures.has(ip) && failures.size >= 2000) return { count: MAX_FAILURES, until: now + WINDOW_MS };
  if (!failures.has(ip)) failures.set(ip, { count: 0, until: now + WINDOW_MS });
  return failures.get(ip);
}

export async function handleSiteAccess(request, env, next, now = Date.now()) {
  const url = new URL(request.url);
  const finish = response => privateResponse(response, request);
  const read = request.method === 'GET' || request.method === 'HEAD';
  // env contains Cloudflare's runtime bindings (Pages context.env / Workers fetch env).
  // Read AUTH_ENABLED from the dashboard setting; "false" is only its comparison value.
  const enabled = env.AUTH_ENABLED !== 'false';
  // These are the only public assets; all trip content and APIs stay behind the gate.
  if (read && ['/css/login.css', '/css/sky-weather.css', '/css/morning.css'].includes(url.pathname)) return finish(await next());
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    return finish(new Response('HTTPSでアクセスしてください。', { status: 403 }));
  }
  if (enabled && !authConfigured(env)) {
    return finish(await loginPage(request, env, 'ただいま準備中です。しばらくしてからお試しください。', 503));
  }
  if (!read && !sameOrigin(request, url)) return finish(new Response('この操作は受け付けられません。', { status: 403 }));
  const morning = enabled && now >= MORNING_AT;
  const authenticated = !enabled || (!morning && await hasSession(request, env));
  if (LOGIN_PATHS.has(url.pathname)) {
    if (read) return finish(authenticated ? redirect('/') : await (morning ? morningPage(request, env) : loginPage(request, env)));
    if (request.method !== 'POST') return finish(new Response(null, { status: 405, headers: { Allow: 'GET, HEAD, POST' } }));
    if (!enabled) return finish(redirect('/'));
    if (morning) return finish(await morningPage(request, env, 403));
    const record = failureRecord(request);
    if (record.count >= MAX_FAILURES) {
      return finish(await loginPage(request, env, '少し時間をおいてから、もう一度お試しください。', 429,
        { 'Retry-After': String(Math.max(1, Math.ceil((record.until - Date.now()) / 1000))) }));
    }
    // Count before awaiting the body so parallel guesses share the same ceiling.
    record.count++;
    let password;
    try { password = await passwordFromForm(request); } catch { password = null; }
    if (password === null || !await passwordMatches(password, env.SITE_PASSWORD)) {
      return finish(await loginPage(request, env, 'あいことばが違います。もう一度お試しください。', 401));
    }
    record.count = 0;
    return finish(redirect('/', sessionCookie(url, await createSession(env))));
  }
  if (url.pathname === '/logout') {
    if (request.method !== 'POST') return finish(new Response(null, { status: 405, headers: { Allow: 'POST' } }));
    return finish(redirect(enabled ? '/login' : '/', sessionCookie(url, '', 0)));
  }
  if (!authenticated) {
    if (read && (request.headers.get('Accept') || '').includes('text/html')) return finish(redirect('/login'));
    return finish(new Response(JSON.stringify({ error: 'ログインが必要です' }), {
      status: 401, headers: { 'Content-Type': 'application/json; charset=utf-8' }
    }));
  }
  return finish(await next());
}
