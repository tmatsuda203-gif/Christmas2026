import { executeChecklistOperation } from './checklist-service.js';

export async function handleChecklistRequest(request, repository, services) {
  const json = (body, status = 200) => new Response(JSON.stringify({ ...body,
    writeIntervalMs: repository?.writeIntervalMs ?? 0 }), { status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  if (request.method !== 'GET' && request.method !== 'POST') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, POST' } });
  }
  if (!repository) return json({ error: 'Checklist storage is not configured', items: null }, 503);
  let operation;
  if (request.method === 'POST') {
    try { operation = await request.json(); } catch { return json({ error: 'invalid json' }, 400); }
  }
  try {
    if (request.method === 'GET') return json({ items: await repository.read() });
    const result = await executeChecklistOperation(repository, operation, services);
    return json({ items: result.items, ...(result.error ? { error: result.error } : {}) }, result.status);
  } catch {
    return json({ error: 'Checklist storage is unavailable', items: null }, 503);
  }
}
