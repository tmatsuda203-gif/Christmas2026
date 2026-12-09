const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createModuleLoader, compileModule, moduleFiles } = require('./module_harness.cjs');
const root = path.join(__dirname, '..');
const load = createModuleLoader(vm.createContext({ Response, URL, TextEncoder, crypto: { randomUUID: () => '12345678-test' }, setTimeout, clearTimeout }));
const { createChecklistController } = load(path.join(root, 'public/js/checklist/checklist-controller.js'));
const { createChecklistCache, createChecklistGateway } = load(path.join(root, 'public/js/checklist/checklist-adapters.js'));
const { orderChecklistItems } = load(path.join(root, 'public/js/checklist/checklist-model.js'));
const { applyChecklistOperation, pickCharacter } = load(path.join(root, 'server/checklist/checklist-domain.js'));
const { handleChecklistRequest } = load(path.join(root, 'server/checklist/checklist-http.js'));
const { createKVChecklistRepository } = load(path.join(root, 'server/checklist/checklist-kv.js'));
const { ChecklistStore } = load(path.join(root, 'server/checklist/checklist-object.js'));
const { applyScheduleOperation } = load(path.join(root, 'server/schedule/schedule-domain.js'));
const { handleScheduleRequest } = load(path.join(root, 'server/schedule/schedule-http.js'));
const { createKVScheduleRepository } = load(path.join(root, 'server/schedule/schedule-kv.js'));
const { createScheduleController } = load(path.join(root, 'public/js/schedule/schedule-controller.js'));
const { createScheduleCache, createScheduleGateway } = load(path.join(root, 'public/js/schedule/schedule-adapters.js'));
const { buildWalkMap } = load(path.join(root, 'public/js/walk-map/walk-map-layout.js'));
const { normalizeTabelogUrl, parseTabelogStore } = load(path.join(root, 'server/tabelog/tabelog-store.js'));
const { handleTabelogRequest, fetchTabelogPage, createKVTabelogCache } = load(path.join(root, 'server/tabelog/tabelog-http.js'));
const { applyDayPlan, applyDayPlanAvatar, applyDayPlanMark, applyDayPlanReset, applyDayStore, applyDayStoreSeed } = load(path.join(root, 'server/day-plans/day-plans-domain.js'));
const { handleDayPlansRequest } = load(path.join(root, 'server/day-plans/day-plans-http.js'));
const { createKVDayPlansRepository } = load(path.join(root, 'server/day-plans/day-plans-kv.js'));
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

// Each item has a part for each of the two people; it is checked once no one has anything left.
async function checkPeopleParts() {
  const ok = (items, operation) => {
    const result = applyChecklistOperation(items, operation, services);
    assert.equal(result.status, 200, JSON.stringify(result.error));
    return clone(result.items);
  };
  const [first, second] = ['reindeer', 'snowman'];
  // An item saved before the parts were kept takes its old tick for both.
  let items = ok([item('old'), { ...item('ticked'), checked: true }], { op: 'mark', id: 'old', person: first, state: 'done' });
  assert.deepEqual(items[0].people, { [first]: 'done', [second]: 'todo' });
  assert.equal(items[0].checked, false, 'One part done of two is not checked');
  assert.deepEqual(items[1].people, { [first]: 'done', [second]: 'done' });
  items = ok(items, { op: 'mark', id: 'old', person: second, state: 'skip' });
  assert.equal(items[0].checked, true, 'One done and the other not theirs is checked');
  items = ok(items, { op: 'mark', id: 'old', person: first, state: 'skip' });
  assert.equal(items[0].checked, true, 'Nothing left for anyone is checked');
  // The list page's tick: every part to do is done; unticked, every done part is to do again.
  items = ok(items, { op: 'add', text: 'new', area: 'all', people: { [first]: 'todo', [second]: 'skip' } });
  assert.deepEqual(items.at(-1).people, { [first]: 'todo', [second]: 'skip' });
  items = ok(items, { op: 'check', id: items.at(-1).id, checked: true });
  assert.deepEqual(items.at(-1).people, { [first]: 'done', [second]: 'skip' });
  assert.equal(items.at(-1).checked, true);
  items = ok(items, { op: 'check', id: items.at(-1).id, checked: false });
  assert.deepEqual(items.at(-1).people, { [first]: 'todo', [second]: 'skip' });
  // A new say on who: a done part stays done; the words alone leave the parts as they are.
  items = ok(items, { op: 'mark', id: 'ticked', person: second, state: 'skip' });
  items = ok(items, { op: 'edit', id: 'ticked', text: 'renamed', area: 'all' });
  assert.deepEqual(items[1].people, { [first]: 'done', [second]: 'skip' });
  items = ok(items, { op: 'edit', id: 'ticked', text: 'renamed', area: 'all', people: { [first]: 'todo', [second]: 'todo' } });
  assert.deepEqual(items[1].people, { [first]: 'done', [second]: 'todo' });
  assert.equal(applyChecklistOperation(items, { op: 'mark', id: 'old', person: 'elf', state: 'done' }, services).status, 400);
  assert.equal(applyChecklistOperation(items, { op: 'mark', id: 'old', person: first, state: 'maybe' }, services).status, 400);
  assert.equal(applyChecklistOperation(items, { op: 'add', text: 'x', area: 'all', people: { [first]: 'done' } }, services).status, 400);
  assert.equal(applyChecklistOperation(items, { op: 'mark', id: 'old', person: first, state: 'skip' }, services).changed, false);

  // A part marked offline is shown at once, kept across a reload, and sent when connected.
  const { cache } = memoryCache();
  let server = [item('a')];
  let offline = true;
  const gateway = {
    read: async () => ({ ok: true, items: clone(server) }),
    write: async body => {
      if (offline) throw new Error('offline');
      server = clone(applyChecklistOperation(server, body, services).items);
      return { ok: true, items: clone(server) };
    }
  };
  const page = createChecklistController({ seedItems: [], cache, gateway });
  offline = false; await page.pull(); offline = true;
  page.mark('a', first, 'done'); page.check('a', true); page.mark('a', second, 'skip'); await settle();
  assert.deepEqual(clone(page.snapshot().items[0].people), { [first]: 'done', [second]: 'skip' }, 'Unsent ticks are laid over in order');
  const reloaded = createChecklistController({ seedItems: [], cache, gateway });
  assert.deepEqual(clone(reloaded.snapshot().items[0].people), { [first]: 'done', [second]: 'skip' }, 'Unsent marks survive a reload');
  offline = false; await reloaded.pull();
  assert.deepEqual(server[0].people, { [first]: 'done', [second]: 'skip' });
  assert.equal(cache.load().pendingChecks.length, 0);
}

// A page without the list in its markup (the day builder) reads the seed only if the server has none.
async function checkLazySeed() {
  let reads = 0;
  const writes = [];
  const lazy = (server, seedFails = false) => createChecklistController({
    seedItems: async () => { reads += 1; if (seedFails) throw new Error('list page unavailable'); return [item('seeded')]; },
    cache: memoryCache().cache, gateway: {
      read: async () => ({ ok: true, items: server }),
      write: async body => { writes.push(body); return { ok: true, items: clone(body.items) }; }
    }
  });
  const existing = lazy([item('shared')]);
  assert.deepEqual(clone(existing.snapshot().items), [], 'Nothing is shown from a seed before the server answers');
  await existing.pull();
  assert.equal(reads, 0, 'A list already on the server is not seeded again');
  assert.equal(existing.snapshot().items[0].id, 'shared');
  const fresh = lazy(null);
  await fresh.pull();
  assert.equal(reads, 1);
  assert.deepEqual(clone(writes), [{ op: 'seed', items: [item('seeded')] }]);
  assert.equal(fresh.snapshot().online, true);
  const unreadable = lazy(null, true);
  await unreadable.pull();
  assert.equal(writes.length, 1, 'An unreadable seed is never sent as an empty list');
  assert.equal(unreadable.snapshot().online, false);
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
    for (const card of config.cards || []) {
      assert.equal([card, ...card.rows].some(entry => 'time' in entry), false, `${area}: map cards do not repeat schedule times`);
    }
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

const stop = (id, time, extra = {}) => ({ id, time, label: id, icon: 'clock', ...extra });

function checkScheduleRules() {
  const newId = () => 'roppongi-plan-new';
  const seeded = applyScheduleOperation({}, { op: 'seed', area: 'roppongi', stops: [
    stop('late', '18:00', { target: 'late' }), stop('early', '15:00'), stop('early', '16:00'), stop('Bad', '15:30'),
    stop('night', '25:00'), { ...stop('long', '15:10'), label: 'x'.repeat(13) }, { ...stop('icon', '15:20'), icon: 'rocket' }
  ] }, { newId });
  assert.deepEqual(clone(seeded.areas.roppongi).map(entry => entry.id), ['early', 'late'], 'Seeds drop invalid stops and sort by time');
  assert.equal(seeded.areas.roppongi[1].target, 'late');
  const again = applyScheduleOperation(seeded.areas, { op: 'seed', area: 'roppongi', stops: [] }, { newId });
  assert.equal(again.changed, false, 'A later seed never overwrites the shared schedule');
  assert.equal(applyScheduleOperation({}, { op: 'add', area: 'roppongi', time: '15:00', label: 'a', icon: 'clock' }, { newId }).status, 409);
  assert.equal(applyScheduleOperation({}, { op: 'seed', area: 'nowhere', stops: [] }, { newId }).status, 400);
  assert.equal(applyScheduleOperation(null, null, { newId }).status, 400);
  const before = JSON.stringify(seeded.areas);
  const added = applyScheduleOperation(seeded.areas, { op: 'add', area: 'roppongi', time: '17:00', label: ' 夜景 ', icon: 'lights', target: 'late' }, { newId });
  assert.deepEqual(clone(added.areas.roppongi).map(entry => entry.id), ['early', 'roppongi-plan-new', 'late']);
  assert.deepEqual(clone(added.areas.roppongi[1]), { id: 'roppongi-plan-new', time: '17:00', label: '夜景', icon: 'lights' }, 'Added stops never link to a section');
  assert.equal(JSON.stringify(seeded.areas), before, 'Rules do not mutate the saved snapshot');
  const edited = applyScheduleOperation(added.areas, { op: 'edit', area: 'roppongi', id: 'late', time: '14:00', label: 'ディナー', icon: 'dinner', target: 'x' }, { newId });
  assert.deepEqual(clone(edited.areas.roppongi[0]), { id: 'late', time: '14:00', label: 'ディナー', icon: 'dinner', target: 'late' }, 'Editing keeps the section link and re-sorts');
  assert.equal(applyScheduleOperation(added.areas, { op: 'edit', area: 'roppongi', id: 'missing', time: '14:00', label: 'a', icon: 'clock' }, { newId }).status, 404);
  assert.equal(applyScheduleOperation(added.areas, { op: 'edit', area: 'roppongi', id: 'late', time: '9:00', label: 'a', icon: 'clock' }, { newId }).status, 400);
  assert.equal(applyScheduleOperation(added.areas, { op: 'delete', area: 'roppongi', id: 'missing' }, { newId }).changed, false);
  assert.deepEqual(clone(applyScheduleOperation(added.areas, { op: 'delete', area: 'roppongi', id: 'early' }, { newId }).areas.roppongi).map(entry => entry.id), ['roppongi-plan-new', 'late']);
  const full = { roppongi: Array.from({ length: 10 }, (_value, index) => stop(`s${index}`, '15:00')) };
  assert.equal(applyScheduleOperation(full, { op: 'add', area: 'roppongi', time: '15:00', label: 'a', icon: 'clock' }, { newId }).status, 400);
}

async function checkScheduleHttpAndKV() {
  let stored = null;
  let puts = 0;
  const repository = createKVScheduleRepository({
    get: async key => { assert.equal(key, 'schedule'); return clone(stored); },
    put: async (key, value) => { assert.equal(key, 'schedule'); puts++; stored = JSON.parse(value); }
  });
  const ids = [];
  const scheduleServices = { newId: area => { ids.push(area); return `${area}-plan-test`; } };
  assert.equal((await handleScheduleRequest({ method: 'PUT' }, repository, scheduleServices)).status, 405);
  assert.equal((await handleScheduleRequest({ method: 'GET' }, null, scheduleServices)).status, 503);
  const empty = await (await handleScheduleRequest({ method: 'GET' }, repository, scheduleServices)).json();
  assert.deepEqual(clone(empty.areas), {}, 'An empty store reads as no saved areas');
  assert.equal(empty.writeIntervalMs, 1100);
  await handleScheduleRequest(request({ op: 'seed', area: 'roppongi', stops: [stop('a', '15:00')] }), repository, scheduleServices);
  assert.equal(puts, 1);
  await handleScheduleRequest(request({ op: 'seed', area: 'roppongi', stops: [] }), repository, scheduleServices);
  assert.equal(puts, 1, 'An unchanged seed does not write');
  const added = await handleScheduleRequest(request({ op: 'add', area: 'roppongi', time: '16:00', label: 'b', icon: 'cafe' }), repository, scheduleServices);
  assert.equal(added.status, 200);
  assert.deepEqual(ids, ['roppongi']);
  assert.deepEqual(stored.areas.roppongi.map(entry => entry.id), ['a', 'roppongi-plan-test']);
  const invalid = await handleScheduleRequest(request({ op: 'edit', area: 'roppongi', id: 'a', time: 'x', label: 'b', icon: 'cafe' }), repository, scheduleServices);
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).areas.roppongi.length, 2, 'Errors return the current schedule');
  assert.equal((await handleScheduleRequest({ method: 'POST', json: async () => { throw new Error('json'); } }, repository, scheduleServices)).status, 400);
  const failed = await handleScheduleRequest({ method: 'GET' }, { read: async () => { throw new Error('storage'); } }, scheduleServices);
  assert.equal(failed.status, 503);
  // Production was seeded once with the old single 'transfer' arrow.
  const legacy = { areas: {
    jingugaien: [{ id: 'jingugaien-transfer-title', time: '16:15', label: '表参道へ', icon: 'transfer', target: 'jingugaien-transfer-title' }],
    'tatsumi-odaiba': [{ id: 'tatsumi-odaiba-transfer-title', time: '15:45', label: 'タクシー', icon: 'transfer', target: 'tatsumi-odaiba-transfer-title' }]
  } };
  const legacyRepository = createKVScheduleRepository({ get: async () => clone(legacy), put: async (_key, value) => { legacy.saved = JSON.parse(value); } });
  const upgraded = clone(await legacyRepository.read());
  assert.deepEqual([upgraded.jingugaien[0].icon, upgraded['tatsumi-odaiba'][0].icon], ['walk', 'car'], 'Old transfer stops read as the matching vehicle');
  await handleScheduleRequest(request({ op: 'edit', area: 'tatsumi-odaiba', id: 'tatsumi-odaiba-transfer-title', time: '15:50', label: 'タクシー', icon: 'car' }), legacyRepository, scheduleServices);
  assert.equal(legacy.saved.areas.jingugaien[0].icon, 'walk', 'The next write stores upgraded icons');
  const { handleSchedule } = load(path.join(root, 'worker.js'));
  const response = await handleSchedule({ method: 'GET' }, { CHECKS: { get: async () => ({ areas: { roppongi: [stop('a', '15:00')] } }) } });
  assert.deepEqual(clone((await response.json()).areas.roppongi).map(entry => entry.id), ['a'], 'The schedule shares the existing KV binding');
}

async function checkScheduleController() {
  const values = new Map();
  const cache = createScheduleCache(() => ({ getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }));
  let server = {};
  let offline = false;
  const requests = [];
  const replies = [];
  const gateway = {
    read: async () => { if (offline) throw new Error('offline'); return { ok: true, areas: clone(server) }; },
    write: body => { requests.push(body); return new Promise(resolve => replies.push(() => {
      const result = applyScheduleOperation(server, body, { newId: area => `${area}-plan-1` });
      server = clone(result.areas);
      resolve({ ok: result.status === 200, areas: clone(server) });
    })); }
  };
  const controller = createScheduleController({ gateway, cache });
  let changes = 0;
  controller.subscribe(() => changes++);
  controller.register('roppongi', [stop('meeting', '15:00', { target: 'meeting' })]);
  assert.equal(requests.length, 0, 'Nothing is seeded before the server has been read');
  assert.equal(controller.snapshot('roppongi').stops[0].id, 'meeting', 'The page markup shows before the server answers');
  assert.equal(controller.snapshot('roppongi').editable, false);
  await controller.pull();
  assert.deepEqual(clone(requests), [{ op: 'seed', area: 'roppongi', stops: [stop('meeting', '15:00', { target: 'meeting' })] }]);
  controller.register('roppongi', [stop('meeting', '15:00')]);
  assert.equal(requests.length, 1, 'A seed in flight is not sent twice');
  replies.shift()(); await settle();
  assert.equal(controller.snapshot('roppongi').editable, true);
  const edit = controller.edit({ op: 'edit', area: 'roppongi', id: 'meeting', time: '14:30', label: '集合', icon: 'meeting' });
  const add = controller.edit({ op: 'add', area: 'roppongi', time: '14:00', label: 'お茶', icon: 'cafe' });
  await settle();
  assert.deepEqual(clone(controller.snapshot('roppongi').stops).map(entry => [entry.time, entry.label, Boolean(entry.pending)]),
    [['14:00', 'お茶', true], ['14:30', '集合', false]], 'Unsent edits show at once, sorted by time');
  assert.equal(controller.snapshot('roppongi').saving, true);
  assert.equal(requests.length, 2, 'Writes are sent one at a time');
  await controller.pull();
  assert.equal(controller.snapshot('roppongi').stops.length, 2, 'A read during writes does not replace optimistic edits');
  replies.shift()(); await edit; await settle();
  replies.shift()(); await add;
  assert.deepEqual(clone(server.roppongi).map(entry => entry.id), ['roppongi-plan-1', 'meeting']);
  assert.deepEqual(clone(controller.snapshot('roppongi').stops).map(entry => entry.id), ['roppongi-plan-1', 'meeting']);
  assert.equal(controller.snapshot('roppongi').saving, false);
  const failed = controller.edit({ op: 'edit', area: 'roppongi', id: 'meeting', time: '14:30', label: '', icon: 'meeting' });
  await settle(); replies.shift()(); await failed;
  assert.match(controller.snapshot('roppongi').message, /保存できなかった/);
  assert.equal(controller.snapshot('roppongi').stops[1].label, '集合', 'A rejected edit is undone');
  assert.ok(changes > 0);

  const reloaded = createScheduleController({ gateway, cache });
  reloaded.register('roppongi', [stop('meeting', '15:00', { target: 'meeting' })]);
  assert.equal(reloaded.snapshot('roppongi').stops[1].time, '14:30', 'A reload shows the last shared times before the network answers');
  offline = true;
  await reloaded.pull();
  assert.equal(reloaded.snapshot('roppongi').editable, false, 'Editing is offered only while connected');
  await reloaded.edit({ op: 'delete', area: 'roppongi', id: 'meeting' });
  assert.equal(requests.length, 4, 'Offline edits are not queued');
  values.set('christmas2026-schedule', '{"version":1,"areas":{"roppongi":[{"id":"x"}]}}');
  assert.equal(cache.load(), null, 'An invalid cached schedule is ignored');
}

async function checkScheduleGateway() {
  let clock = 0;
  const timestamps = [];
  const gateway = createScheduleGateway(async (url, options) => {
    assert.equal(url, '/api/schedule');
    if (options.method === 'POST') timestamps.push(clock);
    return new Response(JSON.stringify({ areas: {}, writeIntervalMs: 1100 }), { status: 200 });
  }, { now: () => clock, delay: async ms => { clock += ms; } });
  await gateway.read();
  await Promise.all([gateway.write({ op: 'seed' }), gateway.write({ op: 'seed' })]);
  assert.deepEqual(timestamps, [0, 1100], 'Schedule writes respect the KV interval');
  const old = createScheduleGateway(async () => new Response(JSON.stringify({ areas: { jingugaien: [stop('jingugaien-transfer-title', '16:15', { label: '電車で表参道', icon: 'transfer' })] } }), { status: 200 }));
  assert.equal((await old.read()).areas.jingugaien[0].icon, 'train', 'An old server response is upgraded instead of rejected');
  const values = new Map([['christmas2026-schedule', JSON.stringify({ version: 1, areas: { roppongi: [stop('a', '15:00', { icon: 'transfer' })] } })]]);
  const cache = createScheduleCache(() => ({ getItem: key => values.get(key) ?? null, setItem() {} }));
  assert.equal(cache.load().roppongi[0].icon, 'walk', 'An old browser cache is upgraded');
  const broken = createScheduleGateway(async () => new Response('{"areas":[]}', { status: 200 }));
  await assert.rejects(broken.read(), /Invalid schedule response/);
}

// The day builder (public/day/day-builder.html): Tabelog link bubbles and the two people's plans.
async function checkDayBuilderApis() {
  const base = 'https://tabelog.com/tokyo/A1317/A131708/13184730/';
  const page = '<meta property="og:image" content="https://tblg.k-img.com/a.jpg?t=1&amp;v=2">'
    + '<script type="application/ld+json">{"@type":"Restaurant","name":"テスト &amp; バー","servesCuisine":"カフェ",'
    + '"aggregateRating":{"ratingValue":"3.52"},"geo":{"latitude":35.61,"longitude":139.63},'
    + '"address":{"addressLocality":"世田谷区","streetAddress":"玉川1-1-1"},"priceRange":"￥3,000","review":[{"reviewBody":"口コミ"}]}</script>'
    + '<p class="pr-comment-title">窓辺で&nbsp;パフェ</p><span class="pr-comment__first">果物を<b>たっぷり</b>。<br></span>';
  assert.equal(normalizeTabelogUrl('https://s.tabelog.com/tokyo/A1317/A131708/13184730/dtlmenu/'), base);
  assert.equal(normalizeTabelogUrl('https://tabelog.com.evil.example/tokyo/A1317/A131708/13184730/'), null);
  assert.deepEqual(clone(parseTabelogStore(page, base)), {
    url: base, name: 'テスト & バー', cuisine: 'カフェ', rating: 3.52, lat: 35.61, lng: 139.63,
    address: '世田谷区 玉川1-1-1', photo: 'https://tblg.k-img.com/a.jpg?t=1&v=2', comment: '窓辺で パフェ 果物を たっぷり 。'
  }, 'Store data only: no reviews, no prices');
  const values = new Map();
  const kv = { get: async key => values.has(key) ? JSON.parse(values.get(key)) : null, put: async (key, value) => { values.set(key, value); } };
  let fetches = 0;
  const deps = { fetchPage: async () => { fetches++; return page; }, cache: createKVTabelogCache(kv) };
  const ask = url => handleTabelogRequest({ method: 'GET', url: `https://site.example/api/tabelog?url=${encodeURIComponent(url)}` }, deps);
  assert.equal((await ask('https://example.com/')).status, 400);
  assert.equal((await ask(base)).status, 200);
  assert.equal((await (await ask(base)).json()).store.name, 'テスト & バー');
  assert.equal(fetches, 1, 'A store page is read once and then served from KV');
  assert.equal((await handleTabelogRequest({ method: 'POST', url: 'https://site.example/api/tabelog' }, deps)).status, 405);
  const refused = await handleTabelogRequest({ method: 'GET', url: `https://site.example/api/tabelog?url=${encodeURIComponent(base.replace('13184730', '13184731'))}` }, {
    fetchPage: url => fetchTabelogPage(url, async () => ({ ok: false, status: 403, url, headers: new Map(), text: async () => '' })), cache: null
  });
  assert.equal(refused.status, 502);
  assert.equal((await refused.json()).reason, 'tabelog-403', 'A refusal by Tabelog is named, so it can be told from a network fault');
  await assert.rejects(fetchTabelogPage(base, async () => ({ ok: true, url: 'https://evil.example/', headers: new Map(), text: async () => page })), /redirect/);

  const planValues = new Map();
  const planKV = { get: async key => planValues.has(key) ? JSON.parse(planValues.get(key)) : null, put: async (key, value) => { planValues.set(key, value); } };
  const repository = createKVDayPlansRepository(planKV);
  const post = body => handleDayPlansRequest({ method: 'POST', text: async () => JSON.stringify(body) }, repository);
  const store = { id: 'roppongi-cafe-1', name: 'HARBS', area: 'roppongi', photo: 'media/x.webp' };
  assert.deepEqual(clone((await (await handleDayPlansRequest({ method: 'GET' }, repository)).json()).plans), { reindeer: null, snowman: null });
  const saved = await (await post({ role: 'snowman', avatar: 'elf', name: 'ゆき', plan: { area: 'roppongi', cafe: store, dinner: { ...store, id: 'tabelog-1', url: 'https://tabelog.com/x/' } } })).json();
  assert.equal(saved.plans.snowman.plan.dinner.url, 'https://tabelog.com/x/');
  assert.equal(saved.plans.snowman.name, undefined, 'Names are no longer kept');
  assert.equal((await post({ role: 'santa', avatar: 'elf' })).status, 400);
  assert.equal((await post({ role: 'reindeer', avatar: 'santa' })).status, 400, 'Only the known characters');
  assert.equal((await post({ role: 'reindeer' })).status, 400, 'A character is required');
  assert.equal((await post({ role: 'reindeer', avatar: 'tree', plan: { area: 'roppongi', cafe: store, dinner: { ...store, url: 'https://evil.example/' } } })).status, 400);
  const takenAvatar = await post({ role: 'reindeer', avatar: 'elf', plan: null });
  assert.equal(takenAvatar.status, 409, "The other person's character cannot be taken");
  assert.equal((await takenAvatar.json()).plans.snowman.avatar, 'elf', 'A refusal sends the plans back');
  assert.equal((await post({ role: 'snowman', avatar: 'tree', plan: null })).status, 409, 'A slot keeps its character');
  assert.equal((await post({ role: 'snowman', avatar: 'elf', plan: saved.plans.snowman.plan })).status, 200, 'The same character saves again');
  assert.equal((await handleDayPlansRequest({ method: 'POST', text: async () => 'x'.repeat(17000) }, repository)).status, 413);
  assert.equal((await handleDayPlansRequest({ method: 'PUT' }, repository)).status, 405);
  assert.equal(JSON.parse(planValues.get('day-plans')).plans.snowman.avatar, 'elf');
  const before = { reindeer: null, snowman: null };
  applyDayPlan(before, { role: 'reindeer', avatar: 'tree' });
  assert.equal(before.reindeer, null, 'Plans are replaced, never mutated');
  const legacy = { reindeer: null, snowman: { name: 'ゆき', plan: null } };
  assert.equal(applyDayPlan(legacy, { role: 'reindeer', avatar: 'snowman' }).status, 200, 'A plan saved before characters holds none');
  assert.equal(applyDayPlan(legacy, { role: 'snowman', avatar: 'tree' }).status, 200, 'Its person chooses one');
  const reset = applyDayPlanReset({ reindeer: null, snowman: { avatar: 'elf', plan: null } }, { role: 'snowman' });
  assert.deepEqual(clone(reset.plans.snowman), { reset: 1, plan: null }, 'A reset drops the character and plan');
  const chosenAgain = applyDayPlan(reset.plans, { role: 'snowman', avatar: 'tree', plan: null });
  assert.equal(chosenAgain.plans.snowman.reset, 1, 'The reset count stays through later saves');
  assert.equal(applyDayPlanReset(chosenAgain.plans, { role: 'snowman' }).plans.snowman.reset, 2);
  assert.equal(applyDayPlanReset({}, { role: 'santa' }).status, 400);
  // Hearts and bookings: kept with the slot through later saves, cleared by starting over.
  const liked = applyDayPlanMark(chosenAgain.plans, { op: 'mark', role: 'snowman', kind: 'likes', id: 'tabelog-13274556', on: true });
  assert.deepEqual(clone(liked.plans.snowman.likes), ['tabelog-13274556']);
  const booked = applyDayPlanMark(liked.plans, { op: 'mark', role: 'snowman', kind: 'reserved', id: 'roppongi', on: true });
  const walkIn = applyDayPlanMark(booked.plans, { op: 'mark', role: 'snowman', kind: 'walkin', id: 'tabelog-13222028', on: true });
  const markedSave = applyDayPlan(walkIn.plans, { role: 'snowman', avatar: 'tree', plan: null });
  assert.deepEqual(clone([markedSave.plans.snowman.likes, markedSave.plans.snowman.reserved, markedSave.plans.snowman.walkin]),
    [['tabelog-13274556'], ['roppongi'], ['tabelog-13222028']], 'Marks stay through a save');
  const unliked = applyDayPlanMark(markedSave.plans, { op: 'mark', role: 'snowman', kind: 'likes', id: 'tabelog-13274556', on: false });
  assert.deepEqual(clone(unliked.plans.snowman.likes), []);
  assert.equal(applyDayPlanMark(markedSave.plans, { op: 'mark', role: 'snowman', kind: 'likes', id: 'a b', on: true }).status, 400);
  assert.equal(applyDayPlanMark(markedSave.plans, { op: 'mark', role: 'snowman', kind: 'notes', id: 'x', on: true }).status, 400);
  assert.equal(applyDayPlanMark(markedSave.plans, { op: 'mark', role: 'snowman', kind: 'likes', id: 'x', on: 'yes' }).status, 400);
  assert.equal(applyDayPlanMark({ reindeer: null }, { op: 'mark', role: 'reindeer', kind: 'likes', id: 'x', on: true }).status, 409, 'A slot without a character has no marks');
  assert.equal(applyDayPlanReset(markedSave.plans, { role: 'snowman' }).plans.snowman.likes, undefined, 'Starting over clears marks');
  // Choosing a character again: only from the one held, never the other person's; plan and marks stay.
  const pair = { reindeer: { avatar: 'elf', plan: null, likes: ['x'] }, snowman: { avatar: 'tree', plan: null } };
  const changed = applyDayPlanAvatar(pair, { op: 'change-avatar', role: 'reindeer', from: 'elf', avatar: 'polarbear' });
  assert.deepEqual(clone(changed.plans.reindeer), { avatar: 'polarbear', plan: null, likes: ['x'] });
  assert.equal(applyDayPlanAvatar(pair, { op: 'change-avatar', role: 'reindeer', from: 'reindeer', avatar: 'polarbear' }).status, 409, 'Only from the character held');
  assert.equal(applyDayPlanAvatar(pair, { op: 'change-avatar', role: 'reindeer', from: 'elf', avatar: 'tree' }).status, 409, "Never the other person's");
  assert.equal(applyDayPlanAvatar(pair, { op: 'change-avatar', role: 'reindeer', from: 'elf', avatar: 'santa' }).status, 400);
  assert.equal(applyDayPlanAvatar({ reindeer: null }, { op: 'change-avatar', role: 'reindeer', from: null, avatar: 'elf' }).status, 409);
  const many = Array.from({ length: 25 }, (_, i) => `s${i}`).reduce((plans, id) =>
    applyDayPlanMark(plans, { op: 'mark', role: 'snowman', kind: 'likes', id, on: true }).plans, markedSave.plans);
  assert.equal(many.snowman.likes.length, 20, 'Marks are kept short');
  const first = await handleDayPlansRequest({ method: 'GET' }, repository);
  const tag = first.headers.get('ETag');
  assert.ok(tag, 'The plans carry a tag');
  assert.equal((await handleDayPlansRequest({ method: 'GET', headers: new Headers({ 'If-None-Match': tag }) }, repository)).status, 304, 'Unchanged plans send no body');
  const markReply = await (await post({ op: 'mark', role: 'snowman', kind: 'likes', id: 'roppongi', on: true })).json();
  assert.deepEqual(clone(markReply.plans.snowman.likes), ['roppongi'], 'The API sets a mark');
  assert.equal((await handleDayPlansRequest({ method: 'GET', headers: new Headers({ 'If-None-Match': tag }) }, repository)).status, 200, 'A change is sent again');
  const resetReply = await (await post({ op: 'reset-person', role: 'snowman' })).json();
  assert.equal(resetReply.plans.snowman.avatar, undefined, 'The API resets a person');
  assert.equal(resetReply.plans.snowman.reset, 1);
  assert.equal((await post({ role: 'snowman', avatar: 'elf', plan: null })).status, 200, 'and they choose again');

  // The shared stores: added from Tabelog links, seen and removed by both people.
  const shop = n => ({ id: `tabelog-1318${String(n).padStart(4, '0')}`, url: `https://tabelog.com/tokyo/A1307/A130701/1318${String(n).padStart(4, '0')}/`,
    name: `店${n}`, scene: 'cafe', area: 'roppongi', photo: 'https://tblg.k-img.com/x.jpg', rating: 3.5, km: .4, station: '六本木交差点' });
  const added = await (await post({ op: 'add-store', store: { ...shop(1), review: '口コミ' } })).json();
  assert.equal(added.stores.length, 1);
  assert.equal(added.stores[0].review, undefined, 'Only known store fields are kept');
  assert.equal(added.plans.snowman.avatar, 'elf', 'A store change keeps the plans');
  assert.equal((await post({ op: 'add-store', store: { ...shop(2), url: 'https://evil.example/' } })).status, 400);
  for (let n = 2; n <= 10; n++) assert.equal((await post({ op: 'add-store', store: shop(n) })).status, 200);
  const eleventh = await post({ op: 'add-store', store: shop(11) });
  assert.equal(eleventh.status, 409, 'At most ten ornaments in one step');
  assert.equal((await post({ op: 'add-store', store: { ...shop(11), scene: 'dinner' } })).status, 200);
  assert.equal((await post({ op: 'move-store', id: shop(11).id, scene: 'cafe' })).status, 409);
  assert.equal((await (await post({ op: 'remove-store', id: shop(1).id })).json()).stores.length, 10);
  const moved = await (await post({ op: 'move-store', id: shop(11).id, scene: 'cafe' })).json();
  assert.equal(moved.stores.find(entry => entry.id === shop(11).id).scene, 'cafe');
  const read = await (await handleDayPlansRequest({ method: 'GET' }, repository)).json();
  assert.equal(read.stores.length, 10);
  assert.equal(read.plans.snowman.avatar, 'elf');
  assert.equal(JSON.parse(planValues.get('day-plans')).stores.length, 10, 'Stores live in the same KV entry as the plans');
  const storesBefore = [shop(1)];
  applyDayStore(storesBefore, { op: 'remove-store', id: shop(1).id });
  assert.equal(storesBefore.length, 1, 'Stores are replaced, never mutated');

  // The limit is per area: another area's cafes are counted on their own.
  assert.equal((await post({ op: 'add-store', store: { ...shop(12), area: 'marunouchi' } })).status, 200);
  // The area pages' listed stores: each id is added once, so a removed one does not come back.
  const listed = [shop(20), { ...shop(21), scene: 'dinner' }].map(store => ({ ...store, area: 'futakotamagawa' }));
  const seeded = await (await post({ op: 'seed-stores', stores: listed })).json();
  assert.ok(seeded.stores.some(entry => entry.id === shop(20).id) && seeded.seeded.includes(shop(21).id));
  await post({ op: 'remove-store', id: shop(20).id });
  const again = await (await post({ op: 'seed-stores', stores: listed })).json();
  assert.ok(!again.stores.some(entry => entry.id === shop(20).id), 'A listed store someone removed stays removed');
  assert.equal(again.plans.snowman.avatar, 'elf', 'Seeding keeps the plans');
  assert.equal((await post({ op: 'seed-stores', stores: Array.from({ length: 11 }, (_, n) => shop(30 + n)) })).status, 400, 'Small batches only');
  const full = await (await post({ op: 'seed-stores', stores: [shop(41)] })).json();
  assert.ok(!full.stores.some(entry => entry.id === shop(41).id) && full.seeded.includes(shop(41).id), 'A full step skips a listed store');
  assert.deepEqual(clone(JSON.parse(planValues.get('day-plans')).seeded), clone(full.seeded), 'Seeded ids live in the same KV entry');
  const seededBefore = [shop(1)];
  applyDayStoreSeed(seededBefore, [], { op: 'seed-stores', stores: [shop(2)] });
  assert.equal(seededBefore.length, 1, 'Seeding replaces, never mutates');
}

async function main() {
  for (const directory of ['public', 'server']) {
    for (const filename of moduleFiles(path.join(root, directory))) {
      new vm.Script(compileModule(fs.readFileSync(filename, 'utf8')), { filename });
    }
  }
  for (const name of ['js/checklist/checklist-model.js', 'js/checklist/checklist-controller.js', 'js/shared/checklist-rules.js', 'js/shared/schedule-rules.js', 'js/schedule/schedule-model.js', 'js/schedule/schedule-controller.js', 'js/areas/area-state.js', 'js/walk-map/walk-map-layout.js']) {
    assert.doesNotMatch(fs.readFileSync(path.join(root, 'public', name), 'utf8'), /\b(document|window|localStorage)\s*\.|\bfetch\s*\(/);
  }
  checkRules();
  checkMaps();
  await checkOfflineReload(); await checkWriteQueue(); await checkReadOrdering();
  await checkInitialSeedFailure(); await checkLazySeed(); await checkPeopleParts();
  await checkGatewayPacing(); await checkHttpAndKV(); await checkAtomicStore();
  checkScheduleRules();
  await checkScheduleHttpAndKV(); await checkScheduleController(); await checkScheduleGateway();
  await checkDayBuilderApis();
  console.log('PASS: domain boundaries, offline reload/replay, serialized checks/edits, stale reads, KV pacing, HTTP validation, atomic-store concurrency/import, shared schedule rules/seeding/edits/KV, and day-builder Tabelog/plan APIs');
}
module.exports = main();
