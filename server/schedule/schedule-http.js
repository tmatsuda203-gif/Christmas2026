import { applyScheduleOperation } from './schedule-domain.js';

// Repository contract: read() and update(transform), as for the checklist.
export async function handleScheduleRequest(request, repository, services) {
  const json = (body, status = 200) => new Response(JSON.stringify({ ...body,
    writeIntervalMs: repository?.writeIntervalMs ?? 0 }), { status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  if (request.method !== 'GET' && request.method !== 'POST') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, POST' } });
  }
  if (!repository) return json({ error: 'Schedule storage is not configured', areas: null }, 503);
  let operation;
  if (request.method === 'POST') {
    try { operation = await request.json(); } catch { return json({ error: 'invalid json' }, 400); }
  }
  try {
    if (request.method === 'GET') return json({ areas: await repository.read() });
    // Fix the generated ID before the update, so a retried transform reuses it.
    const id = operation?.op === 'add' ? services.newId(operation.area) : null;
    const result = await repository.update(current => applyScheduleOperation(current, operation, { newId: () => id }));
    return json({ areas: result.areas, ...(result.error ? { error: result.error } : {}) }, result.status);
  } catch {
    return json({ error: 'Schedule storage is unavailable', areas: null }, 503);
  }
}
