export const CHECKLIST_AREAS = ['roppongi', 'futakotamagawa', 'jingugaien', 'marunouchi', 'tatsumi-odaiba', 'all'];
export const CHECKLIST_CHARACTERS = ['snowman', 'reindeer', 'gingerbread', 'elf', 'polarbear', 'tree'];
export const CHECKLIST_MAX_ITEMS = 100;
export const CHECKLIST_MAX_TEXT = 200;

export function cleanChecklistText(value) {
  if (typeof value !== 'string') return '';
  const text = value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
  return text.length <= CHECKLIST_MAX_TEXT ? text : '';
}
