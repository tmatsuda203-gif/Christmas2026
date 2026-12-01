// Editable checklist shared through /api/checklist (Cloudflare KV, see worker.js).
// The server list is authoritative. The last list is cached in the browser so the page shows it
// at once, and ticks made while offline are kept and sent again once the server answers.
// Editing (add, edit, delete) is only offered while the server is reachable.
const checklistApi = '/api/checklist';
const checklistCacheKey = 'christmas2026-checklist';
const legacyChecksKey = 'christmas2026-checks';

function initializeChecklist(panel, list, refresh) {
  const status = panel.querySelector('[data-checks-status]');
  const editToggle = panel.querySelector('[data-checks-edit]');
  const addForm = panel.querySelector('[data-checks-add]');
  const addText = addForm.elements.text;
  const addArea = addForm.elements.area;
  const empty = panel.querySelector('[data-checks-empty]');
  const areaHeading = panel.querySelector('[data-checks-area]');
  const tabs = [...document.querySelectorAll('.area-tabs [role="tab"]')];
  const areaNames = new Map(tabs.map(tab => [tab.getAttribute('aria-controls'), tab.textContent.trim()]));
  areaNames.set('all', '全エリア');

  // The items written in index.html seed the server list on the very first visit.
  const seedItems = itemsFromMarkup();
  let items = readChecklistCache() ?? seedItems;
  let online = false;
  let editing = false;
  let editingId = null;
  let localChanges = 0;
  const pendingChecks = new Map();

  function itemsFromMarkup() {
    const legacy = readJson(legacyChecksKey) ?? {};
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
    return document.querySelector('.area-tabs [role="tab"][aria-selected="true"]')?.getAttribute('aria-controls');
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
    return pendingChecks.has(item.id) ? pendingChecks.get(item.id) : item.checked;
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
    box.addEventListener('change', () => toggleCheck(item, box));
    const face = element('span', 'check-face');
    face.dataset.character = item.character;
    face.setAttribute('aria-hidden', 'true');
    label.append(box, element('span', 'updates-area', areaNames.get(item.area) ?? ''), element('span', 'check-text', item.text), face);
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
      if (!window.confirm(`「${item.text}」を削除しますか？`)) return;
      send({ op: 'delete', id: item.id }, () => { items = items.filter(other => other.id !== item.id); });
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
    text.maxLength = 200;
    text.required = true;
    text.autocomplete = 'off';
    text.setAttribute('aria-label', '確認事項の内容');
    const area = areaSelect(item.area, 'エリア');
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
      send({ op: 'edit', id: item.id, text: value, area: area.value }, () => {
        items = items.map(other => (other.id === item.id ? { ...other, text: value, area: area.value } : other));
      });
    });
    const actions = element('div', 'check-editor-actions');
    actions.append(area, cancel, button('保存', 'check-editor-save', 'submit'));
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
      li.hidden = Boolean(area) && li.dataset.checkArea !== 'all' && li.dataset.checkArea !== area;
      if (!li.hidden) shown += 1;
    });
    empty.hidden = shown > 0;
    panel.hidden = shown === 0 && !online;
    if (area && areaHeading) areaHeading.textContent = areaNames.get(area) ?? '';
    refresh();
  }

  function render() {
    // Keep shared items first without changing the server/cache order or the order within each group.
    const orderedItems = [...items].sort((left, right) => Number(right.area === 'all') - Number(left.area === 'all'));
    list.replaceChildren(...orderedItems.map(renderItem));
    filterByArea();
  }

  // Replace the list with the server copy. When only ticks changed, update the boxes in place so a
  // character's animation is not cut short by rebuilding the row.
  function applyItems(next) {
    const shape = entries => JSON.stringify(entries.map(({ checked, ...rest }) => rest));
    const sameShape = shape(next) === shape(items);
    items = next;
    writeJson(checklistCacheKey, items);
    if (!sameShape || editingId) {
      if (!editingId) render();
      return;
    }
    list.querySelectorAll('input[type="checkbox"][data-check-id]').forEach(box => {
      const item = items.find(other => other.id === box.dataset.checkId);
      if (item) box.checked = isChecked(item);
    });
    refresh();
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
    render();
  }

  async function request(body) {
    const response = await fetch(checklistApi, body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : { cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    return { ok: response.ok, items: Array.isArray(data.items) ? data.items : null };
  }

  // Apply an edit at once, then save it. If it cannot be saved, go back to the previous list,
  // or to the server's current list when the server refused it (e.g. the item was already deleted).
  async function send(body, optimistic) {
    const before = items;
    localChanges += 1;
    optimistic?.();
    render();
    let result;
    try {
      result = await request(body);
    } catch {
      items = before;
      render();
      setOnline(false);
      return;
    }
    if (result.items) applyItems(result.items);
    else if (!result.ok) {
      items = before;
      render();
    }
    setOnline(true, result.ok ? undefined : 'うまく保存できなかったよ。最新の内容を確認してもう一度試してね');
  }

  function toggleCheck(item, box) {
    box.closest('.check-item').setAttribute('data-check-changed', '');
    pendingChecks.set(item.id, box.checked);
    refresh();
    saveCheck(item.id, box.checked);
  }

  async function saveCheck(id, checked) {
    localChanges += 1;
    try {
      const result = await request({ op: 'check', id, checked });
      if (result.ok && pendingChecks.get(id) === checked) pendingChecks.delete(id);
      if (result.items) applyItems(result.items);
      if (!result.ok && !result.items) throw new Error('rejected');
      setOnline(true);
    } catch {
      setOnline(false);
    }
    writeJson(checklistCacheKey, items.map(item => ({ ...item, checked: isChecked(item) })));
  }

  async function pull() {
    if (editingId) return;
    const changesAtStart = localChanges;
    try {
      let result = await request();
      if (!result.ok) throw new Error('unavailable');
      if (!result.items) result = await request({ op: 'seed', items: seedItems });
      if (!result.items) throw new Error('unavailable');
      // Skip a stale answer if something was changed while it was loading.
      if (localChanges !== changesAtStart) return;
      applyItems(result.items);
      setOnline(true);
      pendingChecks.forEach((checked, id) => saveCheck(id, checked));
    } catch {
      setOnline(false);
    }
  }

  editToggle.addEventListener('click', () => setEditing(!editing));
  addForm.addEventListener('submit', event => {
    event.preventDefault();
    const text = addText.value.trim();
    if (!text) return;
    addText.value = '';
    send({ op: 'add', text, area: addArea.value });
  });
  const tablist = document.querySelector('.area-tabs');
  if (tablist) {
    new MutationObserver(() => {
      filterByArea();
      if (editing) addArea.value = selectedArea() ?? 'all';
    }).observe(tablist, { subtree: true, attributeFilter: ['aria-selected'] });
  }
  addArea.replaceChildren(...areaSelect('all', '追加するエリア').options);
  // Pick up the other person's changes when the list is opened or the tab comes back.
  panel.addEventListener('toggle', () => { if (panel.open) pull(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') pull();
  });
  render();
  pull();
}

function readChecklistCache() {
  const value = readJson(checklistCacheKey);
  const valid = Array.isArray(value) && value.every(item => item && typeof item.id === 'string'
    && typeof item.text === 'string' && typeof item.area === 'string' && typeof item.character === 'string');
  return valid ? value : null;
}

function readJson(key) {
  try {
    return JSON.parse(window.localStorage.getItem(key));
  } catch {
    return null;
  }
}

function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing may block storage: the list still works until reload.
  }
}
