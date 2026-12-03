const encoder = new TextEncoder();
export const SESSION_SECONDS = 7 * 24 * 60 * 60;

export function authConfigured(env) {
  // Both Secrets come from Cloudflare runtime bindings; there are no fallback values.
  return typeof env.SITE_PASSWORD === 'string' && env.SITE_PASSWORD.length >= 4 && env.SITE_PASSWORD.length <= 256
    && typeof env.SESSION_SECRET === 'string' && env.SESSION_SECRET.length >= 32;
}

export function cookieName(url) {
  return url.protocol === 'https:' ? '__Host-christmas2026_session' : 'christmas2026_session';
}

function hex(bytes) {
  return [...new Uint8Array(bytes)].map(value => value.toString(16).padStart(2, '0')).join('');
}

async function key(env) {
  return crypto.subtle.importKey('raw', encoder.encode(env.SESSION_SECRET),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

function sessionData(payload, env) {
  // Changing either Secret invalidates every existing session.
  return encoder.encode(`${payload}\0${env.SITE_PASSWORD}`);
}

export async function passwordMatches(password, expected) {
  const [left, right] = await Promise.all([password, expected]
    .map(value => crypto.subtle.digest('SHA-256', encoder.encode(value))));
  const a = new Uint8Array(left), b = new Uint8Array(right);
  let different = 0;
  for (let i = 0; i < a.length; i++) different |= a[i] ^ b[i];
  return different === 0;
}

export async function createSession(env, now = Date.now()) {
  const payload = `1.${Math.floor(now / 1000) + SESSION_SECONDS}.${crypto.randomUUID()}`;
  const signature = await crypto.subtle.sign('HMAC', await key(env), sessionData(payload, env));
  return `${payload}.${hex(signature)}`;
}

export async function hasSession(request, env, now = Date.now()) {
  if (!authConfigured(env)) return false;
  const name = cookieName(new URL(request.url));
  const values = (request.headers.get('Cookie') || '').split(';').map(value => value.trim())
    .filter(value => value.startsWith(`${name}=`));
  if (values.length !== 1) return false;
  const token = values[0].slice(name.length + 1);
  const match = /^(1\.(\d{10})\.[a-f0-9-]{36})\.([a-f0-9]{64})$/.exec(token);
  if (!match) return false;
  const seconds = Math.floor(now / 1000), expires = Number(match[2]);
  if (expires <= seconds || expires > seconds + SESSION_SECONDS) return false;
  const signature = new Uint8Array(match[3].match(/../g).map(byte => parseInt(byte, 16)));
  return crypto.subtle.verify('HMAC', await key(env), signature, sessionData(match[1], env));
}

export function sessionCookie(url, token, maxAge = SESSION_SECONDS) {
  return `${cookieName(url)}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${url.protocol === 'https:' ? '; Secure' : ''}`;
}
