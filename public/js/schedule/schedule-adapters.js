import { upgradeScheduleAreas } from '../shared/schedule-rules.js';
import { validScheduleAreas } from './schedule-model.js';

// Keeps the last server copy so a reload shows the shared times before the network answers.
export function createScheduleCache(storage) {
  const key = 'christmas2026-schedule';
  return {
    load() {
      try {
        const value = JSON.parse(storage()?.getItem(key) ?? 'null');
        const areas = upgradeScheduleAreas(value?.areas);
        return value?.version === 1 && validScheduleAreas(areas) ? areas : null;
      } catch { return null; }
    },
    save(areas) {
      try { storage()?.setItem(key, JSON.stringify({ version: 1, areas })); } catch {
        // Storage can be unavailable in private browsing. State still lives for this page view.
      }
    }
  };
}

export function createScheduleGateway(fetcher, {
  now = () => Date.now(), delay = ms => new Promise(resolve => setTimeout(resolve, ms))
} = {}) {
  let interval = 0;
  let lastWrite = -Infinity;
  let writes = Promise.resolve();
  async function request(body) {
    const response = await fetcher('/api/schedule', body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : { cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (Number.isFinite(data.writeIntervalMs)) interval = Math.max(0, data.writeIntervalMs);
    const upgraded = upgradeScheduleAreas(data.areas);
    const areas = validScheduleAreas(upgraded) ? upgraded : null;
    if (response.ok && !areas) throw new Error('Invalid schedule response');
    return { ok: response.ok, status: response.status, areas };
  }
  return {
    read: () => request(),
    // KV accepts about one write per second for a key, so writes wait for the advertised interval.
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
