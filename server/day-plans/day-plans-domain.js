// The two people's confirmed day plans and their shared stores for the day builder
// (public/day/day-builder.html).
// The same rules serve the local preview in scripts/day_plans_preview.py; keep both in step.
// Each person holds one of two slots with the character they chose and a plan: the chosen area and
// snapshots of the cafe and dinner stores, so the other person can see a store that was added
// from a Tabelog link on another device. The slot names come from the first two characters; an
// entry saved before characters could be chosen has no avatar: it holds none, and its person is
// asked for one (their plan is sent back with it).
import { SITE_PEOPLE } from '../../public/js/shared/site-config.js';

export const DAY_PLAN_ROLES = SITE_PEOPLE.map(person => person.key);
export const DAY_PLAN_AVATARS = ['reindeer', 'snowman', 'elf', 'gingerbread', 'polarbear', 'tree'];
export const DAY_PLAN_MAX_BODY = 16000;
const SCENES = ['cafe', 'dinner'];
const ID = /^[A-Za-z0-9_-]{1,80}$/;

export function emptyDayPlans() {
  return Object.fromEntries(DAY_PLAN_ROLES.map(role => [role, null]));
}

function text(value, limit) {
  if (typeof value !== 'string') return null;
  const result = value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
  return result.length > 0 && result.length <= limit ? result : null;
}

function photo(value) {
  if (typeof value !== 'string' || value.length > 600) return '';
  return value.startsWith('https://') || /^media\/[\w./-]+$/.test(value) ? value : '';
}

function snapshot(raw, scene) {
  if (!raw || typeof raw !== 'object' || !ID.test(String(raw.id ?? ''))) return null;
  const name = text(raw.name, 80);
  if (!name || typeof raw.area !== 'string' || !ID.test(raw.area)) return null;
  const result = { id: raw.id, scene, name, area: raw.area, photo: photo(raw.photo) };
  if (raw.url !== undefined && raw.url !== null) {
    if (typeof raw.url !== 'string' || raw.url.length > 200 || !raw.url.startsWith('https://tabelog.com/')) return null;
    result.url = raw.url;
  }
  return result;
}

// A normalized { avatar, plan } for one person, or null when the body is not acceptable.
export function cleanDayPlanEntry(raw) {
  if (!raw || typeof raw !== 'object' || !DAY_PLAN_AVATARS.includes(raw.avatar)) return null;
  const entry = { avatar: raw.avatar, plan: null };
  const plan = raw.plan;
  if (plan === null || plan === undefined) return entry;
  if (typeof plan !== 'object' || typeof plan.area !== 'string' || !ID.test(plan.area)) return null;
  const stops = {};
  for (const scene of SCENES) {
    const stop = snapshot(plan[scene], scene);
    if (!stop) return null;
    stops[scene] = stop;
  }
  entry.plan = { area: plan.area, ...stops };
  return entry;
}

export const dayPlanAvatar = (plans, role) => plans?.[role]?.avatar ?? null;

// Replace one person's entry. The body is { role, avatar, plan }. A slot keeps the character it
// was taken with, and the other person's character cannot be taken: two new devices choosing at
// the same moment cannot overwrite each other.
export function applyDayPlan(current, body) {
  const plans = { ...emptyDayPlans(), ...current };
  const role = body?.role;
  const entry = cleanDayPlanEntry(body);
  const fail = (status, error) => ({ status, error, plans, changed: false });
  if (!DAY_PLAN_ROLES.includes(role) || !entry) return fail(400, '送信内容が正しくありません');
  if (body.expectedReset !== undefined && body.expectedReset !== resetCount(plans, role)) {
    return fail(409, '予定がリセットされています。確認してから保存してね');
  }
  const other = DAY_PLAN_ROLES.find(key => key !== role);
  const held = dayPlanAvatar(plans, role);
  if (dayPlanAvatar(plans, other) === entry.avatar || (held && held !== entry.avatar)) {
    return fail(409, '相手が先にキャラクターを選びました。選び直してね');
  }
  const reset = resetCount(plans, role);
  const marks = keptMarks(plans[role]);
  return { status: 200, plans: { ...plans, [role]: { ...entry, ...marks, ...(reset ? { reset } : {}) } }, changed: true };
}

// A person choosing their character again (on the two axes): { op: 'change-avatar', role, from,
// avatar }. Only from the character their slot holds (so a device that does not know it cannot
// take the slot over), never to the other person's. Their plan and marks stay.
export function applyDayPlanAvatar(current, body) {
  const plans = { ...emptyDayPlans(), ...current };
  const role = body?.role;
  const fail = (status, error) => ({ status, error, plans, changed: false });
  if (!DAY_PLAN_ROLES.includes(role) || !DAY_PLAN_AVATARS.includes(body?.avatar)) return fail(400, '送信内容が正しくありません');
  const entry = plans[role];
  if (!entry?.avatar || entry.avatar !== body.from) return fail(409, 'キャラクターが変わっていたよ。開き直してね');
  const other = DAY_PLAN_ROLES.find(key => key !== role);
  if (dayPlanAvatar(plans, other) === body.avatar) return fail(409, '相手が選んでいるキャラクターだよ');
  if (entry.avatar === body.avatar) return { status: 200, plans, changed: false };
  return { status: 200, plans: { ...plans, [role]: { ...entry, avatar: body.avatar } }, changed: true };
}

// Marks one person puts on the shared day, kept with their slot through later saves (starting
// over clears them): 'likes', the ids of the other person's choices they sent a heart for (an area
// or a store), 'reserved', the stores of the day they have booked, and 'walkin', the stores they
// marked as fine without booking (a cafe). Each is a short list of ids. The body is
// { op: 'mark', role, kind, id, on }.
export const DAY_PLAN_MARK_KINDS = ['likes', 'reserved', 'walkin'];
const DAY_PLAN_MARK_MAX = 20;

export function cleanDayPlanMarks(list) {
  return Array.isArray(list) ? [...new Set(list.filter(id => ID.test(String(id))))].slice(-DAY_PLAN_MARK_MAX) : [];
}

function keptMarks(entry) {
  return Object.fromEntries(DAY_PLAN_MARK_KINDS.map(kind => [kind, cleanDayPlanMarks(entry?.[kind])]).filter(([, list]) => list.length));
}

export function applyDayPlanMark(current, body) {
  const plans = { ...emptyDayPlans(), ...current };
  const role = body?.role;
  const fail = (status, error) => ({ status, error, plans, changed: false });
  if (!DAY_PLAN_ROLES.includes(role) || !DAY_PLAN_MARK_KINDS.includes(body?.kind) || !ID.test(String(body?.id ?? ''))
    || typeof body?.on !== 'boolean') return fail(400, '送信内容が正しくありません');
  const entry = plans[role];
  if (!entry?.avatar) return fail(409, '先にキャラクターを選んでね');
  const others = cleanDayPlanMarks(entry[body.kind]).filter(id => id !== body.id);
  const list = cleanDayPlanMarks(body.on ? [...others, body.id] : others);
  return { status: 200, plans: { ...plans, [role]: { ...entry, [body.kind]: list } }, changed: true };
}

const resetCount = (plans, role) => Number.isInteger(plans?.[role]?.reset) && plans[role].reset > 0 ? plans[role].reset : 0;

// Start one person over, as on their first visit: { op: 'reset-person', role }. Their character
// and plan go; the count of resets stays with the slot (kept through later saves), so their own
// device sees it went up and asks who is there again.
export function applyDayPlanReset(current, body) {
  const plans = { ...emptyDayPlans(), ...current };
  const role = body?.role;
  if (!DAY_PLAN_ROLES.includes(role)) return { status: 400, error: '送信内容が正しくありません', plans, changed: false };
  return { status: 200, plans: { ...plans, [role]: { reset: resetCount(plans, role) + 1, plan: null } }, changed: true };
}

// The stores both people choose cafes and dinners from: the ones listed on the area pages (sent
// once each by the page) and any added from a Tabelog link. They are shared, so a store one person
// adds or removes is added or removed for both. Each area shows its own, up to ten per step.
export const DAY_STORE_MAX_PER_SCENE = 10;
const DAY_STORE_MAX_SEED = 10;
const DAY_STORE_MAX_SEEDED = 300;
const STORE_ID = /^tabelog-\d{6,10}$/;
const SCENE_LABELS = { cafe: 'カフェ', dinner: 'ディナー' };

function bounded(value, min, max) {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : null;
}

// A normalized shared store, or null when it is not acceptable.
export function cleanDayStore(raw) {
  if (!raw || typeof raw !== 'object' || !STORE_ID.test(String(raw.id ?? ''))) return null;
  const name = text(raw.name, 80);
  if (!name || !SCENES.includes(raw.scene) || typeof raw.area !== 'string' || !ID.test(raw.area)) return null;
  if (typeof raw.url !== 'string' || raw.url.length > 200 || !raw.url.startsWith('https://tabelog.com/')) return null;
  return {
    id: raw.id, url: raw.url, name, scene: raw.scene, area: raw.area, photo: photo(raw.photo),
    rating: bounded(raw.rating, 0, 5), cuisine: text(raw.cuisine, 80) ?? '', comment: text(raw.comment, 200) ?? '',
    address: text(raw.address, 120) ?? '', station: text(raw.station, 40) ?? '', km: bounded(raw.km, 0, 50)
  };
}

export function cleanDayStores(list) {
  return Array.isArray(list) ? list.map(cleanDayStore).filter(Boolean) : [];
}

// The ids of listed stores the page has already sent, so each is added at most once.
export function cleanSeeded(list) {
  return Array.isArray(list) ? [...new Set(list.filter(id => STORE_ID.test(String(id))))].slice(-DAY_STORE_MAX_SEEDED) : [];
}

const fullAt = (stores, area, scene) =>
  stores.filter(store => store.area === area && store.scene === scene).length >= DAY_STORE_MAX_PER_SCENE;

// Add, remove or move one shared store. The body is { op: 'add-store', store },
// { op: 'remove-store', id } or { op: 'move-store', id, scene }.
export function applyDayStore(current, body) {
  const stores = cleanDayStores(current);
  const same = { status: 200, stores, changed: false };
  const fail = (status, error) => ({ status, error, stores, changed: false });
  const tooMany = scene => fail(409, `${SCENE_LABELS[scene]}のオーナメントは1つのエリアで${DAY_STORE_MAX_PER_SCENE}個までです`);
  if (body?.op === 'add-store') {
    const store = cleanDayStore(body.store);
    if (!store) return fail(400, '送信内容が正しくありません');
    if (stores.some(entry => entry.id === store.id)) return same;
    if (fullAt(stores, store.area, store.scene)) return tooMany(store.scene);
    return { status: 200, stores: [...stores, store], changed: true };
  }
  const index = stores.findIndex(entry => entry.id === body?.id);
  if (body?.op === 'remove-store') {
    return index < 0 ? same : { status: 200, stores: stores.filter((_, i) => i !== index), changed: true };
  }
  if (body?.op === 'move-store' && index >= 0 && SCENES.includes(body.scene)) {
    if (stores[index].scene === body.scene) return same;
    if (fullAt(stores, stores[index].area, body.scene)) return tooMany(body.scene);
    return { status: 200, stores: stores.map((entry, i) => i === index ? { ...entry, scene: body.scene } : entry), changed: true };
  }
  return fail(400, '送信内容が正しくありません');
}

// Listed stores from the page: { op: 'seed-stores', stores }. A store is added the first time its
// id arrives and never again, so one that someone removed stays removed. A full step skips it.
export function applyDayStoreSeed(current, seeded, body) {
  let stores = cleanDayStores(current);
  const done = new Set(cleanSeeded(seeded));
  const incoming = Array.isArray(body?.stores) ? body.stores.map(cleanDayStore) : null;
  if (!incoming || incoming.length > DAY_STORE_MAX_SEED || incoming.some(store => !store)) {
    return { status: 400, error: '送信内容が正しくありません', stores, seeded: [...done], changed: false };
  }
  let changed = false;
  for (const store of incoming) {
    if (done.has(store.id)) continue;
    done.add(store.id);
    changed = true;
    if (!stores.some(entry => entry.id === store.id) && !fullAt(stores, store.area, store.scene)) stores = [...stores, store];
  }
  return { status: 200, stores, seeded: cleanSeeded([...done]), changed };
}
