import { projectChecklist } from './checklist-model.js';

// Application layer. Ports: gateway.read/write, cache.load/save, and onChange(snapshot).
// seedItems is the list itself, or a function that reads it (a page without the list in its markup
// reads it only when the server has none yet).
export function createChecklistController({ seedItems, gateway, cache, onChange = () => {} }) {
  const restored = cache.load();
  let items = restored?.items ?? (Array.isArray(seedItems) ? seedItems : []);
  // Unsent ticks, oldest first: a whole item's (check, from the list page) under its id, one
  // person's part (mark) under the id and the person. A newer tick of the same takes its place.
  const keyOf = operation => (operation.op === 'mark' ? `${operation.id}:${operation.person}` : operation.id);
  const pending = new Map((restored?.pendingChecks ?? []).map(operation => [keyOf(operation), operation]));
  const edits = [];
  let online = false;
  let message;
  let latestRead = 0;
  let generation = 0;
  let queuedWrites = 0;
  let flushing = false;
  let writes = Promise.resolve();

  function snapshot() {
    return { items: projectChecklist(items, pending, edits), online, message,
      pendingCount: pending.size, saving: queuedWrites > 0 };
  }
  function persist() {
    cache.save({ items, pendingChecks: [...pending.values()] });
  }
  function publish() { persist(); onChange(snapshot()); }
  function accept(next) {
    if (!next) return;
    items = next;
    // A remotely deleted item must not leave an operation that can never succeed.
    const ids = new Set(items.map(item => item.id));
    pending.forEach((operation, key) => { if (!ids.has(operation.id)) pending.delete(key); });
  }
  function enqueue(work) {
    queuedWrites += 1;
    generation += 1;
    const result = writes.then(work).finally(() => { queuedWrites -= 1; generation += 1; });
    writes = result.catch(() => {});
    return result;
  }
  async function flush() {
    if (flushing || !online || !pending.size) return;
    flushing = true;
    try {
      while (pending.size && online) {
        const [key, operation] = pending.entries().next().value;
        const ok = await enqueue(async () => {
          const result = await gateway.write(operation);
          if (result.ok && pending.get(key) === operation) pending.delete(key);
          accept(result.items);
          online = result.ok || Boolean(result.items);
          message = result.ok ? undefined : 'うまく保存できなかったよ。最新の内容を確認してもう一度試してね';
          publish();
          return result.ok;
        });
        if (!ok) break;
      }
    } catch {
      online = false;
      message = undefined;
    } finally {
      flushing = false;
      publish();
    }
  }
  async function pull() {
    if (queuedWrites || flushing) return;
    const read = ++latestRead;
    let started = generation;
    try {
      let result = await gateway.read();
      if (read !== latestRead || started !== generation || queuedWrites) return;
      if (!result.ok) throw new Error('unavailable');
      if (!result.items) {
        try {
          result = await enqueue(async () => gateway.write({ op: 'seed',
            items: typeof seedItems === 'function' ? await seedItems() : seedItems }));
        }
        finally { started = generation; }
        if (read !== latestRead || queuedWrites) return;
      }
      if (!result.ok || !result.items) throw new Error('unavailable');
      accept(result.items);
      online = true;
      message = undefined;
      publish();
      await flush();
    } catch {
      if (read === latestRead && started === generation && !queuedWrites) {
        online = false;
        message = undefined;
        publish();
      }
    }
  }
  function queue(operation) {
    if (!items.some(item => item.id === operation.id)) return;
    const key = keyOf(operation);
    pending.delete(key);
    pending.set(key, operation);
    publish();
    void flush();
  }
  // The list page's tick: every part still to do is done (or, unticked, to do again).
  function check(id, checked) { queue({ op: 'check', id, checked }); }
  // One person's part: 'todo', 'done' or 'skip' (not theirs to do).
  function mark(id, person, state) { queue({ op: 'mark', id, person, state }); }
  async function edit(operation) {
    if (!online) return;
    edits.push(operation);
    publish();
    try {
      await enqueue(async () => {
        const result = await gateway.write(operation);
        edits.splice(edits.indexOf(operation), 1);
        accept(result.items);
        online = result.ok || Boolean(result.items);
        message = result.ok ? undefined : 'うまく保存できなかったよ。最新の内容を確認してもう一度試してね';
        publish();
      });
    } catch {
      edits.splice(edits.indexOf(operation), 1);
      online = false;
      message = undefined;
      publish();
    } finally {
      publish();
    }
  }
  return { snapshot, check, mark, edit, pull };
}
