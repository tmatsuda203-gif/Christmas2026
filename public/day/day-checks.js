// The checklist under the bookings ticket on the one axis: the list page's 確認事項 (the same
// shared list, /api/checklist), the items for the day's area and those for every area.
// Each item has a part for each of the two people: still to do, done, or not theirs to do. A row is
// flicked, as the ticket's are, for this person's own part: to the right done (済み), to the left
// not theirs (不要); the same way again takes it back. The arrow keys do the same. The item is
// checked once no one has anything left: both done, or one done and the other not theirs.
// Added, edited (with who is to do it) and deleted as on the list page; the two people see each
// other's changes. The section stays in the page across redraws of the axes, so an edit being typed
// is not lost; when the day is no longer the same it is peeled off with the ticket.
import { createChecklistController } from '../js/checklist/checklist-controller.js';
import { createChecklistCache, createChecklistGateway } from '../js/checklist/checklist-adapters.js';
import { orderChecklistItems } from '../js/checklist/checklist-model.js';
import {
  CHECKLIST_AREAS, CHECKLIST_MAX_TEXT, CHECKLIST_STATE_WORDS, checklistNeedsOf, checklistPeopleOf, checklistWhoOf
} from '../js/shared/checklist-rules.js';
import { SITE_PEOPLE, sitePeopleFirst } from '../js/shared/site-config.js';
import { addFlick } from './day-flick.js';

const ICONS = {
  edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16Z"/><path d="m13.5 6.5 4 4"/></svg>',
  delete: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>',
  add: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>'
};
const ALL = 'all';
const ALL_NAME = '全エリア';
// As far as a booking row is pulled before it holds.
const PULL = 64;
const NAME = Object.fromEntries(SITE_PEOPLE.map(person => [person.key, person.name]));
const SAID = { todo: 'まだ', done: '済み', skip: '不要' };

function node(tag, className, text) {
  const result = document.createElement(tag);
  if (className) result.className = className;
  if (text) result.textContent = text;
  return result;
}

// The first items, written in the list page's markup: read from it only when the server has no list
// yet, so the list page and this one start the same list.
async function seedFromListPage(base, legacy) {
  const response = await fetch(new URL('index.html', base), { cache: 'no-store' });
  if (!response.ok) throw new Error('list page unavailable');
  const page = new DOMParser().parseFromString(await response.text(), 'text/html');
  const list = page.querySelector('#checks .checks-list');
  if (!list) throw new Error('no checklist on the list page');
  return [...list.children].map(li => {
    const id = li.querySelector('input[type="checkbox"]')?.dataset.checkId;
    return { id, area: li.dataset.checkArea, text: li.querySelector('.check-text')?.textContent.trim() ?? '',
      character: li.querySelector('.check-face')?.dataset.character, checked: legacy[id] === true };
  });
}

// base: the site's root URL. ask: the page's question dialog ({ title, text, yes, no }) →
// Promise<boolean>. toast(text, { sub }): a short note. role(): which of the two this device is.
// colorOf(role): that person's color.
export function createDayChecks(root, { base, ask, toast, role, colorOf }) {
  const holder = root.querySelector('.checks-holder');
  const card = root.querySelector('.checks-card');
  const list = root.querySelector('[data-checks-list]');
  const empty = root.querySelector('[data-checks-empty]');
  const count = root.querySelector('[data-checks-count]');
  const status = root.querySelector('[data-checks-status]');
  const editToggle = root.querySelector('[data-checks-edit]');
  const addForm = root.querySelector('[data-checks-add]');
  const addText = addForm.elements.text;
  const addArea = addForm.elements.area;
  const addWho = addForm.elements.who;
  addText.maxLength = CHECKLIST_MAX_TEXT;
  addForm.querySelector('button[type="submit"]').innerHTML = ICONS.add;

  let area = null;
  let areaName = '';
  let items = [];
  let online = false;
  let editing = false;
  let editingId = null;
  let controller = null;
  let peeling = 0;
  // The item whose part this person just changed: its name tag comes down with a little thump.
  let fresh = null;
  const rows = new Map();

  const shown = () => orderChecklistItems(items).filter(item => item.area === ALL || item.area === area);

  function select(name, label, choices, value) {
    const result = node('select');
    result.name = name;
    result.setAttribute('aria-label', label);
    choices.forEach(([id, text]) => result.append(new Option(text, id, false, id === value)));
    return result;
  }
  const areaChoices = () => [[area, areaName], [ALL, ALL_NAME]];
  // The names, this person's first.
  const people = () => sitePeopleFirst(role());
  const whoChoices = () => [['both', 'ふたり'], ...people().map(person => [person.key, person.name])];

  function iconButton(icon, className) {
    const button = node('button', `checks-action ${className}`);
    button.type = 'button';
    button.innerHTML = ICONS[icon];
    button.title = icon === 'edit' ? '編集' : '削除';
    return button;
  }

  // This person's part set to want ('done' or 'skip'), or back to 'todo' if it is that already.
  function setMine(item, want) {
    const me = role();
    if (!me) return;
    const mine = checklistPeopleOf(item)[me];
    const next = mine === want ? 'todo' : want;
    fresh = item.id;
    controller.mark(item.id, me, next);
    toast(next === 'done' ? `「${item.text}」を済みにしたよ` : next === 'skip' ? `「${item.text}」は${NAME[me]}は不要にしたよ`
      : `「${item.text}」の${mine === 'done' ? '済み' : '不要'}を外したよ`);
  }

  // A row: its item's box, words, the two people's name tags and its character, on a track it is
  // flicked along (the ticket's rows, .reserve-*). Being edited, a pencil and a bin instead.
  function renderItem(item, mode) {
    const li = node('li', 'checks-row reserve-row');
    if (mode === 'editor') {
      li.append(renderEditor(item));
      return li;
    }
    const track = node('div', 'reserve-track');
    const check = node(mode === 'normal' ? 'button' : 'div', 'reserve-check checks-check');
    const body = node('span', 'checks-body');
    body.append(node('span', 'checks-area'), node('span', 'checks-text'), node('span', 'checks-who'));
    const face = node('span', 'check-face');
    face.setAttribute('aria-hidden', 'true');
    check.append(node('span', 'reserve-box'), body, face);
    if (mode === 'normal') {
      check.type = 'button';
      track.append(node('span', 'reserve-under is-booked', '済み'), node('span', 'reserve-under is-free', '不要'));
      let swipedAt = 0;
      const current = () => items.find(other => other.id === item.id);
      check.addEventListener('click', () => {
        if (performance.now() - swipedAt < 400) return;
        toast('右へフリックで済み、左へで不要だよ', { sub: '自分の分だけ。同じ向きにもう一度で外せるよ' });
      });
      check.addEventListener('keydown', event => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        if (current()) setMine(current(), event.key === 'ArrowRight' ? 'done' : 'skip');
      });
      addFlick(check, li, {
        reach: PULL,
        onFlick: direction => { if (current()) setMine(current(), direction > 0 ? 'done' : 'skip'); },
        onSwiped: () => { swipedAt = performance.now(); }
      });
    }
    track.append(check);
    li.append(track);
    if (mode === 'actions') {
      const actions = node('div', 'checks-actions');
      const edit = iconButton('edit', 'is-edit');
      edit.addEventListener('click', () => {
        editingId = item.id;
        render();
      });
      const remove = iconButton('delete', 'is-delete');
      remove.addEventListener('click', async () => {
        const target = items.find(other => other.id === item.id);
        if (!target || !await ask({ title: 'この確認事項を消す？', text: `「${target.text}」`, yes: '消す', no: 'やめておく' })) return;
        controller.edit({ op: 'delete', id: item.id });
      });
      actions.append(edit, remove);
      li.append(actions);
    }
    return li;
  }

  // Only what may have changed is written again: an unchanged row keeps its place and focus.
  function update(li, item) {
    li.dataset.checkArea = item.area;
    const parts = checklistPeopleOf(item);
    const anyDone = Object.values(parts).includes('done');
    li.classList.toggle('is-done', item.checked && anyDone);
    li.classList.toggle('is-free', item.checked && !anyDone);
    const text = li.querySelector('.checks-text');
    if (text.textContent !== item.text) text.textContent = item.text;
    const where = li.querySelector('.checks-area');
    const name = item.area === ALL ? ALL_NAME : '';
    if (where.textContent !== name) where.textContent = name;
    const face = li.querySelector('.check-face');
    if (face.dataset.character !== item.character) face.dataset.character = item.character;
    const order = people();
    const said = order.map(person => `${person.name}：${SAID[parts[person.key]]}`).join('、');
    const key = order.map(person => `${person.key}:${parts[person.key]}`).join(' ');
    const who = li.querySelector('.checks-who');
    if (who.dataset.people !== key || fresh === item.id) {
      who.dataset.people = key;
      who.replaceChildren(...order.map(person => {
        const tag = node('span', `checks-person${fresh === item.id && person.key === role() ? ' is-stamping' : ''}`, person.name);
        tag.dataset.state = parts[person.key];
        tag.style.setProperty('--c', colorOf(person.key));
        if (person.key === role()) tag.classList.add('is-mine');
        if (CHECKLIST_STATE_WORDS[parts[person.key]]) tag.append(node('small', '', CHECKLIST_STATE_WORDS[parts[person.key]]));
        return tag;
      }));
    }
    const check = li.querySelector('.checks-check');
    if (check.tagName === 'BUTTON') {
      check.setAttribute('aria-label', `${item.area === ALL ? `${ALL_NAME}：` : ''}${item.text}（${said}${item.checked ? '、確認済み' : ''}）`
        + '右へフリックで自分の分を済み、左へで自分は不要に');
    }
    li.querySelector('.is-edit')?.setAttribute('aria-label', `「${item.text}」を編集`);
    li.querySelector('.is-delete')?.setAttribute('aria-label', `「${item.text}」を削除`);
  }

  function renderEditor(item) {
    const form = node('form', 'checks-editor');
    const text = node('input');
    text.type = 'text';
    text.name = 'text';
    text.value = item.text;
    text.maxLength = CHECKLIST_MAX_TEXT;
    text.required = true;
    text.autocomplete = 'off';
    text.setAttribute('aria-label', '確認事項の内容');
    const where = select('area', 'エリア', areaChoices(), item.area);
    const whoBefore = checklistWhoOf(checklistPeopleOf(item));
    const who = select('who', 'だれがやる？', whoChoices(), whoBefore);
    const cancel = node('button', 'checks-cancel', 'キャンセル');
    cancel.type = 'button';
    cancel.addEventListener('click', () => {
      editingId = null;
      render();
    });
    const save = node('button', 'checks-save', '保存');
    save.type = 'submit';
    form.addEventListener('submit', event => {
      event.preventDefault();
      const value = text.value.trim();
      if (!value) return;
      editingId = null;
      // Who is sent only when changed, so editing the words keeps each part as it is.
      controller.edit({ op: 'edit', id: item.id, text: value, area: where.value,
        ...(who.value !== whoBefore ? { people: checklistNeedsOf(who.value) } : {}) });
    });
    const choices = node('div', 'checks-editor-choices');
    choices.append(where, who);
    const actions = node('div', 'checks-editor-actions');
    actions.append(cancel, save);
    form.append(text, choices, actions);
    requestAnimationFrame(() => text.focus());
    return form;
  }

  function render() {
    const visible = shown();
    const ids = new Set(visible.map(item => item.id));
    rows.forEach((row, id) => {
      if (ids.has(id)) return;
      row.node.remove();
      rows.delete(id);
    });
    visible.forEach((item, index) => {
      const mode = item.id === editingId ? 'editor' : editing ? 'actions' : 'normal';
      let row = rows.get(item.id);
      if (!row || row.mode !== mode) {
        row?.node.remove();
        row = { node: renderItem(item, mode), mode };
        rows.set(item.id, row);
      }
      if (mode !== 'editor') update(row.node, item);
      if (list.children[index] !== row.node) list.insertBefore(row.node, list.children[index] ?? null);
    });
    fresh = null;
    const done = visible.filter(item => item.checked).length;
    count.textContent = visible.length ? `${done}/${visible.length}` : '';
    root.toggleAttribute('data-checks-complete', visible.length > 0 && done === visible.length);
    empty.hidden = visible.length > 0;
    empty.textContent = online ? 'まだないよ。「編集」から足せるよ' : 'まだないよ';
  }

  function setOnline(value, message) {
    online = value;
    editToggle.hidden = !value;
    if (!value && editing) setEditing(false);
    // While all is well it says nothing (as the tree does); only when it cannot share, or failed.
    const text = message ?? (value ? '' : 'サーバーにつながらないから、チェックはこの端末にとっておくね（編集はつながってから）');
    if (status.textContent !== text) status.textContent = text;
    status.hidden = !text;
  }

  function setEditing(value) {
    editing = value;
    editingId = null;
    root.toggleAttribute('data-checks-editing', value);
    editToggle.setAttribute('aria-pressed', String(value));
    editToggle.textContent = value ? '完了' : '編集';
    addForm.hidden = !value;
    if (value) {
      addArea.replaceChildren(...select('area', '', areaChoices(), area).options);
      addArea.value = area;
      addWho.replaceChildren(...select('who', '', whoChoices(), 'both').options);
      addWho.value = 'both';
    }
    render();
  }

  function pull() {
    if (controller && !editingId && !root.hidden) controller.pull();
  }

  function start() {
    const cache = createChecklistCache(() => localStorage);
    controller = createChecklistController({
      seedItems: () => seedFromListPage(base, cache.readLegacy()),
      gateway: createChecklistGateway((...args) => fetch(...args)),
      cache,
      onChange(state) {
        items = state.items;
        setOnline(state.online, state.message);
        if (!editingId) render();
      }
    });
    items = controller.snapshot().items;
    setOnline(false);
    status.hidden = true;
  }

  editToggle.addEventListener('click', () => setEditing(!editing));
  addForm.addEventListener('submit', event => {
    event.preventDefault();
    const text = addText.value.trim();
    if (!text) return;
    addText.value = '';
    controller.edit({ op: 'add', text, area: addArea.value, people: checklistNeedsOf(addWho.value) });
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') pull();
  });
  window.addEventListener('online', pull);

  return {
    // Shown under the ticket for the day's area ({ id, name }), or hidden (null). played: the axes
    // are becoming one now, and it comes after the ticket (since: how far into that, in ms).
    show(dayArea, { played = false, since = 0 } = {}) {
      const id = dayArea && CHECKLIST_AREAS.includes(dayArea.id) ? dayArea.id : null;
      if (!id) {
        if (editing) setEditing(false);
        if (!peeling) root.hidden = true;
        return;
      }
      if (peeling) {
        clearTimeout(peeling);
        peeling = 0;
        endPeel();
      }
      const opening = root.hidden || id !== area;
      area = id;
      areaName = dayArea.name;
      root.querySelector('[data-checks-area]').textContent = areaName;
      root.classList.toggle('is-new', played);
      root.style.setProperty('--one-since', `${Math.round(since)}ms`);
      root.hidden = false;
      if (!controller) start();
      if (opening) {
        if (editing) setEditing(false);
        render();
        pull();
      }
    },
    // The card's size while it is shown (null when it is not): measured before the axes are drawn
    // again, as reading it in the middle of that would scroll the page.
    size() {
      return root.hidden || peeling ? null : { width: card.offsetWidth, height: card.offsetHeight };
    },
    // The day is no longer the same: peeled off where it is, as the ticket is (peelOff(card, size)
    // gives the peeling copy, ms how long it takes; size from size()). False if it was not there.
    peelAway(peelOff, ms, size) {
      if (root.hidden || peeling) return false;
      if (editing) setEditing(false);
      const blown = peelOff(card, size);
      blown.classList.add('checks-blown');
      root.classList.add('is-peeling');
      holder.append(blown);
      peeling = setTimeout(() => {
        peeling = 0;
        endPeel();
        root.hidden = true;
      }, ms);
      return true;
    }
  };

  function endPeel() {
    holder.querySelector('.checks-blown')?.remove();
    root.classList.remove('is-peeling');
  }
}
