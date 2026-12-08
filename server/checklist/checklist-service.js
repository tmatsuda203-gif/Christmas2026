import { applyChecklistOperation, buildSeedItems } from './checklist-domain.js';

// Repository contract: read(), update(transform), readLegacy(ids).
// update must serialize the read/transform/write operation for atomic shared updates.
export async function executeChecklistOperation(repository, operation, services) {
  // Fix generated values before a storage transaction, which may retry its transform.
  const randomValue = services.random();
  const random = () => randomValue;
  let prepared = operation;
  if (operation?.op === 'seed') {
    const items = buildSeedItems(operation.items, services.random);
    const legacy = await repository.readLegacy(items.map(item => item.id));
    prepared = { op: 'seed', items: items.map(item => ({ ...item, checked: legacy[item.id] === '1' })) };
  }
  const id = operation?.op === 'add' ? services.newId(operation.area) : null;
  return repository.update(current => applyChecklistOperation(current, prepared, { random, newId: () => id }));
}
