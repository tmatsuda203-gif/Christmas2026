import { handleChecklistRequest } from './checklist-http.js';

// Optional strongly consistent store. Activated only by a CHECKLIST_STORE binding.
// The existing KV list is copied once; importing never deletes or rewrites KV.
export class ChecklistStore {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.ready = state.blockConcurrencyWhile(async () => {
      if (await state.storage.get('document') !== undefined) return;
      const stored = env.CHECKS ? await env.CHECKS.get('checklist', 'json') : null;
      await state.storage.put('document', { items: Array.isArray(stored?.items) ? stored.items : null });
    });
  }
  async fetch(request) {
    await this.ready;
    const storage = this.state.storage;
    const repository = {
      writeIntervalMs: 0,
      read: async () => (await storage.get('document'))?.items ?? null,
      update: transform => storage.transaction(async transaction => {
        const current = (await transaction.get('document'))?.items ?? null;
        const result = transform(current);
        if (result.changed) await transaction.put('document', { items: result.items });
        return result;
      }),
      readLegacy: async ids => {
        if (!this.env.CHECKS) return {};
        const values = await Promise.all(ids.map(id => this.env.CHECKS.get(`check:${id}`)));
        return Object.fromEntries(ids.map((id, index) => [id, values[index]]));
      }
    };
    return handleChecklistRequest(request, repository, {
      random: Math.random, newId: area => `${area}-${crypto.randomUUID().slice(0, 8)}`
    });
  }
}
