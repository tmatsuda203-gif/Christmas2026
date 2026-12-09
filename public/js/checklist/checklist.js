import { orderChecklistItems } from './checklist-model.js';
import { createChecklistController } from './checklist-controller.js';
import {
  CHECKLIST_MAX_TEXT, CHECKLIST_STATE_WORDS, checklistNeedsOf, checklistPeopleOf, checklistWhoOf
} from '../shared/checklist-rules.js';
import { sitePeopleFirst } from '../shared/site-config.js';

// person(): which of the two this browser is (from 「12/23をつくる」), put first in the names; null if unknown.
export function initializeChecklist(panel, list, refresh, { gateway, cache, areas, person = () => null }) {
  const status = panel.querySelector('[data-checks-status]');
  const editToggle = panel.querySelector('[data-checks-edit]');
  const addForm = panel.querySelector('[data-checks-add]');
  const addText = addForm.elements.text;
  const addArea = addForm.elements.area;
  const addWho = addForm.elements.who;
  const empty = panel.querySelector('[data-checks-empty]');
  const areaHeading = panel.querySelector('[data-checks-area]');
  const tabs = [...document.querySelectorAll('.area-tabs [role="tab"]')];
  const areaNames = new Map(tabs.map(tab => [tab.getAttribute('aria-controls'), tab.textContent.trim()]));
  areaNames.set('all', '全エリア');

  // The items written in index.html seed the server list on the very first visit.
  const seedItems = itemsFromMarkup();
  let items = seedItems;
  let online = false;
  let editing = false;
  let editingId = null;
  const rows = new Map();
  // Keep the server-independent markup visible while the first request is loading.
  [...list.children].forEach((node, index) => {
    const id = seedItems[index].id;
    const box = node.querySelector('input[type="checkbox"]');
    box.addEventListener('change', () => toggleCheck(id, box));
    rows.set(id, { node, mode: 'normal' });
  });

  function itemsFromMarkup() {
    const legacy = cache.readLegacy();
    return [...list.children].map(li => {
      const id = li.querySelector('input[type="checkbox"]').dataset.checkId;
      return {
        id,
        area: li.dataset.checkArea,
        text: li.querySelector('.check-text').textContent.trim(),
        character: li.querySelector('.check-face').dataset.character,
        checked: legacy[id] === true
      };
    });
  }

  function selectedArea() {
    return areas.get();
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(text, className, type = 'button') {
    const node = element('button', className, text);
    node.type = type;
    return node;
  }

  function areaSelect(value, label) {
    const select = element('select');
    select.name = 'area';
    select.setAttribute('aria-label', label);
    areaNames.forEach((name, area) => select.append(new Option(name, area, false, area === value)));
    return select;
  }

  function isChecked(item) {
    return item.checked;
  }

  // Who is to do it: everyone, or one of the two.
  function whoSelect(value, label) {
    const select = element('select');
    select.name = 'who';
    select.setAttribute('aria-label', label);
    [['both', 'ふたり'], ...sitePeopleFirst(person()).map(entry => [entry.key, entry.name])]
      .forEach(([who, name]) => select.append(new Option(name, who, false, who === value)));
    return select;
  }

  // Each person's part beside the text: their name, and 済 when done or 不要 when not theirs.
  function showPeople(label, item) {
    let who = label.querySelector('.check-who');
    if (!who) {
      who = element('span', 'check-who');
      label.insertBefore(who, label.querySelector('.check-face'));
    }
    const people = checklistPeopleOf(item);
    const order = sitePeopleFirst(person());
    const key = order.map(entry => `${entry.key}:${people[entry.key]}`).join(' ');
    if (who.dataset.people === key) return;
    who.dataset.people = key;
    who.replaceChildren(...order.map(entry => {
      const part = element('span', 'check-person', entry.name);
      part.dataset.state = people[entry.key];
      if (CHECKLIST_STATE_WORDS[people[entry.key]]) part.append(element('small', '', CHECKLIST_STATE_WORDS[people[entry.key]]));
      return part;
    }));
  }

  function renderItem(item) {
    const li = element('li');
    li.dataset.checkArea = item.area;
    if (item.id === editingId) {
      li.append(renderEditor(item));
      return li;
    }
    const label = element('label', 'check-item');
    const box = element('input');
    box.type = 'checkbox';
    box.dataset.checkId = item.id;
    box.checked = isChecked(item);
    box.addEventListener('change', () => toggleCheck(item.id, box));
    const face = element('span', 'check-face');
    face.dataset.character = item.character;
    face.setAttribute('aria-hidden', 'true');
    label.append(box, element('span', 'updates-area', areaNames.get(item.area) ?? ''), element('span', 'check-text', item.text), face);
    showPeople(label, item);
    li.append(label);
    if (editing) li.append(renderActions(item));
    return li;
  }

  function renderActions(item) {
    const actions = element('div', 'check-actions');
    const edit = button('', 'check-action check-action-edit');
    edit.setAttribute('aria-label', `「${item.text}」を編集`);
    edit.title = '編集';
    edit.addEventListener('click', () => {
      editingId = item.id;
      render();
    });
    const remove = button('', 'check-action check-action-delete');
    remove.setAttribute('aria-label', `「${item.text}」を削除`);
    remove.title = '削除';
    remove.addEventListener('click', () => {
      const current = items.find(other => other.id === item.id);
      if (!current || !window.confirm(`「${current.text}」を削除しますか？`)) return;
      controller.edit({ op: 'delete', id: item.id });
    });
    actions.append(edit, remove);
    return actions;
  }

  function renderEditor(item) {
    const form = element('form', 'check-editor');
    const text = element('input');
    text.type = 'text';
    text.name = 'text';
    text.value = item.text;
    text.maxLength = CHECKLIST_MAX_TEXT;
    text.required = true;
    text.autocomplete = 'off';
    text.setAttribute('aria-label', '確認事項の内容');
    const area = areaSelect(item.area, 'エリア');
    const whoBefore = checklistWhoOf(checklistPeopleOf(item));
    const who = whoSelect(whoBefore, 'だれがやる？');
    const cancel = button('キャンセル', 'check-editor-cancel');
    cancel.addEventListener('click', () => {
      editingId = null;
      render();
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      const value = text.value.trim();
      if (!value) return;
      editingId = null;
      // Who is sent only when changed, so editing the words keeps each part as it is.
      controller.edit({ op: 'edit', id: item.id, text: value, area: area.value,
        ...(who.value !== whoBefore ? { people: checklistNeedsOf(who.value) } : {}) });
    });
    const actions = element('div', 'check-editor-actions');
    actions.append(area, who, cancel, button('保存', 'check-editor-save', 'submit'));
    form.append(text, actions);
    window.requestAnimationFrame(() => text.focus());
    return form;
  }

  // Show the selected area's items plus "all" items. Without the server and with nothing to show,
  // hide the panel; while editable, keep it so items can be added to an empty area.
  function filterByArea() {
    const area = selectedArea();
    let shown = 0;
    [...list.children].forEach(li => {
      const hidden = Boolean(area) && li.dataset.checkArea !== 'all' && li.dataset.checkArea !== area;
      if (li.hidden !== hidden) li.hidden = hidden;
      if (!li.hidden) shown += 1;
    });
    empty.hidden = shown > 0;
    panel.hidden = shown === 0 && !online;
    const name = areaNames.get(area) ?? '';
    if (area && areaHeading && areaHeading.textContent !== name) areaHeading.textContent = name;
    refresh();
  }

  function render() {
    // Keep shared items first without changing the server/cache order or the order within each group.
    const orderedItems = orderChecklistItems(items);
    const ids = new Set(items.map(item => item.id));
    rows.forEach((row, id) => {
      if (ids.has(id)) return;
      row.node.remove();
      rows.delete(id);
    });
    orderedItems.forEach((item, index) => {
      const mode = item.id === editingId ? 'editor' : editing ? 'actions' : 'normal';
      let row = rows.get(item.id);
      if (!row || row.mode !== mode) {
        row?.node.remove();
        row = { node: renderItem(item), mode };
        rows.set(item.id, row);
      }
      const li = row.node;
      if (li.dataset.checkArea !== item.area) li.dataset.checkArea = item.area;
      if (mode !== 'editor') {
        const box = li.querySelector('input[type="checkbox"]');
        if (box.checked !== isChecked(item)) box.checked = isChecked(item);
        const text = li.querySelector('.check-text');
        if (text.textContent !== item.text) text.textContent = item.text;
        if (mode === 'actions') {
          li.querySelector('.check-action-edit').setAttribute('aria-label', `「${item.text}」を編集`);
          li.querySelector('.check-action-delete').setAttribute('aria-label', `「${item.text}」を削除`);
        }
        const area = li.querySelector('.updates-area');
        const name = areaNames.get(item.area) ?? '';
        if (area.textContent !== name) area.textContent = name;
        const face = li.querySelector('.check-face');
        if (face.dataset.character !== item.character) face.dataset.character = item.character;
        showPeople(li.querySelector('.check-item'), item);
      }
      // Unchanged rows stay attached, including their image, focus and checkbox state.
      if (list.children[index] !== li) list.insertBefore(li, list.children[index] ?? null);
    });
    filterByArea();
  }

  function setOnline(value, message) {
    online = value;
    editToggle.hidden = !value;
    if (!value && editing) setEditing(false);
    status.dataset.shared = String(value);
    const text = message ?? (value
      ? 'チェックも編集も互いに共有されるよ'
      : 'サーバーに接続できないため、この端末だけに保存中…（編集はつながってから）');
    // Rewriting the same text would make screen readers announce it again on every refresh.
    if (status.textContent !== text) status.textContent = text;
    filterByArea();
  }

  function setEditing(value) {
    editing = value;
    editingId = null;
    panel.toggleAttribute('data-checks-editing', value);
    editToggle.setAttribute('aria-pressed', String(value));
    editToggle.textContent = value ? '完了' : '編集';
    addForm.hidden = !value;
    if (value) addArea.value = selectedArea() ?? 'all';
    if (value && addWho) addWho.value = 'both';
    render();
  }

  function toggleCheck(id, box) {
    box.closest('.check-item').setAttribute('data-check-changed', '');
    controller.check(id, box.checked);
  }

  function pull() { if (!editingId) return controller.pull(); }

  editToggle.addEventListener('click', () => setEditing(!editing));
  addForm.addEventListener('submit', event => {
    event.preventDefault();
    const text = addText.value.trim();
    if (!text) return;
    addText.value = '';
    controller.edit({ op: 'add', text, area: addArea.value, ...(addWho ? { people: checklistNeedsOf(addWho.value) } : {}) });
  });
  areas.subscribe(() => {
    filterByArea();
    if (editing) addArea.value = selectedArea() ?? 'all';
  });
  addArea.replaceChildren(...areaSelect('all', '追加するエリア').options);
  addWho?.replaceChildren(...whoSelect('both', 'だれがやる？').options);
  if (addWho) addWho.value = 'both';
  // Pick up the other person's changes when the list is opened or the tab comes back.
  panel.addEventListener('toggle', () => { if (panel.open) pull(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') pull();
  });
  window.addEventListener('online', pull);
  const controller = createChecklistController({ seedItems, gateway, cache, onChange(state) {
    items = state.items;
    setOnline(state.online, state.message);
    if (!editingId) render();
  } });
  items = controller.snapshot().items;
  render();
  pull();
  return controller;
}
