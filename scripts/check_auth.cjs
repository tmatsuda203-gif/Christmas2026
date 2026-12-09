const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const { createModuleLoader } = require('./module_harness.cjs');
const root = path.join(__dirname, '..');
const load = createModuleLoader(vm.createContext({ Request, Response, Headers, URL, URLSearchParams,
  TextEncoder, TextDecoder, crypto: webcrypto, Date }));
const { createSession, hasSession, sessionCookie, SESSION_SECONDS } = load(path.join(root, 'server/auth/session.js'));
const { default: worker } = load(path.join(root, 'worker.js'));
const { onRequest: middleware } = load(path.join(root, 'functions/_middleware.js'));
const { handleSiteAccess, MORNING_AT } = load(path.join(root, 'server/auth/access.js'));
const origin = 'https://trip.example';
const password = 'test-only-password-2026';
let client = 0;
let downstream = 0;
const env = {
  SITE_PASSWORD: password,
  SESSION_SECRET: 'test-only-session-key-at-least-thirty-two-characters',
  ASSETS: { async fetch(request) {
    downstream++;
    const pathname = new URL(request.url).pathname;
    if (pathname === '/login') return new Response(fs.readFileSync(path.join(root, 'public/login.html'), 'utf8'));
    if (pathname === '/morning') return new Response(fs.readFileSync(path.join(root, 'public/morning.html'), 'utf8'));
    return new Response('private asset', { headers: { 'Cache-Control': 'public, max-age=3600' } });
  } }
};
function request(pathname, options = {}) {
  const headers = new Headers(options.headers);
  if (!headers.has('CF-Connecting-IP')) headers.set('CF-Connecting-IP', `192.0.2.${++client}`);
  return new Request(origin + pathname, { ...options, headers });
}
function login(value = password, headers = {}) {
  return request('/login', { method: 'POST', headers: { Origin: origin,
    'Content-Type': 'application/x-www-form-urlencoded', ...headers }, body: new URLSearchParams({ aikotoba: value }) });
}
async function main() {
  const routes = JSON.parse(fs.readFileSync(path.join(root, 'public/_routes.json'), 'utf8'));
  assert.deepEqual(routes.include, ['/*']); assert.deepEqual(routes.exclude, []);
  assert.match(fs.readFileSync(path.join(root, 'wrangler.jsonc'), 'utf8'), /"run_worker_first":\s*true/);
  const template = fs.readFileSync(path.join(root, 'public/login.html'), 'utf8');
  // Nothing on the login page looks like a password field (its type, name, label or masking), so the
  // phone does not offer to save the password; the keyboard must not learn it either.
  const passwordField = template.match(/<input id="login-aikotoba"[^>]*>/)[0];
  for (const attribute of ['type="text"', 'name="aikotoba"', 'autocomplete="off"', 'autocorrect="off"', 'autocapitalize="off"', 'spellcheck="false"']) {
    assert.ok(passwordField.includes(attribute), `The login field has ${attribute}`);
  }
  assert.doesNotMatch(template, /password|パスワード/i, 'The login page has no password field or wording');
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'public/css/login.css'), 'utf8'), /text-security/);
  assert.match(template, /minlength="4"/);
  const itinerary = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
  const loginSnow = template.match(/class="login-snow sky-snow"[^>]*>([\s\S]*?)<\/div>/)[1];
  const itinerarySnow = itinerary.match(/class="sky-snow"[^>]*>([\s\S]*?)<\/div>/)[1];
  assert.equal(loginSnow.match(/<span>/g).length, 48);
  assert.equal(loginSnow.replace(/\s+/g, ''), itinerarySnow.replace(/\s+/g, ''), 'Login uses the same snow count and structure');
  for (const html of [template, itinerary]) assert.match(html, /href="\/?css\/sky-weather\.css"/);
  assert.doesNotMatch(template, /<script\b|localStorage|test-only-password/);

  for (const pathname of ['/', '/index.html', '/content/tatsumi-odaiba.html', '/media/galleria.webp', '/js/app.js', '/api/checklist', '/api/schedule']) {
    const before = downstream;
    const response = await worker.fetch(request(pathname), env);
    assert.equal(response.status, 401, pathname);
    assert.equal(downstream, before, 'Unauthenticated requests never reach protected resources');
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  }
  const navigation = await worker.fetch(request('/', { headers: { Accept: 'text/html' } }), env);
  assert.equal(navigation.status, 303); assert.equal(navigation.headers.get('Location'), '/login');
  for (const flag of ['true', '', 'off', '0', 'FALSE', false]) {
    assert.equal((await worker.fetch(request('/'), { ...env, AUTH_ENABLED: flag })).status, 401,
      'Only the exact text false may disable authentication');
  }
  const openEnv = { AUTH_ENABLED: 'false', ASSETS: env.ASSETS };
  for (const pathname of ['/', '/media/galleria.webp', '/content/tatsumi-odaiba.html', '/js/app.js']) {
    assert.equal((await worker.fetch(request(pathname), openEnv)).status, 200,
      'Explicit OFF allows static content without Secrets or a session');
  }
  for (const pathname of ['/api/checklist', '/api/schedule']) {
    const response = await worker.fetch(request(pathname), openEnv);
    assert.equal(response.status, 503, 'OFF reaches the existing API rather than demanding login');
    assert.match((await response.json()).error, /storage is not configured/);
    const crossSite = await worker.fetch(request(pathname, { method: 'POST', headers: { Origin: 'https://attacker.example' }, body: '{}' }), openEnv);
    assert.equal(crossSite.status, 403, 'OFF preserves cross-site write protection');
  }
  assert.equal((await worker.fetch(request('/login'), openEnv)).headers.get('Location'), '/');
  assert.equal((await worker.fetch(login(), openEnv)).headers.get('Location'), '/');
  assert.equal((await worker.fetch(request('/logout', { method: 'POST', headers: { Origin: origin } }), openEnv)).headers.get('Location'), '/');
  assert.equal((await worker.fetch(request('/'), { ...openEnv, AUTH_ENABLED: 'true' })).status, 503,
    'Re-enabling without Secrets fails closed');
  assert.equal((await worker.fetch(request('/'), env)).status, 401,
    'OFF is evaluated per environment and never persists into a later ON request');
  let openCalls = 0;
  assert.equal((await middleware({ request: request('/media/galleria.webp'), env: openEnv,
    next: async () => { openCalls++; return new Response('open'); } })).status, 200);
  assert.equal(openCalls, 1, 'Pages uses the same OFF setting as Workers');
  for (const pathname of ['/login', '/login/', '/login.html']) {
    const response = await worker.fetch(request(pathname), env);
    assert.equal(response.status, 200); assert.match(await response.text(), /クリスマスのしおり/);
    assert.match(response.headers.get('Content-Security-Policy'), /form-action 'self'/);
    assert.match(response.headers.get('Content-Security-Policy'), /img-src data:/, 'Shared SVG snow crystals must be allowed by the login policy');
  }
  assert.equal((await worker.fetch(request('/css/login.css'), { ASSETS: env.ASSETS })).status, 200);
  assert.equal((await worker.fetch(request('/css/sky-weather.css'), { ASSETS: env.ASSETS })).status, 200);
  for (const broken of [{}, { ...env, SITE_PASSWORD: '' }, { ...env, SITE_PASSWORD: 'abc' },
    { ...env, SITE_PASSWORD: 'x'.repeat(257) }, { ...env, SESSION_SECRET: 'short' }]) {
    const response = await worker.fetch(request('/', { headers: { Accept: 'text/html' } }), { ASSETS: env.ASSETS, ...broken });
    assert.equal(response.status, 503, 'Missing Secrets must never publish the trip');
    assert.doesNotMatch(await response.text(), /private asset/);
  }
  const fourCharacterEnv = { ...env, SITE_PASSWORD: 'abcd' };
  const fourCharacterLogin = await worker.fetch(login('abcd'), fourCharacterEnv);
  assert.equal(fourCharacterLogin.status, 303, 'Four characters meet the password minimum');
  const fourCharacterCookie = fourCharacterLogin.headers.get('Set-Cookie').split(';')[0];
  assert.equal((await worker.fetch(request('/media/galleria.webp', { headers: { Cookie: fourCharacterCookie } }), fourCharacterEnv)).status, 200,
    'A four-character password creates a usable authenticated session');
  assert.equal((await worker.fetch(login(password), fourCharacterEnv)).status, 401,
    'Only the password supplied in the runtime environment is accepted');
  const wrong = await worker.fetch(login('incorrect'), env);
  assert.equal(wrong.status, 401); assert.equal(wrong.headers.get('Set-Cookie'), null);
  const errorHtml = await wrong.text();
  assert.match(errorHtml, /あいことばが違います/); assert.doesNotMatch(errorHtml, /value="incorrect"/);
  const result = await worker.fetch(login(), env);
  assert.equal(result.status, 303); assert.equal(result.headers.get('Location'), '/');
  const setCookie = result.headers.get('Set-Cookie');
  assert.match(setCookie, /^__Host-christmas2026_session=/);
  for (const flag of ['Path=/', 'HttpOnly', 'SameSite=Lax', 'Secure', `Max-Age=${SESSION_SECONDS}`]) assert.ok(setCookie.includes(flag));
  const cookie = setCookie.split(';')[0];
  for (const pathname of ['/', '/media/galleria.webp', '/content/tatsumi-odaiba.html']) {
    const response = await worker.fetch(request(pathname, { headers: { Cookie: cookie } }), env);
    assert.equal(response.status, 200); assert.equal(await response.text(), 'private asset');
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  }
  const authenticatedApi = await worker.fetch(request('/api/schedule', { headers: { Cookie: cookie } }), env);
  assert.equal(authenticatedApi.status, 503, 'Authenticated API requests reach the existing storage handler');
  assert.match((await authenticatedApi.json()).error, /storage is not configured/);
  const validLogin = await worker.fetch(request('/login', { headers: { Cookie: cookie } }), env);
  assert.equal(validLogin.status, 303); assert.equal(validLogin.headers.get('Location'), '/');
  assert.equal((await worker.fetch(request('/', { headers: { Cookie: cookie }, method: 'HEAD' }), env)).body, null);

  const token = cookie.split('=')[1];
  assert.equal(await hasSession(request('/', { headers: { Cookie: cookie } }), env), true);
  assert.equal(await hasSession(request('/', { headers: { Cookie: cookie + '; ' + cookie } }), env), false);
  assert.equal(await hasSession(request('/', { headers: { Cookie: cookie.replace(token, token + '0') } }), env), false);
  assert.equal(await hasSession(request('/', { headers: { Cookie: cookie } }), { ...env, SITE_PASSWORD: password + 'changed' }), false);
  assert.equal(await hasSession(request('/', { headers: { Cookie: cookie } }), { ...env, SESSION_SECRET: env.SESSION_SECRET + 'changed' }), false);
  const now = Date.now();
  const expired = await createSession(env, now - SESSION_SECONDS * 1000 - 1000);
  const future = await createSession(env, now + 100000);
  for (const bad of [expired, future, '1.9999999999.not-a-signature']) {
    assert.equal(await hasSession(request('/', { headers: { Cookie: `__Host-christmas2026_session=${bad}` } }), env, now), false);
  }
  for (const pathname of ['/api/checklist', '/api/schedule', '/logout']) {
    const response = await worker.fetch(request(pathname, { method: 'POST', headers: { Cookie: cookie, Origin: 'https://attacker.example' }, body: '{}' }), env);
    assert.equal(response.status, 403, 'Cross-site writes must fail even with a session');
  }
  assert.equal((await worker.fetch(login(password, { Origin: 'https://attacker.example' }), env)).status, 403);
  const oversized = request('/login', { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'aikotoba=' + 'x'.repeat(5000) });
  assert.equal((await worker.fetch(oversized, env)).status, 401);
  const ip = '198.51.100.99';
  for (let i = 0; i < 8; i++) assert.equal((await worker.fetch(login('bad', { 'CF-Connecting-IP': ip }), env)).status, 401);
  const limited = await worker.fetch(login(password, { 'CF-Connecting-IP': ip }), env);
  assert.equal(limited.status, 429); assert.ok(Number(limited.headers.get('Retry-After')) > 0);
  const logout = await worker.fetch(request('/logout', { method: 'POST', headers: { Origin: origin, Cookie: cookie } }), env);
  assert.equal(logout.status, 303); assert.match(logout.headers.get('Set-Cookie'), /Max-Age=0/);
  assert.equal((await worker.fetch(request('/logout'), env)).status, 405);

  let calls = 0;
  const context = req => ({ request: req, env, next: async () => { calls++; return new Response('Pages content'); } });
  assert.equal((await middleware(context(request('/media/galleria.webp')))).status, 401);
  assert.equal(calls, 0);
  const pages = await middleware(context(request('/', { headers: { Cookie: cookie } })));
  assert.equal(await pages.text(), 'Pages content'); assert.equal(calls, 1);
  assert.equal(pages.headers.get('Cache-Control'), 'private, no-store');
  // From 6:00 on 24 December, Japan time, the login page is the morning picture: no words, no form,
  // no script, and logging in is refused. A session already open no longer counts: it ends there too.
  assert.equal(MORNING_AT, Date.UTC(2026, 11, 23, 21, 0, 0), 'The morning begins at 6:00 JST on 24 December');
  const morningHtml = fs.readFileSync(path.join(root, 'public/morning.html'), 'utf8');
  assert.doesNotMatch(morningHtml, /<script|<form|<input|<img|<text|<foreignObject/);
  const morningBody = morningHtml.match(/<body>([\s\S]*)<\/body>/)[1].replace(/<!--[\s\S]*?-->/g, '');
  assert.equal(morningBody.replace(/<[^>]*>/g, '').trim(), '', 'The morning picture has no words on it');
  assert.match(morningHtml, /href="\/css\/morning\.css"/);
  const atLogin = async (when, req) => handleSiteAccess(req, env, () => new Response('private asset'), when);
  const before = await atLogin(MORNING_AT - 1, request('/login'));
  assert.match(await before.text(), /name="aikotoba"/, 'Until then the login page is shown');
  for (const pathname of ['/login', '/login/', '/login.html']) {
    const response = await atLogin(MORNING_AT, request(pathname));
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /class="morning"/); assert.doesNotMatch(html, /aikotoba|<form/);
    assert.match(response.headers.get('Content-Security-Policy'), /form-action 'none'/);
    assert.doesNotMatch(response.headers.get('Content-Security-Policy'), /script-src/);
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store', 'The page is not cached past the change');
  }
  const lateNavigation = await atLogin(MORNING_AT, request('/', { headers: { Accept: 'text/html' } }));
  assert.equal(lateNavigation.headers.get('Location'), '/login', 'The trip still needs a session; without one, the picture');
  const lateLogin = await atLogin(MORNING_AT, login());
  assert.equal(lateLogin.status, 403); assert.equal(lateLogin.headers.get('Set-Cookie'), null, 'No one logs in after the morning');
  assert.match(await lateLogin.text(), /class="morning"/);
  const withSession = (pathname, headers = {}) => request(pathname, { headers: { Cookie: cookie, ...headers } });
  assert.equal(await (await atLogin(MORNING_AT - 1, withSession('/'))).text(), 'private asset', 'Until then a session reaches the trip');
  assert.equal((await atLogin(MORNING_AT - 1, withSession('/login'))).headers.get('Location'), '/');
  const openNavigation = await atLogin(MORNING_AT, withSession('/', { Accept: 'text/html' }));
  assert.equal(openNavigation.headers.get('Location'), '/login', 'A session opened before then ends at the picture');
  const openLogin = await atLogin(MORNING_AT, withSession('/login'));
  assert.equal(openLogin.status, 200); assert.match(await openLogin.text(), /class="morning"/);
  assert.equal((await atLogin(MORNING_AT, withSession('/api/schedule'))).status, 401, 'Nor do the APIs answer an old session');
  const off = await handleSiteAccess(withSession('/'), openEnv, () => new Response('open site'), MORNING_AT);
  assert.equal(await off.text(), 'open site', 'With authentication off the site stays open as set');
  assert.equal((await worker.fetch(request('/css/morning.css'), { ASSETS: env.ASSETS })).status, 200);
  assert.equal((await worker.fetch(request('/morning.html'), env)).status, 401, 'The picture itself is not opened without the gate');

  const local = new URL('http://127.0.0.1:8001/');
  assert.doesNotMatch(sessionCookie(local, token), /__Host-|; Secure/);
  const insecure = await worker.fetch(new Request('http://trip.example/'), env);
  assert.equal(insecure.status, 403);
  console.log('PASS: login, the morning picture closing the site from 6:00 JST on 24 Dec, Worker/Pages coverage, fail-closed configuration, signed/expired/rotated sessions, cookies, cache, CSRF, request limits, throttling and logout');
}
module.exports = main();
