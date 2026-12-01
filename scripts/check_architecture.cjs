const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createModuleLoader, compileModule, moduleFiles } = require('./module_harness.cjs');
const root = path.join(__dirname, '..');
const load = createModuleLoader(vm.createContext({ Response, URL, crypto: { randomUUID: () => '12345678-test' }, setTimeout, clearTimeout }));
const { createChecklistController } = load(path.join(root, 'public/js/checklist/checklist-controller.js'));
const { createChecklistCache, createChecklistGateway } = load(path.join(root, 'public/js/checklist/checklist-adapters.js'));
const { orderChecklistItems } = load(path.join(root, 'public/js/checklist/checklist-model.js'));
const { applyChecklistOperation, pickCharacter } = load(path.join(root, 'server/checklist/checklist-domain.js'));
const { handleChecklistRequest } = load(path.join(root, 'server/checklist/checklist-http.js'));
const { createKVChecklistRepository } = load(path.join(root, 'server/checklist/checklist-kv.js'));
const { ChecklistStore } = load(path.join(root, 'server/checklist/checklist-object.js'));
const { buildWalkMap } = load(path.join(root, 'public/js/walk-map/walk-map-layout.js'));
const { WALK_MAPS } = load(path.join(root, 'public/js/walk-map/walk-maps.js'));
const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
const item = (id, area = 'all') => ({ id, area, text: id, character: 'snowman', checked: false });
const settle = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); };
const services = { random: () => 0, newId: area => `${area}-test` };
const request = body => ({ method: 'POST', json: async () => body });

function memoryCache() {
  const values = new Map();
  const cache = createChecklistCache(() => ({ getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value) }));
  return { cache, values };
}

function checkRules() {
  const entries = [item('local', 'roppongi'), item('shared'), item('another', 'roppongi'), item('shared-2')];
  assert.deepEqual(clone(orderChecklistItems(entries)).map(entry => entry.id), ['shared', 'shared-2', 'local', 'another']);
  assert.equal(entries[0].id, 'local');
  const before = JSON.stringify(entries);
  const checked = applyChecklistOperation(entries, { op: 'check', id: 'local', checked: true }, services);
  assert.equal(checked.items[0].checked, true);
  assert.equal(JSON.stringify(entries), before, 'Rules do not mutate the saved snapshot');
  assert.equal(applyChecklistOperation(entries, { op: 'edit', id: 'local', text: 'x'.repeat(201), area: 'all' }, services).status, 400);
  assert.equal(applyChecklistOperation(entries, { op: 'edit', id: 'missing', text: 'ok', area: 'all' }, services).status, 404);
  assert.equal(applyChecklistOperation(entries, { op: 'add', text: 'new', area: 'invalid' }, services).status, 400);
  assert.equal(applyChecklistOperation(entries, { op: 'delete', id: 'missing' }, services).changed, false);
  const character = pickCharacter([{ ...item('a'), character: 'snowman' }, { ...item('b', 'roppongi'), character: 'elf' }], 'all', () => 0);
  assert.notEqual(character, 'elf');
  assert.notEqual(character, 'snowman', 'Choose one of the least-used characters');
}

async function checkOfflineReload() {
  const { cache, values } = memoryCache();
  let server = [item('a')];
  let offline = false;
  const gateway = {
    read: async () => ({ ok: true, items: clone(server) }),
    write: async body => {
      if (offline) throw new Error('offline');
      server = server.map(entry => entry.id === body.id ? { ...entry, checked: body.checked } : entry);
      return { ok: true, items: clone(server) };
    }
  };
  const first = createChecklistController({ seedItems: [item('a')], cache, gateway });
  await first.pull();
  offline = true;
  first.check('a', true); await settle();
  assert.equal(cache.load().items[0].checked, false, 'Confirmed data stays separate from pending choices');
  assert.equal(cache.load().pendingChecks[0].checked, true);
  const states = [];
  const reloaded = createChecklistController({ seedItems: [], cache, gateway, onChange: state => states.push(state.items[0].checked) });
  assert.equal(reloaded.snapshot().items[0].checked, true, 'Reload restores an unsent check immediately');
  offline = false;
  await reloaded.pull();
  assert.equal(server[0].checked, true);
  assert.equal(states.every(Boolean), true, 'An old server snapshot does not flicker over the pending choice');
  assert.equal(cache.load().pendingChecks.length, 0, 'A successful acknowledgement clears only the sent operation');
  values.set('christmas2026-checklist', JSON.stringify([item('old-cache')]));
  assert.equal(cache.load().items[0].id, 'old-cache', 'Read previous releases array caches');
  assert.equal(cache.load().pendingChecks.length, 0, 'Old cache entries are not replayed as new edits');
}

async function checkWriteQueue() {
  const { cache } = memoryCache();
  let server = [item('a'), item('b')];
  const requests = [];
  const replies = [];
  const controller = createChecklistController({ seedItems: [], cache, gateway: {
    read: async () => ({ ok: true, items: clone(server) }),
    write: body => { requests.push(body); return new Promise(resolve => replies.push(() => {
      server = clone(applyChecklistOperation(server, body, services).items);
      resolve({ ok: true, items: clone(server) });
    })); }
  } });
  await controller.pull();
  controller.check('a', true); await settle();
  controller.check('a', false); controller.check('b', true); await settle();
  assert.equal(requests.length, 1);
  replies.shift()(); await settle();
  assert.deepEqual(clone(controller.snapshot().items).map(entry => entry.checked), [false, true]);
  assert.equal(requests.length, 2);
  replies.shift()(); await settle();
  replies.shift()(); await settle();
  assert.deepEqual(server.map(entry => entry.checked), [false, true]);
  assert.equal(cache.load().pendingChecks.length, 0);
  controller.check('a', true); await settle();
  const edit = controller.edit({ op: 'edit', id: 'b', text: 'edited', area: 'roppongi' });
  assert.equal(controller.snapshot().items[1].text, 'edited');
  replies.shift()(); await settle();
  assert.equal(controller.snapshot().items[1].text, 'edited', 'A check response preserves an optimistic edit');
  replies.shift()(); await edit;
  assert.equal(server[1].text, 'edited');
}

async function checkReadOrdering() {
  const { cache } = memoryCache();
  const reads = [];
  const controller = createChecklistController({ seedItems: [item('a')], cache, gateway: {
    read: () => new Promise(resolve => reads.push(resolve)), write: async () => { throw new Error('unexpected'); }
  } });
  const first = controller.pull(); const second = controller.pull();
  reads[1]({ ok: true, items: [{ ...item('a'), checked: true }] }); await second;
  reads[0]({ ok: true, items: [item('a')] }); await first;
  assert.equal(controller.snapshot().items[0].checked, true);
  const missing = controller.pull(); reads[2]({ ok: true, items: [] }); await missing;
  assert.equal(controller.snapshot().items.length, 0);
}

async function checkInitialSeedFailure() {
  const { cache } = memoryCache();
  const states = [];
  const controller = createChecklistController({ seedItems: [item('a')], cache,
    onChange: state => states.push(state), gateway: {
      read: async () => ({ ok: true, items: null }),
      write: async () => { throw new Error('seed failed'); }
    }
  });
  await controller.pull();
  assert.equal(states.length > 0, true, 'A failed initial seed publishes a disconnected state');
  assert.equal(states.at(-1).online, false);
  assert.equal(controller.snapshot().items[0].id, 'a');
}

function checkMaps() {
  for (const [area, config] of Object.entries(WALK_MAPS)) {
    const shops = [{ kind: 'cafe', at: config.bounds[0], names: ['<cafe & name>'], label: '<cafe & name>', shift: 0 }];
    const before = JSON.stringify(config);
    const layout = buildWalkMap(area, config, shops);
    assert.equal(layout.width, config.size[0]);
    assert.equal(layout.height, config.size[1]);
    assert.equal(layout.titleId, `walk-map-${area}-title`);
    assert.match(layout.markup, /&lt;cafe &amp; name&gt;/);
    assert.doesNotMatch(layout.markup, /NaN|Infinity|\[object Object\]/);
    assert.equal(JSON.stringify(config), before);
  }
}

async function checkGatewayPacing() {
  let clock = 0;
  const waits = [], timestamps = [];
  const gateway = createChecklistGateway(async (_url, options) => {
    if (options.method === 'POST') timestamps.push(clock);
    return new Response(JSON.stringify({ items: [item('a')], writeIntervalMs: 1100 }), { status: 200 });
  }, { now: () => clock, delay: async ms => { waits.push(ms); clock += ms; } });
  await gateway.read();
  await Promise.all([gateway.write({ op: 'check' }), gateway.write({ op: 'check' })]);
  assert.deepEqual(timestamps, [0, 1100], 'Legacy KV writes respect the advertised per-key interval');
  assert.deepEqual(waits, [1100]);
}

async function checkHttpAndKV() {
  let stored = { items: [item('a')] };
  let puts = 0;
  const repository = createKVChecklistRepository({
    get: async key => key === 'checklist' ? clone(stored) : '1',
    put: async (_key, value) => { puts++; stored = JSON.parse(value); }
  });
  assert.equal((await handleChecklistRequest({ method: 'DELETE' }, repository, services)).status, 405);
  assert.equal((await handleChecklistRequest({ method: 'POST', json: async () => { throw new Error('json'); } }, repository, services)).status, 400);
  assert.equal((await handleChecklistRequest(request({ op: 'check', id: 'missing', checked: true }), repository, services)).status, 404);
  assert.equal(puts, 0);
  const response = await handleChecklistRequest(request({ op: 'check', id: 'a', checked: true }), repository, services);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).writeIntervalMs, 1100);
  assert.equal(stored.items[0].checked, true);
  await handleChecklistRequest(request({ op: 'seed', items: [] }), repository, services);
  assert.equal(stored.items.length, 1, 'Seeding never overwrites an existing shared list');
  stored = null;
  await handleChecklistRequest(request({ op: 'seed', items: [item('legacy'), item('legacy'), item('bad', 'invalid')] }), repository, services);
  assert.equal(stored.items.length, 1);
  assert.equal(stored.items[0].checked, true, 'Initial seeding imports legacy per-item ticks');
  const failed = await handleChecklistRequest({ method: 'GET' }, { read: async () => { throw new Error('storage'); } }, services);
  assert.equal(failed.status, 503);
}

async function checkAtomicStore() {
  const records = new Map();
  let transactions = Promise.resolve();
  const storage = {
    get: async key => clone(records.get(key)),
    put: async (key, value) => { records.set(key, clone(value)); },
    transaction(work) { const next = transactions.then(() => work(storage)); transactions = next.catch(() => {}); return next; }
  };
  let legacy = { items: [item('a'), item('b')] };
  const state = { storage, blockConcurrencyWhile: callback => callback() };
  const env = { CHECKS: { get: async () => clone(legacy) } };
  const object = new ChecklistStore(state, env);
  const results = await Promise.all(['a', 'b'].map(id => object.fetch(request({ op: 'check', id, checked: true }))));
  assert.deepEqual(results.map(result => result.status), [200, 200]);
  assert.deepEqual(records.get('document').items.map(entry => entry.checked), [true, true], 'Atomic adapter preserves both concurrent edits');
  legacy = { items: [item('old')] };
  const restarted = new ChecklistStore(state, env);
  const response = await restarted.fetch({ method: 'GET' });
  assert.deepEqual(clone((await response.json()).items).map(entry => entry.id), ['a', 'b'], 'A restart does not import old KV over authoritative data');
  const { handleChecklist } = load(path.join(root, 'worker.js'));
  let forwarded = false;
  await handleChecklist({ method: 'GET' }, { CHECKLIST_STORE: {
    idFromName: name => { assert.equal(name, 'shared-checklist'); return 'id'; },
    get: () => ({ fetch: async () => { forwarded = true; return new Response('{}'); } })
  } });
  assert.equal(forwarded, true);
}

async function main() {
  for (const directory of ['public', 'server']) {
    for (const filename of moduleFiles(path.join(root, directory))) {
      new vm.Script(compileModule(fs.readFileSync(filename, 'utf8')), { filename });
    }
  }
  for (const name of ['js/checklist/checklist-model.js', 'js/checklist/checklist-controller.js', 'js/shared/checklist-rules.js', 'js/areas/area-state.js', 'js/walk-map/walk-map-layout.js']) {
    assert.doesNotMatch(fs.readFileSync(path.join(root, 'public', name), 'utf8'), /\b(document|window|localStorage)\s*\.|\bfetch\s*\(/);
  }
  checkRules();
  checkMaps();
  await checkOfflineReload(); await checkWriteQueue(); await checkReadOrdering();
  await checkInitialSeedFailure();
  await checkGatewayPacing(); await checkHttpAndKV(); await checkAtomicStore();
  console.log('PASS: domain boundaries, offline reload/replay, serialized checks/edits, stale reads, KV pacing, HTTP validation and atomic-store concurrency/import');
}
module.exports = main();
