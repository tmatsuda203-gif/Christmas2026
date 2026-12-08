// Shared plans, durable pending saves and request ordering, independent of the DOM.
export function createDayPlansSync({ fetcher, storage, url, onData = () => {}, onStatus = () => {} }) {
  const key = 'christmas2026-day-builder-sync-v1';
  let cached;
  try { cached = JSON.parse(storage.getItem(key) || 'null'); } catch { /* unavailable storage */ }
  let plans = cached?.version === 1 ? cached.plans : null;
  plans = plans && typeof plans === 'object' ? plans : { reindeer: null, snowman: null };
  let pending = cached?.version === 1 ? cached.pending : null;
  pending = pending && typeof pending === 'object' ? pending : {};
  if (!cached) {
    // Older releases used this key only for saves that never reached the server.
    try {
      const legacy = JSON.parse(storage.getItem('christmas2026-day-builder-plans') || '{}');
      for (const role of ['reindeer', 'snowman']) if (legacy?.[role]?.avatar) {
        pending[role] = { entry: legacy[role], reset: legacy[role].reset ?? 0 };
      }
    } catch { /* unavailable storage */ }
  }
  let queue = Promise.resolve();
  let tag = null, lastData = cached?.data ?? {};
  function persist() { storage.setItem(key, JSON.stringify({ version: 1, plans, pending, data: lastData })); }
  function overlay(remote = plans) {
    return { ...remote, ...Object.fromEntries(Object.entries(pending).map(([role, value]) => [role, { ...remote[role], ...value.entry }])) };
  }
  function publish(data = {}) { onData({ ...data, plans: overlay() }); }
  function serial(work) {
    const result = queue.then(work);
    queue = result.catch(() => {});
    return result;
  }
  async function requestNow(body) {
    if (body) tag = null;
    const response = await fetcher(url, body ? {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    } : { cache: 'no-store', headers: tag ? { 'If-None-Match': tag } : {} });
    if (!body && response.status === 304) {
      publish(lastData);
      return { response: { ok: true, status: 304 }, data: { ...lastData, ok: true, plans: overlay() } };
    }
    const data = await response.json();
    if (!data?.plans || typeof data.plans !== 'object') throw new Error('予定を読み込めませんでした');
    plans = data.plans;
    lastData = data;
    tag = body ? null : response.headers.get('ETag');
    try { persist(); } catch { /* pending writes are checked separately before sending */ }
    publish(data);
    return { response, data: { ...data, plans: overlay() } };
  }
  async function flush() {
    for (const [role, value] of Object.entries(pending)) {
      if (value.blocked || (plans[role]?.reset ?? 0) !== value.reset) {
        onStatus('conflict');
        continue;
      }
      const { response, data } = await requestNow({ role, ...value.entry, expectedReset: value.reset });
      if (!response.ok || !data.ok) {
        if (response.status < 500) {
          value.blocked = true;
          try { persist(); } catch { /* draft remains in memory */ }
          onStatus('conflict');
        }
        else throw new Error('共有できませんでした');
        continue;
      }
      delete pending[role];
      // If removing the outbox fails, retrying this idempotent save is safe.
      try { persist(); } catch { /* keep the persisted outbox for the next visit */ }
      publish(data);
    }
    if (!Object.keys(pending).length) onStatus('shared');
  }
  return {
    overlay,
    hasPending: () => Object.keys(pending).length > 0,
    request: body => serial(() => requestNow(body)),
    read: () => serial(async () => {
      try {
        const { data, response } = await requestNow();
        if (!response.ok || !data.ok) throw new Error('未接続');
        await flush();
        return true;
      } catch {
        publish(lastData);
        onStatus(Object.keys(pending).length ? 'pending' : 'offline');
        return false;
      }
    }),
    save: (role, entry) => serial(async () => {
      const previous = pending[role];
      pending[role] = { entry, reset: plans[role]?.reset ?? 0 };
      try { persist(); } catch {
        if (previous) pending[role] = previous; else delete pending[role];
        onStatus('failed');
        return 'failed';
      }
      publish();
      onStatus('pending');
      try {
        const { response, data } = await requestNow({ role, ...entry, expectedReset: pending[role].reset });
        if (!response.ok || !data.ok) {
          if (response.status < 500) {
            delete pending[role];
            try { persist(); } catch { /* the server will reject any stale retry too */ }
            publish(data);
            onStatus('conflict');
            return 'rejected';
          }
          throw new Error('未接続');
        }
        delete pending[role];
        try { persist(); } catch { /* retry on next visit */ }
        publish(data);
        onStatus(Object.keys(pending).length ? 'pending' : 'shared');
        return 'shared';
      } catch { onStatus('pending'); return 'pending'; }
    })
  };
}
