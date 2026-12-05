import { DAY_PLAN_MAX_BODY, applyDayPlan, applyDayPlanAvatar, applyDayPlanMark, applyDayPlanReset, applyDayStore, applyDayStoreSeed } from './day-plans-domain.js';

// A short tag for a reply's text (FNV-1a), so a client polling the plans gets 304 and no body
// when nothing changed.
function tagOf(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return `"${(hash >>> 0).toString(16)}-${text.length.toString(16)}"`;
}

// Repository contract: read() and update(transform), as for the schedule. Both hold
// { plans, stores, seeded }. A POST body with op changes the shared stores ('seed-stores' adds
// the area pages' listed stores once each; 'reset-person' starts one person over; 'mark' sets one
// of a person's hearts or bookings; 'change-avatar' chooses a character again); any other sets a plan.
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
    if (request.method === 'GET') {
      const text = JSON.stringify({ ok: true, ...await repository.read() });
      const tag = tagOf(text);
      const headers = { 'Cache-Control': 'no-store', ETag: tag };
      if (request.headers?.get?.('If-None-Match') === tag) return new Response(null, { status: 304, headers });
      return new Response(text, { status: 200, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } });
    }
    const result = await repository.update(current => {
      const keep = { plans: current.plans, stores: current.stores, seeded: current.seeded };
      if (body?.op === 'seed-stores') return { ...keep, ...applyDayStoreSeed(current.stores, current.seeded, body) };
      if (body?.op === 'reset-person') return { ...keep, ...applyDayPlanReset(current.plans, body) };
      if (body?.op === 'mark') return { ...keep, ...applyDayPlanMark(current.plans, body) };
      if (body?.op === 'change-avatar') return { ...keep, ...applyDayPlanAvatar(current.plans, body) };
      if (body?.op) return { ...keep, ...applyDayStore(current.stores, body) };
      return { ...keep, ...applyDayPlan(current.plans, body) };
    });
    return json({ ok: result.status === 200, plans: result.plans, stores: result.stores, seeded: result.seeded,
      ...(result.error ? { error: result.error } : {}) }, result.status);
  } catch {
    return json({ ok: false, error: 'Plan storage is unavailable', plans: null }, 503);
  }
}
