import { upgradeScheduleAreas } from '../../public/js/shared/schedule-rules.js';

// Reuses the checklist KV namespace (binding CHECKS) under its own key.
// KV cannot make read-modify-write atomic across clients; see ARCHITECTURE.md.
export function createKVScheduleRepository(kv) {
  async function read() {
    const stored = await kv.get('schedule', 'json');
    return stored?.areas && typeof stored.areas === 'object' && !Array.isArray(stored.areas) ? upgradeScheduleAreas(stored.areas) : {};
  }
  return {
    writeIntervalMs: 1100,
    read,
    async update(transform) {
      const result = transform(await read());
      if (result.changed) await kv.put('schedule', JSON.stringify({ areas: result.areas }));
      return result;
    }
  };
}
