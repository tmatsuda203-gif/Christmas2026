// Compatibility adapter. KV cannot make read-modify-write atomic across clients.
export function createKVChecklistRepository(kv) {
  async function read() {
    const stored = await kv.get('checklist', 'json');
    return Array.isArray(stored?.items) ? stored.items : null;
  }
  return {
    writeIntervalMs: 1100,
    read,
    async update(transform) {
      const result = transform(await read());
      if (result.changed) await kv.put('checklist', JSON.stringify({ items: result.items }));
      return result;
    },
    async readLegacy(ids) {
      const values = await Promise.all(ids.map(id => kv.get(`check:${id}`)));
      return Object.fromEntries(ids.map((id, index) => [id, values[index]]));
    }
  };
}
