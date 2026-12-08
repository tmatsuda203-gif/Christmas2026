import {
  SCHEDULE_AREAS, SCHEDULE_ICONS, SCHEDULE_MAX_LABEL, SCHEDULE_MAX_STOPS, travelIcon, validScheduleTime
} from '../shared/schedule-rules.js';

// The page markup seeds the editable day schedule; restaurant cards stay the comparison's source.
const ICONS = {
  meeting: '<path d="M12 21s-6.5-5.6-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21Z"/><circle cx="12" cy="10.5" r="2.3"/>',
  walk: '<circle cx="13.2" cy="4.6" r="1.8"/><path d="m12.7 8.2-.9 5"/><path d="m11.8 13.2-2.4 7.3"/><path d="m11.8 13.2 2.1 3 1 4.3"/><path d="m12.6 9.2-2.9 2.4"/><path d="m12.6 9.2 2.9 2.6"/>',
  train: '<rect x="6" y="3.5" width="12" height="13.5" rx="3"/><path d="M6 10.5h12M10 6.5h4"/><circle cx="9.3" cy="13.7" r=".9"/><circle cx="14.7" cy="13.7" r=".9"/><path d="m10 17-1.5 3.5M14 17l1.5 3.5"/>',
  car: '<path d="M5.5 11.5 7.2 7a1.8 1.8 0 0 1 1.7-1.2h6.2A1.8 1.8 0 0 1 16.8 7l1.7 4.5"/><rect x="3.5" y="11.5" width="17" height="5.5" rx="1.6"/><path d="M6 17v2M18 17v2"/><circle cx="7.5" cy="14.2" r=".9"/><circle cx="16.5" cy="14.2" r=".9"/>',
  skate: '<path d="M6 3.5h4.5v6l6.2 2.2a2.6 2.6 0 0 1 1.8 2.5V16H6Z"/><path d="M3.5 19.5h14.8a2.6 2.6 0 0 0 2.2-1.2"/><path d="M8.5 16v3.5M15.5 16v3.5"/>',
  cafe: '<path d="M4.5 9.5h12v3.5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5Z"/><path d="M16.5 11h1.3a2.4 2.4 0 0 1 0 4.8h-1.9"/><path d="M8.5 3.5c-.8 1 .8 1.8 0 3M12.5 3.5c-.8 1 .8 1.8 0 3"/>',
  lights: '<path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z"/><path d="m18.5 15 .7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7Z"/>',
  dinner: '<path d="M7.5 3.5h9l-.6 5a3.9 3.9 0 0 1-7.8 0Z"/><path d="M12 12.5v7M8.5 20h7"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 7.8v.2"/>'
};
const ICON_NAMES = {
  meeting: '集合', walk: '徒歩', train: '電車', car: '車・タクシー', skate: 'スケート',
  cafe: 'カフェ', lights: 'イルミ', dinner: 'ディナー', clock: '時計', info: 'その他'
};
const GLASS = '<path d="M2 1h8l-.5 4a3.5 3.5 0 0 1-2.75 3.05v5.35H9.2V15H2.8v-1.6h2.45V8.05A3.5 3.5 0 0 1 2.5 5Z"/>';
// A short pause lets a time picker or several quick changes become one shared save.
const SAVE_DELAY = 600;

function node(tag, className, text) {
  const result = document.createElement(tag);
  if (className) result.className = className;
  if (text) result.textContent = text;
  return result;
}

function hiddenText(text) {
  return node('span', 'plan-sr', text);
}

function icon(name) {
  const result = node('span', `plan-icon plan-icon-${name}`);
  result.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
  return result;
}

function phaseOf(heading) {
  if (heading.closest('.scene-night')) return 'night';
  if (heading.closest('.scene-sunset')) return 'sunset';
  return 'day';
}

// The page markup supplies the first schedule and the sections the stops link to.
function readStops(panel) {
  const sources = [];
  panel.querySelectorAll('h2').forEach(heading => {
    if (heading.closest('details')) return;
    const time = heading.parentElement.querySelector('time[datetime]');
    if (!time || !heading.id) return;
    let label = heading.textContent.trim();
    let kind = travelIcon(label);
    if (heading.closest('.meeting')) [kind, label] = ['meeting', '集合'];
    else if (heading.closest('.skate-gallery')) [kind, label] = ['skate', 'スケート'];
    else if (heading.closest('.cafe-section')) [kind, label] = ['cafe', 'カフェ'];
    else if (heading.closest('[data-stage="lights"]')) [kind, label] = ['lights', 'イルミ'];
    else if (heading.closest('.dinner-stop')) [kind, label] = ['dinner', 'ディナー'];
    const datetime = time.getAttribute('datetime');
    sources.push({
      heading, time, datetime, text: time.textContent, phase: phaseOf(heading), dinner: kind === 'dinner',
      stop: { id: heading.id, target: heading.id, time: datetime.slice(11, 16), label: label.slice(0, SCHEDULE_MAX_LABEL), icon: kind }
    });
  });
  return sources;
}

function field(tag, name, label) {
  const result = node(tag);
  result.setAttribute('name', name);
  result.setAttribute('aria-label', label);
  return result;
}

function button(className, label, type = 'button') {
  const result = node('button', className);
  result.type = type;
  result.title = label;
  result.setAttribute('aria-label', label);
  return result;
}

// One row: time, an icon chip over a native select, the name, and delete (or add).
function stopFields(stop) {
  const form = node('form', stop ? 'plan-editor-row' : 'plan-editor-add');
  const time = field('input', 'time', '時刻');
  time.type = 'time';
  time.required = true;
  // The clock button is hidden for room, so a click on the field opens the browser's picker.
  time.addEventListener('click', () => {
    try { time.showPicker?.(); } catch {
      // Older browsers keep their own way of choosing a time.
    }
  });
  const chip = node('span', 'plan-editor-icon');
  const preview = node('span', 'plan-editor-icon-preview');
  const select = field('select', 'icon', 'アイコン');
  SCHEDULE_ICONS.forEach(name => {
    const option = node('option', '', ICON_NAMES[name]);
    option.value = name;
    select.append(option);
  });
  chip.append(preview, select);
  const label = field('input', 'label', stop ? '名前' : '追加する予定の名前');
  label.type = 'text';
  label.maxLength = SCHEDULE_MAX_LABEL;
  label.required = true;
  label.autocomplete = 'off';
  label.enterKeyHint = stop ? 'done' : 'enter';
  if (!stop) label.placeholder = '予定を追加';
  const action = stop ? button('plan-editor-delete', '削除') : button('plan-editor-add-button', '追加', 'submit');
  form.append(time, chip, label, action);
  return { form, time, select, preview, label, action };
}

function showIcon(fields) {
  fields.preview.replaceChildren(icon(SCHEDULE_ICONS.includes(fields.select.value) ? fields.select.value : 'clock'));
}

function fill(fields, stop) {
  fields.time.value = stop.time;
  fields.label.value = stop.label;
  fields.select.value = stop.icon;
  showIcon(fields);
  fields.action.setAttribute('aria-label', `「${stop.label}」を削除`);
}

function buildOverview(panel, sources, dinnerCount, schedule) {
  const area = panel.id;
  const overview = node('section', 'plan-overview');
  const title = node('h2', 'plan-sr', '一日の流れ');
  title.setAttribute('id', `${area}-plan-overview-title`);
  overview.setAttribute('aria-labelledby', title.id);
  const rail = node('ol', 'plan-overview-stops');
  overview.append(title, rail);
  const date = sources[0].datetime.slice(0, 11);
  const byTarget = new Map(sources.map(source => [source.stop.target, source]));
  // Native fragment links can focus the destination without adding it to Tab order.
  sources.forEach(source => source.heading.setAttribute('tabindex', '-1'));

  function renderRail(stops) {
    let phase = 'day';
    rail.replaceChildren(...stops.map(stop => {
      const source = byTarget.get(stop.target);
      // A stop without a section takes the colour of the stop before it.
      if (source) phase = source.phase;
      const entry = node(source ? 'a' : 'span', 'plan-overview-stop');
      if (source) entry.setAttribute('href', `#${stop.target}`);
      entry.setAttribute('data-phase', phase);
      const time = node('time', '', stop.time);
      time.setAttribute('datetime', `${date}${stop.time}:00+09:00`);
      const name = node('span', 'plan-overview-label', stop.label);
      entry.append(time, icon(SCHEDULE_ICONS.includes(stop.icon) ? stop.icon : 'clock'), name);
      if (source?.dinner && dinnerCount) {
        // The badge on the icon shows these are candidates without another line of copy.
        name.append(hiddenText('候補'));
        const badge = node('span', 'plan-overview-count', String(dinnerCount));
        badge.append(hiddenText('店'));
        entry.append(badge);
      }
      const item = node('li');
      item.append(entry);
      return item;
    }));
    rail.style.setProperty('--plan-count', String(stops.length));
    rail.classList.toggle('is-crowded', stops.length > 6);
  }

  // Edited start times are shown in the body too. The HTML files keep their original times.
  function syncBody(stops) {
    sources.forEach(source => {
      const stop = stops.find(entry => entry.target === source.stop.target);
      const text = stop ? stop.time : source.text;
      const datetime = stop ? `${source.datetime.slice(0, 11)}${stop.time}:00${source.datetime.slice(19)}` : source.datetime;
      if (source.time.textContent !== text) source.time.textContent = text;
      if (source.time.getAttribute('datetime') !== datetime) source.time.setAttribute('datetime', datetime);
    });
  }

  const seed = sources.map(source => source.stop);
  if (!schedule || !SCHEDULE_AREAS.includes(area)) {
    renderRail(seed);
    return overview;
  }

  const editorId = `${area}-plan-editor`;
  // A round pencil on the card's lower edge; the editor's own heading holds 完了.
  const open = button('plan-edit-open', '予定を編集');
  open.hidden = true;
  open.setAttribute('aria-expanded', 'false');
  open.setAttribute('aria-controls', editorId);
  open.setAttribute('data-plan-edit', '');
  const alert = node('p', 'plan-overview-alert');
  alert.setAttribute('role', 'status');

  const editor = node('div', 'plan-editor');
  editor.setAttribute('id', editorId);
  editor.hidden = true;
  const head = node('div', 'plan-editor-head');
  const heading = node('div', 'plan-editor-heading');
  const headingTitle = node('p', 'plan-editor-title', '予定を編集');
  const hint = node('p', 'plan-editor-hint');
  hint.setAttribute('role', 'status');
  heading.append(headingTitle, hint);
  const done = node('button', 'plan-edit-done', '完了');
  done.type = 'button';
  done.setAttribute('data-plan-edit', '');
  head.append(heading, done);
  const list = node('ul', 'plan-editor-list');
  const add = stopFields(null);
  editor.append(head, list, add.form);
  overview.append(alert, editor, open);

  const rows = new Map();
  let editing = false;
  let editable = false;
  let shown = '';

  function createRow(stop) {
    const fields = stopFields(stop);
    const row = { fields, stop, dirty: false, timer: 0, item: node('li') };
    row.item.append(fields.form);
    row.save = () => {
      window.clearTimeout(row.timer);
      row.timer = 0;
      if (!row.dirty) return;
      const label = fields.label.value.trim();
      // An unfinished entry waits; leaving the editor discards it.
      if (!label || !validScheduleTime(fields.time.value)) return;
      row.dirty = false;
      if (label === row.stop.label && fields.time.value === row.stop.time && fields.select.value === row.stop.icon) return;
      void schedule.edit({ op: 'edit', area, id: row.stop.id, time: fields.time.value, label, icon: fields.select.value });
    };
    // Typing in one row is not overwritten when the other person's change arrives.
    fields.form.addEventListener('input', () => { row.dirty = true; });
    fields.form.addEventListener('change', () => {
      row.dirty = true;
      showIcon(fields);
      window.clearTimeout(row.timer);
      row.timer = window.setTimeout(row.save, SAVE_DELAY);
    });
    fields.form.addEventListener('submit', event => {
      event.preventDefault();
      row.dirty = true;
      row.save();
    });
    fields.action.addEventListener('click', () => {
      if (!window.confirm(`「${row.stop.label}」を予定から削除しますか？`)) return;
      window.clearTimeout(row.timer);
      row.dirty = false;
      void schedule.edit({ op: 'delete', area, id: row.stop.id });
    });
    fill(fields, stop);
    return row;
  }

  function renderEditor(stops) {
    const ids = new Set(stops.map(stop => stop.id));
    rows.forEach((row, id) => {
      if (ids.has(id)) return;
      window.clearTimeout(row.timer);
      row.item.remove();
      rows.delete(id);
    });
    stops.forEach((stop, index) => {
      let row = rows.get(stop.id);
      if (!row) {
        row = createRow(stop);
        rows.set(stop.id, row);
      } else if (!row.dirty) fill(row.fields, stop);
      row.stop = stop;
      // An added stop can be changed once the server has given it an ID.
      [row.fields.time, row.fields.select, row.fields.label, row.fields.action]
        .forEach(control => { control.disabled = Boolean(stop.pending); });
      if (list.children[index] !== row.item) list.insertBefore(row.item, list.children[index] ?? null);
    });
    add.form.hidden = stops.length >= SCHEDULE_MAX_STOPS;
  }

  function setEditing(value) {
    editing = value;
    if (value) overview.setAttribute('data-plan-editing', '');
    else {
      overview.removeAttribute('data-plan-editing');
      // Leaving the editor sends finished changes and discards unfinished ones.
      rows.forEach(row => row.save());
      rows.forEach(row => row.item.remove());
      rows.clear();
    }
    editor.hidden = !value;
    open.hidden = value || !editable;
    open.setAttribute('aria-expanded', String(value));
  }

  function update() {
    const state = schedule.snapshot(area);
    // Another area's change also notifies; an unchanged rail keeps its links and keyboard focus.
    const shownKey = JSON.stringify(state.stops);
    if (shownKey !== shown) {
      shown = shownKey;
      renderRail(state.stops);
      syncBody(state.stops);
    }
    editable = state.editable;
    if (!editable && editing) setEditing(false);
    open.hidden = editing || !editable;
    if (editing) renderEditor(state.stops);
    const hintText = state.message ?? (state.saving ? '保存中…' : '変更は自動で保存され、相手にも共有されるよ');
    const alertText = editing ? '' : state.message ?? '';
    // Rewriting the same text would make screen readers announce it again.
    if (hint.textContent !== hintText) hint.textContent = hintText;
    if (alert.textContent !== alertText) alert.textContent = alertText;
  }

  open.addEventListener('click', () => {
    setEditing(true);
    update();
    done.focus();
  });
  done.addEventListener('click', () => {
    setEditing(false);
    update();
    if (!open.hidden) open.focus();
  });
  add.select.value = 'clock';
  showIcon(add);
  add.form.addEventListener('change', () => showIcon(add));
  add.form.addEventListener('submit', event => {
    event.preventDefault();
    const label = add.label.value.trim();
    if (!label || !validScheduleTime(add.time.value)) return;
    void schedule.edit({ op: 'add', area, time: add.time.value, label, icon: add.select.value });
    add.label.value = '';
    add.time.value = '';
  });
  schedule.register(area, seed);
  schedule.subscribe(update);
  update();
  return overview;
}

function drinkMeter(card) {
  const score = Number(card.querySelector('.drink-meter')?.getAttribute('data-drink-score'));
  if (!Number.isInteger(score) || score < 1 || score > 5) return null;
  const meter = node('span', 'comparison-drink');
  meter.setAttribute('role', 'img');
  meter.setAttribute('aria-label', `お酒 5段階中${score}`);
  meter.innerHTML = Array.from({ length: 5 }, (_, index) => (
    `<svg${index < score ? ' class="is-filled"' : ''} viewBox="0 0 12 16" aria-hidden="true">${GLASS}</svg>`
  )).join('');
  return meter;
}

function buildComparison(panel, cards) {
  const comparison = node('details', 'dinner-comparison');
  const summary = node('summary');
  const comparisonTitle = `${panel.id}-dinner-comparison-title`;
  summary.setAttribute('id', comparisonTitle);
  const faces = node('span', 'comparison-faces');
  faces.setAttribute('aria-hidden', 'true');
  const label = node('span', 'comparison-summary-label');
  label.append(hiddenText('ディナー候補'), node('span', '', `${cards.length}店を比較`));
  summary.append(faces, label);
  comparison.append(summary);

  const list = node('ul', 'comparison-list');
  list.setAttribute('aria-labelledby', comparisonTitle);
  cards.forEach(card => {
    const name = card.querySelector('.store-actions')?.getAttribute('aria-label') || card.querySelector('h4').textContent;
    const photo = card.querySelector('.restaurant-photo img')?.getAttribute('src');
    const pick = card.querySelector('.pick-label');
    const item = node('li', pick ? 'comparison-store is-pick' : 'comparison-store');

    const link = node('a', 'comparison-link');
    link.setAttribute('href', `#${card.id}`);
    const thumb = node('span', 'comparison-thumb');
    thumb.setAttribute('aria-hidden', 'true');
    if (photo) {
      const image = node('img');
      image.setAttribute('src', photo);
      image.setAttribute('alt', '');
      image.setAttribute('loading', 'lazy');
      thumb.append(image);
      faces.append(image.cloneNode(true));
    }
    const heading = node('span', 'comparison-name');
    heading.append(node('strong', '', name));
    if (pick) heading.append(node('span', 'comparison-pick', pick.textContent));
    heading.append(node('span', 'comparison-place', card.querySelector('.restaurant-meta span')?.textContent));
    link.append(thumb, heading);

    const score = card.querySelector('.score');
    if (score) {
      const rating = node('span', 'comparison-score', score.textContent.replace('★', '').trim());
      rating.setAttribute('aria-label', score.getAttribute('aria-label') || '');
      rating.setAttribute('role', 'img');
      link.append(rating);
    }

    const facts = node('div', 'comparison-facts');
    const meter = drinkMeter(card);
    if (meter) facts.append(meter);
    const duration = node('span', 'comparison-duration');
    duration.append(icon('clock'), hiddenText('時間：'));
    const durationText = card.querySelector('.duration')?.textContent;
    if (durationText) duration.append(node('span', '', durationText));
    else {
      // Do not infer a time; keep the gap visible as a dash and readable as text.
      const gap = node('span', 'comparison-missing', '—');
      gap.setAttribute('aria-hidden', 'true');
      duration.append(gap, hiddenText('本文に記載なし'));
    }
    facts.append(duration);

    const status = card.querySelector('.xmas-status')?.textContent;
    const caution = card.querySelector('.course-caution')?.textContent;
    let course;
    if (caution) {
      course = node('details', 'comparison-course');
      const toggle = node('summary', 'comparison-status', status);
      toggle.append(icon('info'), hiddenText('予約条件'));
      course.append(toggle, node('p', 'comparison-caution', caution));
    } else {
      course = node('div', 'comparison-course');
      course.append(node('span', 'comparison-status', status));
    }

    card.setAttribute('tabindex', '-1');
    item.append(link, facts, course);
    list.append(item);
  });
  comparison.append(list);
  return comparison;
}

export function initializePlanOverview(panel, schedule) {
  const day = panel.querySelector('.scene-day .scene-inner');
  const dinner = panel.querySelector('.dinner-stop');
  if (!day || !dinner || panel.querySelector('.plan-overview')) return;

  const cards = [...dinner.querySelectorAll('article.restaurant')];
  const sources = readStops(panel);
  if (!sources.length) return;
  day.insertBefore(buildOverview(panel, sources, cards.length, schedule), day.children[0]);

  if (!cards.length) return;
  dinner.insertBefore(buildComparison(panel, cards), dinner.children[1]);
}
