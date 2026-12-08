import { createKVChecklistRepository } from './server/checklist/checklist-kv.js';
import { handleChecklistRequest } from './server/checklist/checklist-http.js';
import { createKVScheduleRepository } from './server/schedule/schedule-kv.js';
import { handleScheduleRequest } from './server/schedule/schedule-http.js';
import { handleSiteAccess } from './server/auth/access.js';
import { createKVTabelogCache, fetchTabelogPage, handleTabelogRequest } from './server/tabelog/tabelog-http.js';
import { createKVDayPlansRepository } from './server/day-plans/day-plans-kv.js';
import { handleDayPlansRequest } from './server/day-plans/day-plans-http.js';

export default {
  async fetch(request, env) {
    return handleSiteAccess(request, env, () => {
      const { pathname } = new URL(request.url);
      if (pathname === '/api/checklist') return handleChecklist(request, env);
      if (pathname === '/api/schedule') return handleSchedule(request, env);
      if (pathname === '/api/tabelog') return handleTabelog(request, env);
      if (pathname === '/api/day-plans') return handleDayPlans(request, env);
      return env.ASSETS.fetch(request);
    });
  }
};

// Pages and Workers share the same HTTP boundary. Storage bindings select the adapter.
export async function handleChecklist(request, env) {
  if (env.CHECKLIST_STORE) {
    const id = env.CHECKLIST_STORE.idFromName('shared-checklist');
    return env.CHECKLIST_STORE.get(id).fetch(request);
  }
  const repository = env.CHECKS ? createKVChecklistRepository(env.CHECKS) : null;
  return handleChecklistRequest(request, repository, {
    random: Math.random, newId: area => `${area}-${crypto.randomUUID().slice(0, 8)}`
  });
}

// The schedule shares the existing KV binding, so no new Cloudflare setting is needed.
export async function handleSchedule(request, env) {
  const repository = env.CHECKS ? createKVScheduleRepository(env.CHECKS) : null;
  return handleScheduleRequest(request, repository, {
    newId: area => `${area}-plan-${crypto.randomUUID().slice(0, 8)}`
  });
}

// The day builder (public/day/day-builder.html) reads one Tabelog store page per pasted link.
// Replies are cached in the existing KV binding when it is present.
export async function handleTabelog(request, env) {
  return handleTabelogRequest(request, {
    fetchPage: url => fetchTabelogPage(url),
    cache: env.CHECKS ? createKVTabelogCache(env.CHECKS) : null
  });
}

// The two people's confirmed day plans share the existing KV binding as well.
export async function handleDayPlans(request, env) {
  if (env.DAY_PLANS_STORE) {
    const id = env.DAY_PLANS_STORE.idFromName('shared-day-plans');
    return env.DAY_PLANS_STORE.get(id).fetch(request);
  }
  // Legacy KV remains readable during migration. Never acknowledge an unsafe shared write.
  if (request.method === 'POST') return new Response(JSON.stringify({ ok: false,
    error: '共有保存の準備中です。端末に保存して、接続後に送り直します。', plans: null }), {
    status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
  return handleDayPlansRequest(request, env.CHECKS ? createKVDayPlansRepository(env.CHECKS) : null);
}
