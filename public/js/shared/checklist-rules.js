import { SITE_PEOPLE } from './site-config.js';

export const CHECKLIST_AREAS = ['roppongi', 'futakotamagawa', 'jingugaien', 'marunouchi', 'tatsumi-odaiba', 'all'];
export const CHECKLIST_CHARACTERS = ['snowman', 'reindeer', 'gingerbread', 'elf', 'polarbear', 'tree'];
export const CHECKLIST_MAX_ITEMS = 100;
export const CHECKLIST_MAX_TEXT = 200;
// Each of the two people has a part in every item: still to do, done, or not theirs to do.
export const CHECKLIST_PEOPLE = SITE_PEOPLE.map(person => person.key);
export const CHECKLIST_STATES = ['todo', 'done', 'skip'];

export function cleanChecklistText(value) {
  if (typeof value !== 'string') return '';
  const text = value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
  return text.length <= CHECKLIST_MAX_TEXT ? text : '';
}

// The two parts of an item. An item saved before the parts were kept takes its old tick for both.
export function checklistPeopleOf(item) {
  return Object.fromEntries(CHECKLIST_PEOPLE.map(key => {
    const state = item?.people?.[key];
    return [key, CHECKLIST_STATES.includes(state) ? state : item?.checked === true ? 'done' : 'todo'];
  }));
}

// Checked once no one has anything left to do: both done, or one done and the other not theirs.
export const checklistDone = people => CHECKLIST_PEOPLE.every(key => people[key] !== 'todo');

export function withChecklistPeople(item, people = checklistPeopleOf(item)) {
  return { ...item, people, checked: checklistDone(people) };
}

// Who is to do it, as the add and edit forms send it ({ key: 'todo' | 'skip' } for both people),
// or null when it is not that. An omitted value means both.
export function cleanChecklistNeeds(value) {
  if (value === undefined) return Object.fromEntries(CHECKLIST_PEOPLE.map(key => [key, 'todo']));
  if (!value || typeof value !== 'object') return null;
  const needs = Object.fromEntries(CHECKLIST_PEOPLE.map(key => [key, value[key]]));
  return Object.values(needs).every(need => need === 'todo' || need === 'skip') ? needs : null;
}

// A new say on who is to do it: a part already done stays done.
export function applyChecklistNeeds(item, needs) {
  const people = checklistPeopleOf(item);
  CHECKLIST_PEOPLE.forEach(key => {
    people[key] = needs[key] === 'skip' ? 'skip' : people[key] === 'done' ? 'done' : 'todo';
  });
  return withChecklistPeople(item, people);
}

// The ticks, the same on the server and on a page still waiting to send them.
// mark: one person's part ({ person, state }). check (the list page, which does not know who is
// looking): ticked, every part still to do is done; unticked, every done part is to do again.
export function applyChecklistMark(item, operation) {
  const people = checklistPeopleOf(item);
  if (operation.op === 'mark') people[operation.person] = operation.state;
  if (operation.op === 'check') {
    CHECKLIST_PEOPLE.forEach(key => {
      if (operation.checked && people[key] === 'todo') people[key] = 'done';
      if (!operation.checked && people[key] === 'done') people[key] = 'todo';
    });
  }
  return withChecklistPeople(item, people);
}

// The forms' "who": 'both', or one person's key (the other has nothing to do).
export const checklistWhoOf = people => {
  const doers = CHECKLIST_PEOPLE.filter(key => people[key] !== 'skip');
  return doers.length === 1 ? doers[0] : 'both';
};
export const checklistNeedsOf = who => Object.fromEntries(CHECKLIST_PEOPLE.map(key => [key, who === 'both' || who === key ? 'todo' : 'skip']));
// How a part is said beside the person's name.
export const CHECKLIST_STATE_WORDS = { todo: '', done: '済', skip: '不要' };

export const validChecklistMark = operation => operation?.op === 'mark' && typeof operation.id === 'string'
  && CHECKLIST_PEOPLE.includes(operation.person) && CHECKLIST_STATES.includes(operation.state);
