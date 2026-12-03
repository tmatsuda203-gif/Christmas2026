// The two people's confirmed day plans for the day builder (public/lab/day-builder.html).
// The same rules serve the local preview in scripts/day_plans_preview.py; keep both in step.
// Each person is one of two characters with a display name and a plan: the chosen area and
// snapshots of the cafe and dinner stores, so the other person can see a store that was added
// from a Tabelog link on another device.
export const DAY_PLAN_ROLES = ['reindeer', 'snowman'];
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

// A normalized { name, plan } for one person, or null when the body is not acceptable.
export function cleanDayPlanEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const entry = { name: text(raw.name, 12) ?? '', plan: null };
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

// Replace one person's entry. The body is { role, name, plan }.
export function applyDayPlan(current, body) {
  const plans = { ...emptyDayPlans(), ...current };
  const role = body?.role;
  const entry = cleanDayPlanEntry(body);
  if (!DAY_PLAN_ROLES.includes(role) || !entry) return { status: 400, error: '送信内容が正しくありません', plans, changed: false };
  return { status: 200, plans: { ...plans, [role]: entry }, changed: true };
}
