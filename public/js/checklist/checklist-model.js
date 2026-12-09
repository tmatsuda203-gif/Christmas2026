import { applyChecklistMark, applyChecklistNeeds, cleanChecklistNeeds, withChecklistPeople } from '../shared/checklist-rules.js';

// Rules and projections only. No DOM, network, browser storage or timers.
// people (the two people's parts) is missing from an item saved before it was kept.
export function validChecklistItems(value) {
  return Array.isArray(value) && value.every(item => item && typeof item.id === 'string'
    && typeof item.text === 'string' && typeof item.area === 'string'
    && typeof item.character === 'string' && typeof item.checked === 'boolean'
    && (item.people === undefined || (item.people !== null && typeof item.people === 'object')))
    && new Set(value.map(item => item.id)).size === value.length;
}

export function orderChecklistItems(items) {
  return [...items].sort((left, right) => Number(right.area === 'all') - Number(left.area === 'all'));
}

// pending: the ticks not yet saved (check and mark operations, oldest first), laid over the saved
// list; edits: the edits on their way.
export function projectChecklist(items, pending, edits = []) {
  let result = items.map(item => withChecklistPeople(item));
  pending.forEach(operation => {
    result = result.map(item => item.id === operation.id ? applyChecklistMark(item, operation) : item);
  });
  edits.forEach(edit => { result = applyChecklistEdit(result, edit); });
  return result;
}

export function applyChecklistEdit(items, operation) {
  if (operation.op === 'delete') return items.filter(item => item.id !== operation.id);
  if (operation.op === 'edit') {
    const needs = operation.people === undefined ? null : cleanChecklistNeeds(operation.people);
    return items.map(item => {
      if (item.id !== operation.id) return item;
      const edited = { ...item, text: operation.text, area: operation.area };
      return needs ? applyChecklistNeeds(edited, needs) : edited;
    });
  }
  return items;
}
