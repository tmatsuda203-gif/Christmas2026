import {
  CHECKLIST_AREAS, CHECKLIST_CHARACTERS, CHECKLIST_MAX_ITEMS, applyChecklistMark, applyChecklistNeeds,
  cleanChecklistNeeds, cleanChecklistText, validChecklistMark, withChecklistPeople
} from '../../public/js/shared/checklist-rules.js';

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

// people in the seed is who is to do each item ({ key: 'todo' | 'skip' }); without it, both.
export function buildSeedItems(input, random) {
  const seen = new Set();
  const items = [];
  for (const raw of Array.isArray(input) ? input.slice(0, CHECKLIST_MAX_ITEMS) : []) {
    const text = cleanChecklistText(raw?.text);
    if (!text || !/^[a-z0-9-]{1,64}$/.test(raw?.id) || seen.has(raw.id) || !CHECKLIST_AREAS.includes(raw.area)) continue;
    seen.add(raw.id);
    const character = CHECKLIST_CHARACTERS.includes(raw.character) ? raw.character : pickCharacter(items, raw.area, random);
    const people = cleanChecklistNeeds(raw.people ?? undefined) ?? cleanChecklistNeeds(undefined);
    items.push(withChecklistPeople({ id: raw.id, area: raw.area, text, character, checked: false }, people));
  }
  return items;
}

// The seed payload has already been normalized by the application use case. An item saved before
// the two people's parts were kept is given them from its old tick.
export function applyChecklistOperation(current, operation, { newId, random }) {
  if (operation?.op === 'seed') return { status: 200, items: current ?? operation.items, changed: current === null };
  if (!current) return { status: 409, error: 'checklist is not seeded yet', items: null };
  const items = current.map(item => withChecklistPeople(item));
  const index = items.findIndex(item => item.id === operation?.id);
  const invalid = error => ({ status: 400, error, items: current });
  const missing = () => ({ status: 404, error: 'item not found', items: current });
  const unchanged = () => ({ status: 200, items: current, changed: false });
  const same = (left, right) => JSON.stringify(left.people) === JSON.stringify(right.people);
  switch (operation?.op) {
    case 'add': {
      const text = cleanChecklistText(operation.text);
      const needs = cleanChecklistNeeds(operation.people);
      if (!text || !CHECKLIST_AREAS.includes(operation.area) || !needs) return invalid('expected { text, area, people? }');
      if (items.length >= CHECKLIST_MAX_ITEMS) return invalid('too many items');
      items.push(withChecklistPeople({ id: newId(operation.area), area: operation.area, text,
        character: pickCharacter(items, operation.area, random), checked: false }, needs));
      break;
    }
    case 'edit': {
      const text = cleanChecklistText(operation.text);
      const needs = operation.people === undefined ? null : cleanChecklistNeeds(operation.people);
      if (!text || !CHECKLIST_AREAS.includes(operation.area) || (operation.people !== undefined && !needs)) {
        return invalid('expected { id, text, area, people? }');
      }
      if (index < 0) return missing();
      const edited = { ...items[index], text, area: operation.area };
      items[index] = needs ? applyChecklistNeeds(edited, needs) : edited;
      break;
    }
    case 'delete':
      if (index < 0) return unchanged();
      items.splice(index, 1);
      break;
    case 'check':
    case 'mark': {
      if (operation.op === 'check' ? typeof operation.checked !== 'boolean' : !validChecklistMark(operation)) {
        return invalid(operation.op === 'check' ? 'expected { id, checked }' : 'expected { id, person, state }');
      }
      if (index < 0) return missing();
      const next = applyChecklistMark(items[index], operation);
      if (same(next, items[index]) && current[index].people) return unchanged();
      items[index] = next;
      break;
    }
    default:
      return invalid('unknown op');
  }
  return { status: 200, items, changed: true };
}
