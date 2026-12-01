import { CHECKLIST_AREAS, CHECKLIST_CHARACTERS, CHECKLIST_MAX_ITEMS, cleanChecklistText } from '../../public/js/shared/checklist-rules.js';

export function pickCharacter(items, area, random) {
  const neighbours = new Set([
    items.at(-1)?.character,
    items.filter(item => area === 'all' || item.area === area || item.area === 'all').at(-1)?.character
  ]);
  const candidates = CHECKLIST_CHARACTERS.filter(name => !neighbours.has(name));
  const counts = new Map(CHECKLIST_CHARACTERS.map(name => [name, 0]));
  items.forEach(item => counts.set(item.character, (counts.get(item.character) ?? 0) + 1));
  const fewest = Math.min(...candidates.map(name => counts.get(name)));
  const best = candidates.filter(name => counts.get(name) === fewest);
  return best[Math.floor(random() * best.length)];
}

export function buildSeedItems(input, random) {
  const seen = new Set();
  const items = [];
  for (const raw of Array.isArray(input) ? input.slice(0, CHECKLIST_MAX_ITEMS) : []) {
    const text = cleanChecklistText(raw?.text);
    if (!text || !/^[a-z0-9-]{1,64}$/.test(raw?.id) || seen.has(raw.id) || !CHECKLIST_AREAS.includes(raw.area)) continue;
    seen.add(raw.id);
    const character = CHECKLIST_CHARACTERS.includes(raw.character) ? raw.character : pickCharacter(items, raw.area, random);
    items.push({ id: raw.id, area: raw.area, text, character, checked: false });
  }
  return items;
}

// The seed payload has already been normalized by the application use case.
export function applyChecklistOperation(current, operation, { newId, random }) {
  if (operation?.op === 'seed') return { status: 200, items: current ?? operation.items, changed: current === null };
  if (!current) return { status: 409, error: 'checklist is not seeded yet', items: null };
  const items = current.map(item => ({ ...item }));
  const index = items.findIndex(item => item.id === operation?.id);
  const invalid = error => ({ status: 400, error, items: current });
  const missing = () => ({ status: 404, error: 'item not found', items: current });
  switch (operation?.op) {
    case 'add': {
      const text = cleanChecklistText(operation.text);
      if (!text || !CHECKLIST_AREAS.includes(operation.area)) return invalid('expected { text, area }');
      if (items.length >= CHECKLIST_MAX_ITEMS) return invalid('too many items');
      items.push({ id: newId(operation.area), area: operation.area, text,
        character: pickCharacter(items, operation.area, random), checked: false });
      break;
    }
    case 'edit': {
      const text = cleanChecklistText(operation.text);
      if (!text || !CHECKLIST_AREAS.includes(operation.area)) return invalid('expected { id, text, area }');
      if (index < 0) return missing();
      items[index] = { ...items[index], text, area: operation.area };
      break;
    }
    case 'delete':
      if (index < 0) return { status: 200, items: current, changed: false };
      items.splice(index, 1);
      break;
    case 'check':
      if (typeof operation.checked !== 'boolean') return invalid('expected { id, checked }');
      if (index < 0) return missing();
      if (items[index].checked === operation.checked) return { status: 200, items: current, changed: false };
      items[index].checked = operation.checked;
      break;
    default:
      return invalid('unknown op');
  }
  return { status: 200, items, changed: true };
}
