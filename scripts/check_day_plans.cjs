const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createModuleLoader } = require('./module_harness.cjs');
const root = path.join(__dirname, '..');
const load = createModuleLoader(vm.createContext({ Response, URL, TextEncoder }));
const { createDayPlansSync } = load(path.join(root, 'public/lab/day-plans-sync.js'));
const { DayPlansStore } = load(path.join(root, 'server/day-plans/day-plans-object.js'));
const { handleDayPlans } = load(path.join(root, 'worker.js'));
const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
const entry = { avatar: 'elf', plan: { area: 'roppongi',
  cafe: { id: 'cafe', name: 'Cafe', area: 'roppongi', photo: '' },
  dinner: { id: 'dinner', name: 'Dinner', area: 'roppongi', photo: '' } } };
function memory() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}
function fixture(storage = memory()) {
  let online = false, status, visible, remote = { reindeer: null, snowman: null }, posts = 0;
  const make = () => createDayPlansSync({ storage, url: '/api/day-plans',
    onData: data => { visible = clone(data); }, onStatus: value => { status = value; },
    fetcher: async (_url, options) => {
      if (!online) throw new Error('offline');
      if (options.method === 'POST') {
        posts++;
        const body = JSON.parse(options.body);
        remote = { ...remote, [body.role]: { avatar: body.avatar, plan: body.plan } };
      }
      return new Response(JSON.stringify({ ok: true, plans: remote, stores: [], seeded: [] }));
    }
  });
  return { make, connect: () => { online = true; }, disconnect: () => { online = false; },
    remote: () => remote, posts: () => posts, status: () => status, visible: () => visible };
}
async function checkOutbox() {
  const f = fixture();
  let sync = f.make();
  assert.equal(await sync.save('reindeer', entry), 'pending');
  assert.equal(f.status(), 'pending', 'A network failure never reports shared success');
  sync = f.make();
  await sync.read();
  assert.equal(f.visible().plans.reindeer.plan.cafe.id, 'cafe', 'Reload restores the pending plan');
  f.connect();
  await sync.read();
  assert.equal(f.remote().reindeer.plan.cafe.id, 'cafe', 'Recovery automatically replays the outbox');
  assert.equal(f.status(), 'shared');
  assert.equal(sync.hasPending(), false);
  const posts = f.posts();
  await f.make().read();
  assert.equal(f.posts(), posts, 'A confirmed save is not resent on reload');
  f.disconnect();
  await sync.read();
  assert.equal(f.visible().plans.reindeer.plan.cafe.id, 'cafe', 'A transient read failure retains confirmed data');
  const broken = fixture({ getItem: () => null, setItem: () => { throw new Error('quota'); } });
  assert.equal(await broken.make().save('reindeer', entry), 'failed');
  assert.equal(broken.status(), 'failed');
}
async function checkOrderingAndConflict() {
  const storage = memory();
  const statuses = [];
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let calls = 0;
  const sync = createDayPlansSync({ storage, url: '/api/day-plans', onStatus: status => statuses.push(status),
    fetcher: async (_url, options) => {
      calls++;
      if (calls === 1) await gate;
      const plans = { reindeer: options.method === 'POST' ? entry : null, snowman: null };
      return new Response(JSON.stringify({ ok: true, plans }));
    }
  });
  const read = sync.read();
  const save = sync.save('reindeer', entry);
  await Promise.resolve(); await Promise.resolve();
  assert.equal(calls, 1, 'A save waits for the in-flight read');
  release(); await read; await save;
  assert.equal(calls, 2);
  assert.equal(statuses.at(-1), 'shared');
  const rejected = createDayPlansSync({ storage: memory(), url: '/', fetcher: async () =>
    new Response(JSON.stringify({ ok: false, plans: { reindeer: null, snowman: { avatar: 'elf' } } }), { status: 409 }) });
  assert.equal(await rejected.save('reindeer', entry), 'rejected');
  assert.equal(rejected.hasPending(), false, 'A rejected character is never automatically retried');
  const unavailable = createDayPlansSync({ storage: memory(), url: '/', fetcher: async () =>
    new Response(JSON.stringify({ ok: false, plans: null }), { status: 503 }) });
  assert.equal(await unavailable.save('reindeer', entry), 'pending', 'An unavailable atomic store retains the outbox');
  let visible;
  const resetStorage = memory();
  const f = fixture(resetStorage);
  await f.make().save('reindeer', entry);
  let resetPosts = 0;
  const reset = createDayPlansSync({ storage: resetStorage, url: '/', onData: data => { visible = data; },
    fetcher: async (_url, options) => {
      if (options.method === 'POST') resetPosts++;
      return new Response(JSON.stringify({ ok: true, plans: { reindeer: { reset: 1, plan: null }, snowman: null } }));
    }
  });
  await reset.read();
  assert.equal(resetPosts, 0, 'An old outbox cannot resurrect a reset plan');
  assert.equal(visible.plans.reindeer.plan.cafe.id, 'cafe', 'The unsent draft remains available for review');
}
async function checkAtomicStore() {
  const records = new Map();
  let transactions = Promise.resolve(), imports = 0;
  const storage = {
    get: async key => clone(records.get(key)),
    put: async (key, value) => records.set(key, clone(value)),
    transaction(work) {
      const next = transactions.then(() => work(storage));
      transactions = next.catch(() => {}); return next;
    }
  };
  const state = { storage, blockConcurrencyWhile: work => work() };
  const env = { CHECKS: { get: async () => { imports++; return null; } } };
  const object = new DayPlansStore(state, env);
  const post = body => object.fetch({ method: 'POST', text: async () => JSON.stringify(body) });
  const responses = await Promise.all([
    post({ role: 'reindeer', ...entry }), post({ role: 'snowman', avatar: 'tree', plan: entry.plan })
  ]);
  assert.deepEqual(responses.map(response => response.status), [200, 200]);
  assert.ok(records.get('document').plans.reindeer.plan);
  assert.ok(records.get('document').plans.snowman.plan, 'Both simultaneous saves survive');
  await post({ op: 'reset-person', role: 'reindeer' });
  assert.equal((await post({ role: 'reindeer', ...entry, expectedReset: 0 })).status, 409);
  const competing = await Promise.all([
    post({ role: 'reindeer', ...entry, expectedReset: 1 }),
    post({ op: 'change-avatar', role: 'snowman', from: 'tree', avatar: 'elf' })
  ]);
  assert.deepEqual(competing.map(response => response.status), [200, 409], 'Concurrent character selection cannot allocate the same avatar twice');
  const restarted = new DayPlansStore(state, env);
  const data = await (await restarted.fetch({ method: 'GET' })).json();
  assert.equal(imports, 1, 'A restart never imports stale KV over authoritative data');
  assert.equal(data.plans.snowman.avatar, 'tree');
  const forwarded = await handleDayPlans({ method: 'GET' }, { DAY_PLANS_STORE: {
    idFromName: name => { assert.equal(name, 'shared-day-plans'); return name; }, get: () => restarted
  } });
  assert.equal(forwarded.status, 200);
  assert.equal((await handleDayPlans({ method: 'POST' }, env)).status, 503, 'Missing atomic binding never acknowledges unsafe writes');
}
async function checkConfirmFlow() {
  const source = fs.readFileSync(path.join(root, 'public/lab/day-builder.js'), 'utf8');
  const code = source.slice(source.indexOf('async function confirmPlan()'), source.indexOf('// revealIn: after a blizzard'));
  for (const reduced of [true, false]) for (const result of ['shared', 'pending', 'failed', 'rejected']) {
    let opened = 0, spoken = '', depth = null;
    const button = { disabled: false };
    const context = vm.createContext({ state: { role: 'reindeer', saveStatus: result },
      planSnapshot: () => entry.plan, avatarOf: () => 'elf', $: () => button,
      savePlan: async () => ['shared', 'pending'].includes(result),
      reduceMotion: { matches: reduced }, renderTree: () => {}, openAxes: () => { opened++; },
      snowInDepth: () => false,
      blowBlizzard: async ({ ready, onCover, depth: inDepth }) => { depth = inDepth; await ready; onCover({ revealIn: 0 }); },
      announce: text => { spoken = text; }, showToast: () => {}
    });
    await vm.runInContext(code + '\nconfirmPlan()', context);
    assert.equal(opened, ['shared', 'pending'].includes(result) ? 1 : 0);
    assert.equal(button.disabled, false);
    if (!reduced && ['shared', 'pending'].includes(result)) assert.equal(depth, false, 'The blizzard follows the snow chosen on this device');
    if (result === 'pending') { assert.match(spoken, /端末/); assert.doesNotMatch(spoken, /保存した/); }
    if (result === 'shared') assert.match(spoken, /保存した/);
  }
}
(async () => {
  await checkOutbox(); await checkOrderingAndConflict(); await checkAtomicStore(); await checkConfirmFlow();
  console.log('PASS: day builder pending/shared/failed confirmation, offline reload/replay, read/write ordering, conflicts, reset protection, atomic concurrent saves/import/restart and binding routing');
})().catch(error => { console.error(error); process.exitCode = 1; });
