import { TABELOG_MAX_BYTES, normalizeTabelogUrl, parseTabelogStore } from './tabelog-store.js';

const CACHE_SECONDS = 7 * 24 * 60 * 60;
const json = (body, status = 200) => new Response(JSON.stringify(body), { status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

// GET /api/tabelog?url=<store URL>. fetchPage(url) returns the page text; cache is optional.
export async function handleTabelogRequest(request, { fetchPage, cache }) {
  if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } });
  const url = normalizeTabelogUrl(new URL(request.url).searchParams.get('url'));
  if (!url) return json({ ok: false, error: '食べログのお店のURLではありません' }, 400);
  try {
    const cached = cache ? await cache.get(url) : null;
    if (cached) return json({ ok: true, store: cached });
    const store = parseTabelogStore(await fetchPage(url), url);
    if (cache) await cache.put(url, store);
    return json({ ok: true, store });
  } catch (error) {
    return json({ ok: false, error: 'お店の情報を読めませんでした', reason: failureReason(error) }, 502);
  }
}

// A short label for why a store could not be read, shown to the person: it tells "Tabelog refused
// this server" (tabelog-403) from a changed page or a network fault.
export function failureReason(error) {
  if (Number.isInteger(error?.status)) return `tabelog-${error.status}`;
  const message = String(error?.message ?? '');
  if (message.includes('Not a Tabelog store page')) return 'not-store-page';
  if (message.includes('redirect')) return 'redirect';
  if (message.includes('too large')) return 'too-large';
  return 'network';
}

// One request per pasted store; a redirect away from tabelog.com is refused.
export async function fetchTabelogPage(url, fetcher = fetch) {
  const response = await fetcher(url, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'text/html', 'Accept-Language': 'ja' } });
  if (!response.ok) throw Object.assign(new Error(`Tabelog answered ${response.status}`), { status: response.status });
  if (response.url && new URL(response.url).hostname !== 'tabelog.com') throw new Error('Unexpected redirect');
  if (Number(response.headers.get('Content-Length') || 0) > TABELOG_MAX_BYTES) throw new Error('Store page is too large');
  const page = await response.text();
  if (page.length > TABELOG_MAX_BYTES) throw new Error('Store page is too large');
  return page;
}

// Store replies are kept for a week in the shared KV namespace, so a store is read once.
export function createKVTabelogCache(kv) {
  return {
    get: url => kv.get(`tabelog:${url}`, 'json'),
    put: (url, store) => kv.put(`tabelog:${url}`, JSON.stringify(store), { expirationTtl: CACHE_SECONDS })
  };
}
