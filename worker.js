import { createKVChecklistRepository } from './server/checklist/checklist-kv.js';
import { handleChecklistRequest } from './server/checklist/checklist-http.js';
import { createKVScheduleRepository } from './server/schedule/schedule-kv.js';
import { handleScheduleRequest } from './server/schedule/schedule-http.js';
import { handleSiteAccess } from './server/auth/access.js';

export default {
  async fetch(request, env) {
    return handleSiteAccess(request, env, () => {
      const { pathname } = new URL(request.url);
      if (pathname === '/api/checklist') return handleChecklist(request, env);
      if (pathname === '/api/schedule') return handleSchedule(request, env);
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
