// Serves public/ and stores the shared checklist in KV (binding CHECKS).
// Each check is its own key, so two people ticking different items never overwrite each other.
// Cloudflare Pages does not run this file: functions/api/checks.js calls handleChecks instead.
const CHECK_ID = /^[a-z0-9-]{1,64}$/;
const MAX_IDS = 50;
const KEY_PREFIX = 'check:';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/checks') return handleChecks(request, env, url);
    return env.ASSETS.fetch(request);
  }
};

export async function handleChecks(request, env, url) {
  if (!env.CHECKS) return json({ error: 'KV binding CHECKS is not configured' }, 503);
  if (request.method === 'GET') {
    const ids = (url.searchParams.get('ids') || '').split(',').filter(Boolean);
    if (ids.length > MAX_IDS || !ids.every(id => CHECK_ID.test(id))) {
      return json({ error: 'invalid ids' }, 400);
    }
    const values = await Promise.all(ids.map(id => env.CHECKS.get(KEY_PREFIX + id)));
    const checks = {};
    ids.forEach((id, index) => {
      if (values[index] !== null) checks[id] = values[index] === '1';
    });
    return json({ checks });
  }

  if (request.method === 'PUT') {
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: 'invalid json' }, 400);
    }
    if (!body || !CHECK_ID.test(body.id) || typeof body.checked !== 'boolean') {
      return json({ error: 'expected { id, checked }' }, 400);
    }
    await env.CHECKS.put(KEY_PREFIX + body.id, body.checked ? '1' : '0');
    return json({ id: body.id, checked: body.checked });
  }

  return new Response(null, { status: 405, headers: { Allow: 'GET, PUT' } });
}

function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}
