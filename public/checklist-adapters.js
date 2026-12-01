import { validChecklistItems } from './checklist-model.js';

// The old array cache is read as a snapshot, never mistaken for an unsent operation.
export function createChecklistCache(storage) {
  const key = 'christmas2026-checklist';
  function read(name) {
    try { return JSON.parse(storage()?.getItem(name) ?? 'null'); } catch { return null; }
  }
  return {
    readLegacy: () => read('christmas2026-checks') ?? {},
    load() {
      const value = read(key);
      if (validChecklistItems(value)) return { items: value, pendingChecks: [] };
      if (value?.version !== 1 || !validChecklistItems(value.items)) return null;
      const pendingChecks = Array.isArray(value.pendingChecks) ? value.pendingChecks.filter(operation =>
        operation && typeof operation.id === 'string' && typeof operation.checked === 'boolean') : [];
      return { items: value.items, pendingChecks };
    },
    save(value) {
      try { storage()?.setItem(key, JSON.stringify({ version: 1, ...value })); } catch {
        // Storage can be unavailable in private browsing. State still lives for this page view.
      }
    }
  };
}

export function createChecklistGateway(fetcher, {
  now = () => Date.now(), delay = ms => new Promise(resolve => setTimeout(resolve, ms))
} = {}) {
  let interval = 0;
  let lastWrite = -Infinity;
  let writes = Promise.resolve();
  async function request(body) {
    const response = await fetcher('/api/checklist', body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : { cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (Number.isFinite(data.writeIntervalMs)) interval = Math.max(0, data.writeIntervalMs);
    const items = validChecklistItems(data.items) ? data.items : null;
    if (response.ok && (body ? !items : data.items !== null && !items)) throw new Error('Invalid checklist response');
    return { ok: response.ok, status: response.status, items };
  }
  return {
    read: () => request(),
    write(body) {
      const result = writes.then(async () => {
        const wait = interval - (now() - lastWrite);
        if (wait > 0) await delay(wait);
        try { return await request(body); } finally { lastWrite = now(); }
      });
      writes = result.catch(() => {});
      return result;
    }
  };
}
