// Rules and projections only. No DOM, network, browser storage or timers.
export function validChecklistItems(value) {
  return Array.isArray(value) && value.every(item => item && typeof item.id === 'string'
    && typeof item.text === 'string' && typeof item.area === 'string'
    && typeof item.character === 'string' && typeof item.checked === 'boolean')
    && new Set(value.map(item => item.id)).size === value.length;
}

export function orderChecklistItems(items) {
  return [...items].sort((left, right) => Number(right.area === 'all') - Number(left.area === 'all'));
}

export function projectChecklist(items, pendingChecks, edits = []) {
  let result = items.map(item => ({ ...item,
    checked: pendingChecks.has(item.id) ? pendingChecks.get(item.id).checked : item.checked }));
  edits.forEach(edit => { result = applyChecklistEdit(result, edit); });
  return result;
}

export function applyChecklistEdit(items, operation) {
  if (operation.op === 'delete') return items.filter(item => item.id !== operation.id);
  if (operation.op === 'edit') return items.map(item => item.id === operation.id
    ? { ...item, text: operation.text, area: operation.area } : item);
  return items;
}
