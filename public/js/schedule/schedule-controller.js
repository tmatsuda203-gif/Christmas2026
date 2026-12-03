import { orderScheduleStops } from '../shared/schedule-rules.js';
import { applyScheduleEdit } from './schedule-model.js';

const SAVE_FAILED = 'うまく保存できなかったよ。最新の予定を確認してもう一度試してね';

// Application layer. Ports: gateway.read/write and cache.load/save. Listeners read snapshot(area).
export function createScheduleController({ gateway, cache }) {
  let areas = cache.load() ?? {};
  const seeds = new Map();
  const seeding = new Set();
  const edits = [];
  const listeners = new Set();
  let online = false;
  let known = false;
  let message;
  let latestRead = 0;
  let generation = 0;
  let queuedWrites = 0;
  let nextTempId = 0;
  let writes = Promise.resolve();

  const saved = area => Array.isArray(areas[area]);
  function snapshot(area) {
    let stops = saved(area) ? areas[area] : seeds.get(area) ?? [];
    edits.filter(edit => edit.operation.area === area).forEach(edit => {
      stops = applyScheduleEdit(stops, edit.operation, edit.tempId);
    });
    return { stops: orderScheduleStops(stops), editable: online && saved(area), message, saving: queuedWrites > 0 };
  }
  function publish() {
    cache.save(areas);
    listeners.forEach(listener => listener());
  }
  function enqueue(work) {
    queuedWrites += 1;
    generation += 1;
    const result = writes.then(work).finally(() => { queuedWrites -= 1; generation += 1; });
    writes = result.catch(() => {});
    return result;
  }
  async function send(operation) {
    try {
      const result = await gateway.write(operation);
      if (result.areas) areas = result.areas;
      online = result.ok || Boolean(result.areas);
      message = result.ok ? undefined : SAVE_FAILED;
    } catch {
      online = false;
      message = undefined;
    }
  }
  // The first visitor's page markup becomes the shared schedule for that area.
  function seed(area) {
    if (!known || !online || saved(area) || seeding.has(area) || !seeds.has(area)) return;
    seeding.add(area);
    void enqueue(() => send({ op: 'seed', area, stops: seeds.get(area) }))
      .finally(() => { seeding.delete(area); publish(); });
  }
  function register(area, stops) {
    seeds.set(area, stops);
    seed(area);
  }
  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }
  async function pull() {
    if (queuedWrites) return;
    const read = ++latestRead;
    const started = generation;
    try {
      const result = await gateway.read();
      if (read !== latestRead || started !== generation || queuedWrites) return;
      if (!result.ok || !result.areas) throw new Error('unavailable');
      areas = result.areas;
      online = true;
      known = true;
      message = undefined;
      publish();
      seeds.forEach((_stops, area) => seed(area));
    } catch {
      if (read === latestRead && started === generation && !queuedWrites) {
        online = false;
        publish();
      }
    }
  }
  async function edit(operation) {
    if (!online || !saved(operation.area)) return;
    const entry = { operation, tempId: `pending-${++nextTempId}` };
    edits.push(entry);
    publish();
    await enqueue(async () => {
      await send(operation);
      edits.splice(edits.indexOf(entry), 1);
      publish();
    });
  }
  return { snapshot, register, subscribe, pull, edit };
}
