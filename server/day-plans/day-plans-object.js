import { createKVDayPlansRepository } from './day-plans-kv.js';
import { handleDayPlansRequest } from './day-plans-http.js';

// One object owns both people's plans and stores. KV is imported once, never written back.
export class DayPlansStore {
  constructor(state, env) {
    this.state = state;
    this.ready = state.blockConcurrencyWhile(async () => {
      if (await state.storage.get('document') !== undefined) return;
      const initial = env.CHECKS ? await createKVDayPlansRepository(env.CHECKS).read()
        : { plans: { reindeer: null, snowman: null }, stores: [], seeded: [] };
      await state.storage.put('document', initial);
    });
  }
  async fetch(request) {
    await this.ready;
    const storage = this.state.storage;
    return handleDayPlansRequest(request, {
      read: () => storage.get('document'),
      update: transform => storage.transaction(async transaction => {
        const result = transform(await transaction.get('document'));
        if (result.changed) await transaction.put('document', {
          plans: result.plans, stores: result.stores, seeded: result.seeded
        });
        return result;
      })
    });
  }
}
