import { DAY_PLAN_ROLES, emptyDayPlans } from './day-plans-domain.js';

// Reuses the checklist KV namespace (binding CHECKS) under its own key.
// Each person writes only their own entry; the last write of an entry wins.
export function createKVDayPlansRepository(kv) {
  async function read() {
    const stored = await kv.get('day-plans', 'json');
    const plans = emptyDayPlans();
    for (const role of DAY_PLAN_ROLES) {
      if (stored?.plans?.[role] && typeof stored.plans[role] === 'object') plans[role] = stored.plans[role];
    }
    return plans;
  }
  return {
    read,
    async update(transform) {
      const result = transform(await read());
      if (result.changed) await kv.put('day-plans', JSON.stringify({ plans: result.plans }));
      return result;
    }
  };
}
