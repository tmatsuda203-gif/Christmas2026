import { DAY_PLAN_MAX_BODY, applyDayPlan, applyDayPlanReset, applyDayStore, applyDayStoreSeed } from './day-plans-domain.js';

// Repository contract: read() and update(transform), as for the schedule. Both hold
// { plans, stores, seeded }. A POST body with op changes the shared stores ('seed-stores' adds
// the area pages' listed stores once each; 'reset-person' starts one person over); any other sets a plan.
export async function handleDayPlansRequest(request, repository) {
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  if (request.method !== 'GET' && request.method !== 'POST') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, POST' } });
  }
  if (!repository) return json({ ok: false, error: 'Plan storage is not configured', plans: null }, 503);
  let body;
  if (request.method === 'POST') {
    // Measure the body itself: a client need not send Content-Length.
    let raw;
    try { raw = await request.text(); } catch { return json({ ok: false, error: '送信内容を読めませんでした' }, 400); }
    if (raw.length > DAY_PLAN_MAX_BODY) return json({ ok: false, error: '送信内容が大きすぎます' }, 413);
    try { body = JSON.parse(raw); } catch { return json({ ok: false, error: '送信内容を読めませんでした' }, 400); }
  }
  try {
    if (request.method === 'GET') return json({ ok: true, ...await repository.read() });
    const result = await repository.update(current => {
      const keep = { plans: current.plans, stores: current.stores, seeded: current.seeded };
      if (body?.op === 'seed-stores') return { ...keep, ...applyDayStoreSeed(current.stores, current.seeded, body) };
      if (body?.op === 'reset-person') return { ...keep, ...applyDayPlanReset(current.plans, body) };
      if (body?.op) return { ...keep, ...applyDayStore(current.stores, body) };
      return { ...keep, ...applyDayPlan(current.plans, body) };
    });
    return json({ ok: result.status === 200, plans: result.plans, stores: result.stores, seeded: result.seeded,
      ...(result.error ? { error: result.error } : {}) }, result.status);
  } catch {
    return json({ ok: false, error: 'Plan storage is unavailable', plans: null }, 503);
  }
}
