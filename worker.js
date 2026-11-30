// Serves public/ and stores the shared checklist in KV (binding CHECKS).
// Cloudflare Pages does not run this file: functions/api/checklist.js calls handleChecklist instead.
//
// The whole checklist is one KV value: { items: [{ id, area, text, character, checked }] }.
// Every change is sent as an operation and applied here, so the server copy stays authoritative.
const LIST_KEY = 'checklist';
const LEGACY_CHECK_PREFIX = 'check:';
const AREAS = new Set(['roppongi', 'futakotamagawa', 'jingugaien', 'marunouchi', 'tatsumi-odaiba', 'all']);
const CHARACTERS = ['snowman', 'reindeer', 'gingerbread', 'elf', 'polarbear', 'tree'];
const ITEM_ID = /^[a-z0-9-]{1,64}$/;
const MAX_ITEMS = 100;
const MAX_TEXT = 200;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/checklist') return handleChecklist(request, env);
    return env.ASSETS.fetch(request);
  }
};

export async function handleChecklist(request, env) {
  if (!env.CHECKS) return json({ error: 'KV binding CHECKS is not configured' }, 503);
  const stored = await env.CHECKS.get(LIST_KEY, 'json');
  let items = Array.isArray(stored?.items) ? stored.items : null;

  if (request.method === 'GET') return json({ items });
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'GET, POST' } });

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'invalid json' }, 400);
  }

  if (body?.op === 'seed') {
    // First visit: the page's built-in items become the stored list. Never overwrite an existing list.
    if (!items) {
      items = await seedItems(body.items, env);
      await save(env, items);
    }
    return json({ items });
  }
  if (!items) return json({ error: 'checklist is not seeded yet', items }, 409);

  const index = items.findIndex(item => item.id === body?.id);
  switch (body?.op) {
    case 'add': {
      const text = cleanText(body.text);
      if (!text || !AREAS.has(body.area)) return json({ error: 'expected { text, area }' }, 400);
      if (items.length >= MAX_ITEMS) return json({ error: 'too many items', items }, 400);
      items.push({ id: newId(body.area), area: body.area, text, character: pickCharacter(items, body.area), checked: false });
      break;
    }
    case 'edit': {
      const text = cleanText(body.text);
      if (!text || !AREAS.has(body.area)) return json({ error: 'expected { id, text, area }' }, 400);
      if (index < 0) return json({ error: 'item not found', items }, 404);
      items[index] = { ...items[index], text, area: body.area };
      break;
    }
    case 'delete':
      // Deleting something already gone is not an error: the result is the same.
      if (index >= 0) items.splice(index, 1);
      break;
    case 'check':
      if (typeof body.checked !== 'boolean') return json({ error: 'expected { id, checked }' }, 400);
      if (index < 0) return json({ error: 'item not found', items }, 404);
      items[index] = { ...items[index], checked: body.checked };
      break;
    default:
      return json({ error: 'unknown op' }, 400);
  }
  await save(env, items);
  return json({ items });
}

async function seedItems(input, env) {
  const seen = new Set();
  const items = [];
  for (const raw of Array.isArray(input) ? input.slice(0, MAX_ITEMS) : []) {
    const text = cleanText(raw?.text);
    if (!text || !ITEM_ID.test(raw?.id) || seen.has(raw.id) || !AREAS.has(raw.area)) continue;
    seen.add(raw.id);
    const character = CHARACTERS.includes(raw.character) ? raw.character : pickCharacter(items, raw.area);
    items.push({ id: raw.id, area: raw.area, text, character, checked: false });
  }
  // Carry over ticks saved by the earlier per-item version (keys "check:<id>").
  const legacy = await Promise.all(items.map(item => env.CHECKS.get(LEGACY_CHECK_PREFIX + item.id)));
  items.forEach((item, i) => { item.checked = legacy[i] === '1'; });
  return items;
}

function cleanText(value) {
  if (typeof value !== 'string') return '';
  const text = value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
  return text.length <= MAX_TEXT ? text : '';
}

function newId(area) {
  return `${area}-${crypto.randomUUID().slice(0, 8)}`;
}

// Pick a character for an item appended to `area`. Never repeat the character of the item it
// will sit right after: the last item overall, or the last one shown in that area's tab
// (its own items plus "all"). Among the rest, prefer the least used and break ties at random.
function pickCharacter(items, area) {
  const neighbours = new Set([
    items.at(-1)?.character,
    items.filter(item => area === 'all' || item.area === area || item.area === 'all').at(-1)?.character
  ]);
  const candidates = CHARACTERS.filter(name => !neighbours.has(name));
  const counts = new Map(CHARACTERS.map(name => [name, 0]));
  items.forEach(item => counts.set(item.character, (counts.get(item.character) ?? 0) + 1));
  const fewest = Math.min(...candidates.map(name => counts.get(name)));
  const best = candidates.filter(name => counts.get(name) === fewest);
  return best[Math.floor(Math.random() * best.length)];
}

function save(env, items) {
  return env.CHECKS.put(LIST_KEY, JSON.stringify({ items }));
}

function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}
