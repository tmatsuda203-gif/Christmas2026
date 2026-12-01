import { createKVChecklistRepository } from './server/checklist/checklist-kv.js';
import { handleChecklistRequest } from './server/checklist/checklist-http.js';

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname === '/api/checklist') return handleChecklist(request, env);
    return env.ASSETS.fetch(request);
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
