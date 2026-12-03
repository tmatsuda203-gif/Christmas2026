const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { compileModule, withoutImports, createModuleLoader, moduleFiles } = require('./module_harness.cjs');
const publicDir = path.join(__dirname, '..', 'public');

class Element {
  constructor(tag = 'div', attrs = {}, text = '') {
    this.tag = tag;
    this.attrs = { ...attrs };
    this.children = [];
    this.parent = null;
    this.text = text;
    this.events = {};
    this.hidden = 'hidden' in attrs;
    this.dataset = Object.fromEntries(Object.entries(attrs).filter(([key]) => key.startsWith('data-'))
      .map(([key, value]) => [key.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase()), value]));
    this.style = {
      values: {},
      setProperty(key, value) { this.values[key] = value; },
      getPropertyValue(key) { return String(this.values[key] ?? ''); },
      removeProperty(key) { delete this.values[key]; }
    };
    this.classList = {
      contains: value => this.className.split(' ').includes(value),
      add: value => { if (!this.classList.contains(value)) this.className = `${this.className} ${value}`.trim(); },
      remove: value => { this.className = this.className.split(' ').filter(item => item !== value).join(' '); },
      toggle: (value, on) => { if (on) this.classList.add(value); else this.classList.remove(value); }
    };
    this.clientWidth = 320;
    this.scrollLeft = 0;
    this.top = 0;
  }
  get id() { return this.attrs.id; }
  get parentElement() { return this.parent; }
  get className() { return this.attrs.class || ''; }
  set className(value) { this.attrs.class = value; }
  get textContent() { return this.text + this.children.map(child => child.textContent).join(''); }
  set textContent(value) { this.children = []; this.text = value; }
  get childElementCount() { return this.children.length; }
  getAttribute(key) { return this.attrs[key] ?? null; }
  hasAttribute(key) { return key in this.attrs; }
  setAttribute(key, value) { this.attrs[key] = String(value); }
  removeAttribute(key) { delete this.attrs[key]; }
  append(...nodes) { nodes.forEach(node => { node.parent = this; this.children.push(node); }); }
  replaceChildren(...nodes) { this.children = []; this.text = ''; this.append(...nodes); }
  insertBefore(node, reference) {
    if (node === reference) return node;
    if (node.parent) node.remove();
    const index = reference === null ? this.children.length : this.children.indexOf(reference);
    assert.ok(index >= 0, 'insertBefore reference must belong to this element');
    node.parent = this;
    this.children.splice(index, 0, node);
    return node;
  }
  remove() { this.parent.children = this.parent.children.filter(child => child !== this); }
  addEventListener(type, listener) { (this.events[type] ||= []).push(listener); }
  emit(type, data = {}) { return Promise.all((this.events[type] || []).map(fn => fn({ preventDefault() {}, ...data }))); }
  contains(node) { return node === this || this.children.some(child => child.contains(node)); }
  matches(selector) {
    const tag = selector.match(/^[\w-]+/);
    if (tag && this.tag !== tag[0]) return false;
    for (const [, name] of selector.matchAll(/\.([\w-]+)/g)) if (!this.classList.contains(name)) return false;
    for (const [, key, value] of selector.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)) {
      if (!this.hasAttribute(key) || (value !== undefined && this.getAttribute(key) !== value)) return false;
    }
    return true;
  }
  querySelectorAll(selector) {
    const parts = selector.trim().split(/\s+/);
    const all = [];
    const visit = parent => parent.children.forEach(node => { all.push(node); visit(node); });
    visit(this);
    return all.filter(node => {
      if (!node.matches(parts[parts.length - 1])) return false;
      let parent = node.parent;
      for (let i = parts.length - 2; i >= 0; i--) {
        while (parent && !parent.matches(parts[i])) parent = parent.parent;
        if (!parent) return false;
        parent = parent.parent;
      }
      return true;
    });
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  closest(selector) { return this.matches(selector) ? this : this.parent?.closest(selector); }
  getBoundingClientRect() { return { top: this.top - (this.scrollY?.() || 0), left: 0, width: 320, height: 100 }; }
  scrollTo(options) { this.scrollLeft = options.left; this.emit('scroll'); this.lastScroll = options; }
  scrollIntoView() { this.scrolledIntoView = true; }
  focus() {
    this.focused = true;
    let root = this;
    while (root.parent) root = root.parent;
    if (root.tag === 'document') root.activeElement = this;
  }
  select() { this.selected = true; }
  cloneNode(deep = false) {
    const clone = new Element(this.tag, this.attrs, this.text);
    if (deep) clone.append(...this.children.map(child => child.cloneNode(true)));
    return clone;
  }
}

const element = (tag, cls, text) => new Element(tag, cls ? { class: cls } : {}, text);

function environment(randomValues = [0, 0]) {
  const document = new Element('document');
  document.documentElement = element('html');
  document.body = new Element('body', { 'data-sky-motion': '' });
  document.append(document.documentElement);
  document.documentElement.append(document.body);
  document.hidden = false;
  document.createElement = tag => element(tag);
  document.getElementById = id => document.querySelectorAll('[id]').find(node => node.id === id);
  const window = new Element('window');
  const media = new Element('media');
  media.matches = false;
  window.matchMedia = () => media;
  window.scrollY = 0;
  window.innerHeight = 800;
  window.location = { hash: '', href: 'https://example.test/' };
  window.history = { replaceState(_state, _title, url) { window.location.hash = url; } };
  window.visualViewport = new Element('viewport');
  let now = 0;
  let nextId = 0;
  const timers = new Map();
  const frames = new Map();
  window.setTimeout = (fn, delay) => { const id = ++nextId; timers.set(id, { fn, at: now + delay }); return id; };
  window.clearTimeout = id => timers.delete(id);
  window.requestAnimationFrame = fn => { const id = ++nextId; frames.set(id, fn); return id; };
  window.cancelAnimationFrame = id => frames.delete(id);
  const math = Object.create(Math);
  math.random = () => randomValues.shift() ?? .5;
  const context = vm.createContext({ document, window, URL, Math: math, performance: { now: () => now }, console });
  const loadModule = createModuleLoader(context);
  const load = names => names.forEach(name => Object.assign(context, loadModule(path.join(publicDir, name))));
  const flush = () => { const pending = [...frames.values()]; frames.clear(); pending.forEach(fn => fn(now)); };
  const advance = ms => {
    now += ms;
    for (const [id, timer] of [...timers]) if (timer.at <= now) { timers.delete(id); timer.fn(); }
  };
  return { document, window, media, context, load, flush, advance, timers };
}

function addSky(env) {
  const sky = element('div', 'sky');
  ['shooting-star', 'santa-sleigh', 'santa-dust'].forEach(cls => sky.append(element('span', cls)));
  env.document.body.append(sky);
  return sky;
}

function addGallery(panel, count = 2, illumination = false) {
  const gallery = element('section', illumination ? 'light-gallery' : 'skate-gallery');
  if (!illumination) gallery.setAttribute('data-stage', 'skate');
  const layout = element('details', illumination ? 'gallery-layout' : 'skate-layout');
  layout.open = !illumination;
  const track = element('div', illumination ? 'gallery-track' : 'skate-track');
  const thumbnails = element('div', 'gallery-thumbnails');
  for (let i = 0; i < count; i++) thumbnails.append(element('button'));
  gallery.append(layout, track, thumbnails);
  panel.append(gallery);
  return { gallery, layout, track, thumbnails };
}

function checkRatings() {
  const env = environment();
  const rating = element('section', 'skate-rating');
  const row = new Element('div', { class: 'skate-rating-row', 'data-rating': 'rental', 'data-score': '4' });
  row.append(element('dt', '', 'レンタル充実度'), element('dd'));
  const note = new Element('div', { 'data-rating-note': 'rental' });
  const value = new Element('span', { 'data-rating-score': '' });
  const reason = element('dd'); reason.append(value);
  note.append(element('dt'), reason);
  rating.append(row, note); env.document.body.append(rating);
  env.load(['js/ui/ratings.js']);
  for (const score of [4, 'unrated', 2, 5, 'unrated']) {
    row.dataset.score = String(score);
    env.context.initializeRatings();
    const stars = row.querySelector('.skate-rating-stars');
    const unrated = score === 'unrated';
    assert.equal(stars.getAttribute('aria-label'), unrated ? '未評価' : `5点満点中${score}点`);
    assert.equal(stars.textContent, unrated ? '—' : '★'.repeat(score) + '☆'.repeat(5 - score));
    assert.equal(stars.classList.contains('skate-rating-unrated'), unrated);
    assert.equal(note.querySelector('dt').textContent, `レンタル充実度 · ${unrated ? '未評価' : `${score}点`}`);
    assert.equal(value.textContent, unrated ? '—' : `★${score}つ`);
    assert.equal(row.querySelector('dd').children.length, 1);
  }
}

function checkTabsAndGalleries() {
  const env = environment();
  const tablist = element('div', 'area-tabs');
  const label = new Element('span', { 'data-active-area': '' });
  env.document.body.append(tablist, label);
  const panels = ['roppongi', 'futakotamagawa', 'marunouchi'].map((id, index) => {
    const panel = new Element('section', { class: 'area-panel', id }); panel.hidden = index !== 0;
    env.document.body.append(panel);
    const tab = new Element('button', { role: 'tab', 'aria-controls': id }, id); tablist.append(tab);
    return panel;
  });
  const first = addGallery(panels[0], 5);
  const second = addGallery(panels[1], 2);
  const lights = addGallery(panels[0], 6, true);
  const otherLights = addGallery(panels[1], 5, true);
  const nested = new Element('h3', { id: 'nested-cafe' }); panels[1].append(nested);
  const extra = element('details', 'extra'); extra.open = false;
  const optionalEvent = new Element('section', { id: 'optional-event' }); extra.append(optionalEvent); panels[0].append(extra);
  env.window.location.hash = '#nested-cafe';
  env.load(['js/areas/area-tabs.js', 'js/ui/galleries.js', 'js/ui/accessibility.js']);
  let changes = 0; let layoutChanges = 0;
  const update = env.context.initializeGalleries(() => layoutChanges++);
  const selectArea = env.context.initializeAreaTabs(() => { changes++; update(); });
  assert.deepEqual(panels.map(panel => panel.hidden), [true, false, true]);
  assert.equal(label.textContent, 'futakotamagawa');
  tablist.children[1].emit('keydown', { key: 'ArrowRight' });
  assert.equal(env.window.location.hash, '#marunouchi');
  assert.equal(tablist.children[2].getAttribute('aria-selected'), 'true');
  tablist.children[2].emit('keydown', { key: 'Home' });
  assert.equal(env.window.location.hash, '#roppongi');
  assert.equal(tablist.children[0].tabIndex, 0);
  first.thumbnails.children[3].emit('click');
  assert.equal(first.track.scrollLeft, 960);
  assert.equal(first.thumbnails.children[3].getAttribute('aria-current'), 'true');
  assert.equal(first.gallery.style.values['--gallery-count'], 5);
  assert.equal(second.gallery.style.values['--gallery-count'], 2);
  env.media.matches = true;
  second.thumbnails.children[1].emit('click');
  assert.equal(second.track.lastScroll.behavior, 'instant');
  first.layout.open = false; first.gallery.top = -20; first.layout.emit('toggle');
  assert.equal(layoutChanges, 1);
  assert.equal(first.gallery.scrolledIntoView, true);
  assert.equal(changes, 3);
  lights.thumbnails.children[5].emit('click');
  assert.equal(lights.track.scrollLeft, 1600);
  assert.equal(lights.thumbnails.children[5].getAttribute('aria-current'), 'true');
  assert.equal(lights.track.lastScroll.behavior, 'instant');
  assert.equal(first.track.scrollLeft, 960, 'Illumination selection does not move the skate gallery');
  assert.equal(otherLights.track.scrollLeft, 0, 'Events have independent selections');
  assert.equal(lights.gallery.style.values['--gallery-count'], 6);
  assert.equal(otherLights.gallery.style.values['--gallery-count'], 5);
  lights.layout.open = true; lights.layout.emit('toggle');
  lights.gallery.top = -20; lights.layout.open = false; lights.layout.emit('toggle');
  assert.equal(lights.gallery.scrolledIntoView, true);
  assert.equal(layoutChanges, 3, 'Both gallery types notify sky layout recalculation');
  env.window.location.hash = '#optional-event'; env.window.emit('hashchange'); env.flush();
  assert.equal(extra.open, true, 'Map links reveal their destination inside collapsed extra details');
  assert.equal(optionalEvent.scrolledIntoView, true);
  optionalEvent.scrolledIntoView = false;
  selectArea.syncHash(panels[1]); env.flush();
  assert.equal(optionalEvent.scrolledIntoView, false, 'A different area arriving late does not scroll the current destination again');
  env.context.initializeKeyboardFocus();
  env.document.emit('keydown', { key: 'Tab' });
  assert.equal(env.document.documentElement.classList.contains('keyboard-navigation'), true);
  env.document.emit('pointerdown');
  assert.equal(env.document.documentElement.classList.contains('keyboard-navigation'), false);
}

function checkReloadStartsAtTop() {
  const env = environment();
  const tablist = element('div', 'area-tabs');
  env.document.body.append(tablist, new Element('span', { 'data-active-area': '' }));
  const panels = ['first', 'second'].map(id => {
    const panel = new Element('section', { class: 'area-panel', id }); env.document.body.append(panel);
    tablist.append(new Element('button', { role: 'tab', 'aria-controls': id }, id));
    return panel;
  });
  env.window.location.hash = '#second-cafe';
  env.window.history.scrollRestoration = 'auto';
  const tops = [];
  env.window.scrollTo = (x, y) => tops.push([x, y]);
  env.load(['js/areas/area-tabs.js']);
  const select = env.context.initializeAreaTabs(() => {}, { reloaded: true });
  assert.equal(env.window.history.scrollRestoration, 'manual', 'A reload does not restore the old scroll position');
  env.flush();
  assert.deepEqual(tops, [[0, 0], [0, 0]], 'A reload starts at the top, also after a late fragment scroll');
  const heading = new Element('h2', { id: 'second-cafe' }); panels[1].append(heading);
  select.syncHash(panels[1]); env.flush();
  assert.deepEqual(panels.map(panel => panel.hidden), [true, false], 'A reload keeps the selected area');
  assert.equal(heading.scrolledIntoView, undefined, 'A reload does not jump to a section reached earlier');
  assert.equal(env.window.location.hash, '#second', 'The address points at the area after a reload');
  env.window.emit('pagehide');
  assert.equal(env.window.history.scrollRestoration, 'auto', 'Back navigation from a linked site still restores its position');
  env.window.location.hash = '#second-cafe'; env.window.emit('hashchange'); env.flush();
  assert.equal(heading.scrolledIntoView, true, 'Links still jump to sections after a reload');
}

function checkEffects() {
  const env = environment(); const sky = addSky(env);
  env.load(['js/effects/sky-effects.js']);
  const setNight = env.context.initializeSkyEffects(sky, env.media);
  const star = sky.querySelector('.shooting-star'); const santa = sky.querySelector('.santa-sleigh');
  setNight(true);
  assert.equal(env.document.body.classList.contains('snowing'), true);
  env.advance(10000); assert.equal(star.classList.contains('is-shooting'), true);
  env.advance(5000); assert.equal(santa.classList.contains('is-flying'), true);
  star.emit('animationend'); santa.emit('animationend');
  env.advance(5000); assert.equal(star.classList.contains('is-shooting'), true, 'Meteors repeat every 10 seconds');
  star.emit('animationend');
  setNight(false); setNight(true);
  assert.equal(env.timers.size, 1, 'Santa plays only once; only the next meteor waits');

  const paused = environment(); const pausedSky = addSky(paused);
  paused.load(['js/effects/sky-effects.js']); const pauseNight = paused.context.initializeSkyEffects(pausedSky, paused.media);
  pauseNight(true); assert.equal(paused.timers.size, 2);
  paused.document.hidden = true; paused.document.emit('visibilitychange');
  assert.equal(paused.timers.size, 0);
  paused.document.hidden = false; paused.document.emit('visibilitychange');
  assert.equal(paused.timers.size, 2);
  paused.media.matches = true; paused.media.emit('change');
  assert.equal(paused.timers.size, 0);
  assert.equal(paused.document.body.classList.contains('snowing'), false);
  paused.advance(30000);
  assert.equal(pausedSky.querySelector('.shooting-star').classList.contains('is-shooting'), false);

  const dry = environment([.9]); const drySky = addSky(dry);
  dry.load(['js/effects/sky-effects.js']); dry.context.initializeSkyEffects(drySky, dry.media)(true);
  assert.equal(dry.document.body.classList.contains('snowing'), false);
  assert.equal(dry.timers.size, 1, 'No Santa without snow');
}

function checkSky() {
  const env = environment(); const sky = addSky(env);
  const panel = new Element('section', { class: 'area-panel', id: 'arbitrary-area' });
  for (const [name, top] of [['skate', 400], ['cafe', 1100], ['lights', 1800]]) {
    const stage = new Element('section', { 'data-stage': name }); stage.top = top;
    stage.scrollY = () => env.window.scrollY; panel.append(stage);
  }
  env.document.body.append(panel);
  const routeDisclosure = element('details', 'walk-map-disclosure'); panel.append(routeDisclosure);
  env.load(['js/effects/sky-effects.js', 'js/effects/sky.js']); const update = env.context.initializeSky();
  assert.equal(sky.style.values['--night-opacity'], 0);
  env.window.scrollY = 400;
  panel.querySelector('[data-stage="skate"]').top = -2000;
  routeDisclosure.emit('toggle'); env.flush();
  assert.notEqual(sky.style.values['--sunset-opacity'], 0, 'Map disclosure refreshes sky for the changed layout');
  panel.querySelector('[data-stage="skate"]').top = 400;
  env.window.scrollY = 2200; update(); env.flush();
  assert.equal(sky.style.values['--night-opacity'], 1);
  assert.equal(env.document.body.classList.contains('night'), true);
  panel.hidden = true; update(); env.flush();
  assert.equal(sky.style.values['--night-opacity'], 0);
  assert.equal(env.timers.size, 0, 'Leaving the active area cancels effects');
}

async function checkPageTools() {
  const env = environment();
  env.load(['js/ui/page-tools.js', 'js/areas/area-tabs.js']);

  const tools = element('aside', 'page-tools'); tools.hidden = true;
  const add = (parent, tag, attr, value = '') => {
    const node = new Element(tag, { [attr]: value }); parent.append(node); return node;
  };
  const panel = add(tools, 'section', 'data-tools-panel'); panel.hidden = true;
  const title = add(panel, 'h2', 'tabindex', '-1');
  const select = add(panel, 'select', 'data-tools-area');
  const close = add(panel, 'button', 'data-tools-close');
  const jumps = ['skate', 'cafe', 'lights', 'dinner', 'route'].map(name => add(panel, 'button', 'data-tools-jump', name));
  add(panel, 'p', 'role', 'status');
  const copy = add(panel, 'button', 'data-tools-copy');
  const fallback = add(panel, 'div', 'data-tools-url-fallback');
  const url = add(fallback, 'input', 'data-tools-url');
  const top = add(panel, 'button', 'data-tools-top');
  const toggle = add(tools, 'button', 'data-tools-toggle');
  const tablist = element('div', 'area-tabs');
  const label = add(env.document.body, 'span', 'data-active-area');
  const date = element('header', 'date');
  env.document.body.append(tools, tablist, date);
  const areas = ['complete', 'pending'].map((id, i) => {
    const area = new Element('section', { class: 'area-panel', id }); area.hidden = i !== 0;
    const heading = element('h2', '', id); area.append(heading);
    tablist.append(new Element('button', { role: 'tab', 'aria-controls': id }, id));
    env.document.body.append(area); return area;
  });
  for (const stage of ['skate', 'cafe', 'lights']) add(areas[0], 'section', 'data-stage', stage);
  areas[0].append(element('section', 'dinner-stop'));
  const routeMap = element('section', 'walk-map'); areas[0].append(routeMap);
  let refresh = () => {};
  const selectArea = env.context.initializeAreaTabs(() => refresh());
  refresh = env.context.initializePageTools(selectArea);
  assert.equal(tools.hidden, false);
  assert.equal(panel.hidden, true);
  assert.equal(select.children.length, 2, 'Options come from the existing tabs');
  toggle.emit('click');
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(env.document.activeElement, title, 'Opening focuses the panel title instead of the area selector');
  assert.equal(label.textContent, 'complete', 'Opening leaves the active area unchanged');
  select.value = 'pending'; select.emit('change');
  assert.equal(label.textContent, 'pending');
  assert.equal(env.window.location.hash, '#pending');
  assert.equal(jumps.every(button => button.disabled), true, 'Pending areas have no jump destinations');
  assert.equal(panel.hidden, true);
  selectArea('complete');
  toggle.emit('click'); jumps[1].emit('click');
  assert.equal(areas[0].querySelector('[data-stage="cafe"]').scrolledIntoView, true);
  assert.equal(panel.hidden, true);
  toggle.emit('click'); jumps[4].emit('click');
  assert.equal(routeMap.scrolledIntoView, true);
  assert.equal(panel.hidden, true);
  toggle.emit('click'); tools.emit('keydown', { key: 'Escape' });
  assert.equal(env.document.activeElement, toggle);
  toggle.emit('click'); close.emit('click');
  assert.equal(panel.hidden, true);
  toggle.emit('click'); env.document.emit('pointerdown', { target: date });
  assert.equal(panel.hidden, true);
  toggle.emit('click'); tools.emit('focusout', { relatedTarget: date });
  assert.equal(panel.hidden, true);
  toggle.emit('click'); top.emit('click'); assert.equal(date.scrolledIntoView, true);

  let copied;
  env.window.navigator = { clipboard: { async writeText(value) { copied = value; } } };
  await copy.emit('click');
  assert.equal(copied, 'https://example.test/#complete');
  env.window.navigator.clipboard.writeText = async () => { throw new Error('Clipboard denied'); };
  await copy.emit('click');
  assert.equal(fallback.hidden, false);
  assert.equal(url.selected, true);
  assert.equal(env.document.activeElement, url);

}

function checkPlanOverview() {
  const env = environment();
  env.load(['js/ui/plan-overview.js']);
  const panel = new Element('section', { id: 'test-area', class: 'area-panel' });
  const day = element('div', 'scene-day');
  const inner = element('div', 'scene-inner');
  day.append(inner); panel.append(day); env.document.body.append(panel);
  function stop(container, cls, id, label, timeText, datetime) {
    const wrapper = element('section', cls);
    const header = element('header');
    header.append(new Element('time', { datetime }, timeText), new Element('h2', { id }, label));
    wrapper.append(header); container.append(wrapper);
    return wrapper;
  }
  const stamp = hour => `2026-12-23T${hour}:00+09:00`;
  stop(inner, 'meeting', 'test-area-meeting', '集合場所', '15:00', stamp('15:00'));
  stop(inner, 'skate-gallery', 'test-area-skate', 'アイススケート', '15:15', stamp('15:15'));
  stop(inner, 'transfer', 'test-area-transfer', '表参道へ', '16:15', stamp('16:15'));
  const sunset = element('div', 'scene-sunset'); const night = element('div', 'scene-night');
  panel.append(sunset, night);
  stop(sunset, 'cafe-section', 'test-area-cafe', 'カフェとスイーツ', '16:45', stamp('16:45'));
  const lights = stop(sunset, 'lights', 'test-area-lights', '並木道', '17:30', stamp('17:30'));
  lights.setAttribute('data-stage', 'lights');
  const dinner = element('section', 'dinner-stop');
  const dinnerHeader = element('header', 'dinner-header');
  dinnerHeader.append(new Element('time', { datetime: stamp('18:00') }, '18:00'), new Element('h2', { id: 'test-area-dinner' }, 'ディナー候補'));
  dinner.append(dinnerHeader); night.append(dinner);
  const group = element('section', 'restaurant-group'); dinner.append(group);
  function card(id, parent, duration, caution) {
    const store = new Element('article', { id, class: 'restaurant' });
    const meta = element('div', 'restaurant-meta'); meta.append(element('span', '', 'フレンチ · 4F'));
    const name = element('h4', '', '店名'); name.append(element('span', 'pick-label', '本命'));
    const actions = new Element('nav', { class: 'store-actions', 'aria-label': '店名' });
    store.append(meta, name, element('span', 'xmas-status', '12/23は通常コース候補'));
    if (caution) store.append(element('p', 'course-caution', caution));
    store.append(actions);
    if (duration) store.append(element('span', 'duration', duration));
    parent.append(store); return store;
  }
  const first = card('test-area-store-1', group, '2時間半', '席のみ予約は不可。適用は要確認');
  const second = card('test-area-store-2', dinner);
  const extra = element('details', 'extra'); panel.append(extra);
  stop(extra, '', 'test-area-extra', '食後の任意の寄り道', '20:15', stamp('20:15'));
  env.context.initializePlanOverview(panel);
  const overview = inner.children[0];
  assert.ok(overview.classList.contains('plan-overview'));
  const links = overview.querySelectorAll('a');
  assert.deepEqual(links.map(link => link.getAttribute('href')), ['meeting', 'skate', 'transfer', 'cafe', 'lights', 'dinner'].map(id => `#test-area-${id}`));
  assert.equal(links[2].textContent, '16:15表参道へ', 'Keep optional transfers in source order');
  assert.ok(links[2].querySelector('.plan-icon-walk'), 'A transfer without a named vehicle is shown as walking');
  assert.equal(links[5].textContent, '18:00ディナー候補2店', 'Show candidates as candidates with their count');
  assert.deepEqual(links.map(link => link.getAttribute('data-phase')), ['day', 'day', 'day', 'sunset', 'sunset', 'night'], 'Color each stop by its scene');
  links.forEach(link => assert.ok(env.document.getElementById(link.getAttribute('href').slice(1)), 'Every overview destination exists'));
  const comparison = dinner.children[1];
  assert.ok(comparison.classList.contains('dinner-comparison'));
  assert.equal(comparison.hasAttribute('open'), false, 'Comparison does not expand the page until requested');
  const entries = comparison.querySelectorAll('.comparison-store');
  assert.equal(entries.length, 2, 'Compare all restaurant groups together');
  assert.equal(entries[0].querySelector('a').getAttribute('href'), '#test-area-store-1');
  assert.ok(entries[0].textContent.includes('2時間半'));
  assert.ok(entries[0].textContent.includes('席のみ予約は不可。適用は要確認'), 'Keep all booking cautions without inventing availability');
  assert.ok(entries[1].textContent.includes('本文に記載なし'), 'Missing duration must not be inferred');
  assert.equal(comparison.querySelector('.comparison-list').getAttribute('aria-labelledby'), comparison.querySelector('summary').id, 'Name the store list by its toggle');
  assert.ok(entries[0].querySelector('details.comparison-course'), 'Long booking cautions open from the course status');
  assert.equal(entries[1].querySelector('details.comparison-course'), null, 'Do not add an empty caution toggle');
  assert.equal(first.querySelector('h4').textContent, '店名本命', 'Existing card content remains intact');
  assert.equal(second.getAttribute('tabindex'), '-1');
  env.context.initializePlanOverview(panel);
  assert.equal(panel.querySelectorAll('.plan-overview').length, 1, 'Repeated initialization is idempotent');
  assert.equal(panel.querySelectorAll('.dinner-comparison').length, 1);
  const empty = element('section', 'area-empty');
  env.context.initializePlanOverview(empty);
  assert.equal(empty.childElementCount, 0, 'Do not fill a planned area with empty UI');
}

async function checkScheduleEditing() {
  const env = environment();
  env.load(['js/ui/plan-overview.js', 'js/schedule/schedule-controller.js', '../server/schedule/schedule-domain.js']);
  const settle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
  const copy = value => JSON.parse(JSON.stringify(value));
  const panel = new Element('section', { id: 'roppongi', class: 'area-panel' });
  const scenes = ['scene-day', 'scene-sunset', 'scene-night'].map(cls => {
    const scene = element('div', cls); const inner = element('div', 'scene-inner');
    scene.append(inner); panel.append(scene); return inner;
  });
  env.document.body.append(panel);
  const times = {};
  function stop(container, cls, id, label, hour) {
    const wrapper = element('section', cls); const header = element('header');
    times[id] = new Element('time', { datetime: `2026-12-23T${hour}:00+09:00` }, hour);
    header.append(times[id], new Element('h2', { id }, label));
    wrapper.append(header); container.append(wrapper); return wrapper;
  }
  stop(scenes[0], 'meeting', 'roppongi-meeting', '集合場所', '15:00');
  stop(scenes[0], 'skate-gallery', 'roppongi-skate', 'スケート', '15:30');
  stop(scenes[1], 'cafe-section', 'roppongi-cafe', 'カフェ', '16:30');
  const dinner = stop(scenes[2], 'dinner-stop', 'roppongi-dinner', 'ディナー候補', '20:00');
  const store = new Element('article', { id: 'roppongi-store', class: 'restaurant' });
  const meta = element('div', 'restaurant-meta'); meta.append(element('span', '', 'フレンチ'));
  store.append(meta, element('h4', '', '店'), element('span', 'xmas-status', '通常コース'));
  dinner.append(store);
  const seedOf = (id, hour, label, icon) => ({ id, target: id, time: hour, label, icon });
  let server = { roppongi: [
    seedOf('roppongi-meeting', '15:00', '集合', 'meeting'), seedOf('roppongi-skate', '15:45', 'スケート', 'skate'),
    { id: 'roppongi-plan-1', time: '16:00', label: 'お茶', icon: 'cafe' }, seedOf('roppongi-dinner', '19:00', 'ディナー', 'dinner')
  ] };
  const requests = [];
  const gateway = {
    read: async () => ({ ok: true, areas: copy(server) }),
    write: async body => {
      requests.push(copy(body));
      const result = env.context.applyScheduleOperation(copy(server), copy(body), { newId: () => 'roppongi-plan-2' });
      server = copy(result.areas);
      return { ok: result.status === 200, areas: copy(server) };
    }
  };
  const schedule = env.context.createScheduleController({ gateway, cache: { load: () => null, save() {} } });
  env.context.initializePlanOverview(panel, schedule);
  const overview = scenes[0].children[0];
  const labels = () => overview.querySelectorAll('.plan-overview-stop').map(entry => entry.querySelector('.plan-overview-label').textContent);
  const open = overview.querySelector('.plan-edit-open');
  const done = overview.querySelector('.plan-edit-done');
  const editor = overview.querySelector('.plan-editor');
  const field = (form, name) => form.querySelector(`[name="${name}"]`);
  assert.deepEqual(labels(), ['集合', 'スケート', 'カフェ', 'ディナー候補'], 'The page markup shows until the shared schedule arrives');
  assert.equal(open.hidden, true, 'Editing waits for the server');
  await schedule.pull(); await settle();
  assert.deepEqual(labels(), ['集合', 'スケート', 'お茶', 'ディナー候補'], 'The shared schedule replaces the markup');
  assert.equal(requests.length, 0, 'An existing shared schedule is not reseeded');
  const entries = overview.querySelectorAll('.plan-overview-stop');
  assert.deepEqual(entries.map(entry => entry.tag), ['a', 'a', 'span', 'a'], 'Only stops with a body section are links');
  assert.deepEqual(entries.map(entry => entry.getAttribute('data-phase')), ['day', 'day', 'day', 'night'], 'An added stop takes the previous stop colour');
  assert.equal(entries[1].querySelector('time').textContent, '15:45');
  assert.equal(times['roppongi-skate'].textContent, '15:45', 'Edited times are shown in the body');
  assert.equal(times['roppongi-skate'].getAttribute('datetime'), '2026-12-23T15:45:00+09:00');
  assert.equal(times['roppongi-cafe'].textContent, '16:30', 'A removed stop leaves its body time as written');
  assert.equal(open.hidden, false);
  assert.equal(open.getAttribute('aria-label'), '予定を編集', 'The icon-only pencil has a spoken name');

  await open.emit('click');
  assert.equal(editor.hidden, false);
  assert.equal(open.hidden, true, 'The pencil gives way to 完了 while editing');
  assert.equal(open.getAttribute('aria-expanded'), 'true');
  assert.equal(env.document.activeElement, done, 'Focus moves to 完了 when the pencil disappears');
  let rows = overview.querySelectorAll('.plan-editor-row');
  assert.equal(rows.length, 4);
  assert.equal(rows.some(row => row.querySelector('.plan-editor-save')), false, 'Rows save themselves without a save button');
  assert.ok(rows[0].querySelector('.plan-editor-icon .plan-icon-meeting'), 'The chip shows the chosen icon');

  field(rows[2], 'time').value = '17:10'; field(rows[2], 'label').value = ' お茶する ';
  await rows[2].emit('input');
  await rows[2].emit('submit'); await settle();
  assert.deepEqual(requests.at(-1), { op: 'edit', area: 'roppongi', id: 'roppongi-plan-1', time: '17:10', label: 'お茶する', icon: 'cafe' }, 'Enter saves at once');
  assert.deepEqual(labels(), ['集合', 'スケート', 'お茶する', 'ディナー候補']);

  const sent = requests.length;
  field(rows[2], 'icon').value = 'train';
  await rows[2].emit('change');
  assert.ok(rows[2].querySelector('.plan-editor-icon .plan-icon-train'), 'Choosing an icon updates the chip immediately');
  assert.equal(requests.length, sent, 'A change waits briefly before saving');
  env.advance(600); await settle();
  assert.deepEqual(requests.at(-1), { op: 'edit', area: 'roppongi', id: 'roppongi-plan-1', time: '17:10', label: 'お茶する', icon: 'train' }, 'Changes save automatically');
  assert.ok(overview.querySelectorAll('.plan-overview-stop')[2].querySelector('.plan-icon-train'));
  await rows[2].emit('change'); env.advance(600); await settle();
  assert.equal(requests.length, sent + 1, 'An unchanged row is not sent again');

  const add = overview.querySelector('.plan-editor-add');
  field(add, 'time').value = '20:30'; field(add, 'label').value = '夜景'; field(add, 'icon').value = 'walk';
  await add.emit('submit'); await settle();
  assert.deepEqual(requests.at(-1), { op: 'add', area: 'roppongi', time: '20:30', label: '夜景', icon: 'walk' });
  assert.equal(field(add, 'label').value, '', 'The add form is cleared for the next stop');
  assert.deepEqual(labels(), ['集合', 'スケート', 'お茶する', 'ディナー候補', '夜景']);
  assert.equal(overview.querySelectorAll('.plan-overview-stop')[4].getAttribute('data-phase'), 'night');

  rows = overview.querySelectorAll('.plan-editor-row');
  field(rows[0], 'label').value = '入力中'; await rows[0].emit('input');
  server.roppongi[0].label = '待ち合わせ';
  await schedule.pull(); await settle();
  assert.equal(field(rows[0], 'label').value, '入力中', 'A remote change does not overwrite typing in progress');
  assert.equal(labels()[0], '待ち合わせ');

  env.window.confirm = () => false;
  await rows[1].querySelector('.plan-editor-delete').emit('click');
  assert.equal(requests.at(-1).op, 'add', 'Cancelling the confirmation keeps the stop');
  env.window.confirm = () => true;
  await rows[1].querySelector('.plan-editor-delete').emit('click'); await settle();
  assert.deepEqual(requests.at(-1), { op: 'delete', area: 'roppongi', id: 'roppongi-skate' });
  assert.equal(overview.querySelectorAll('.plan-editor-row').length, 4);
  assert.equal(times['roppongi-skate'].textContent, '15:30', 'Deleting a stop restores the body time from the page');

  rows = overview.querySelectorAll('.plan-editor-row');
  field(rows[1], 'label').value = ''; await rows[1].emit('input');
  const beforeDone = requests.length;
  await done.emit('click'); await settle();
  assert.equal(requests.length, beforeDone + 1, 'Leaving the editor sends finished typing and drops an empty name');
  assert.deepEqual(requests.at(-1), { op: 'edit', area: 'roppongi', id: 'roppongi-meeting', time: '15:00', label: '入力中', icon: 'meeting' });
  assert.equal(editor.hidden, true);
  assert.equal(overview.querySelectorAll('.plan-editor-row').length, 0);
  assert.equal(env.document.activeElement, open, 'Focus returns to the pencil');
  gateway.read = async () => { throw new Error('offline'); };
  await schedule.pull(); await settle();
  assert.equal(open.hidden, true, 'Editing is hidden while disconnected');
}

function checkInitialization() {
  const calls = [];
  let ready, onTabChange, onLayoutChange, onScheduleChange;
  let selected = 'first';
  const panel = { id: 'first', querySelectorAll: () => [] };
  const listeners = {};
  const schedule = {
    pull() { calls.push('schedule'); },
    subscribe(callback) { onScheduleChange = callback; }
  };
  const context = {
    document: { querySelector: () => ({ getAttribute: () => 'first' }), getElementById: () => panel,
      addEventListener: (type, fn) => { listeners[type] = fn; }, visibilityState: 'visible' },
    window: { addEventListener: (type, fn) => { listeners[type] = fn; } },
    createAreaState: () => ({ get: () => selected, set: value => { selected = value; } }),
    createChecklistGateway: () => ({}), createChecklistCache: () => ({}),
    createScheduleGateway: () => ({}), createScheduleCache: () => ({}), createScheduleController: () => schedule,
    initializeUpdates() { calls.push('updates'); },
    initializeKeyboardFocus() { calls.push('focus'); },
    initializeStorePhotos(_loader, areas) { assert.equal(areas.get(), 'first'); calls.push('store-photos'); return root => { assert.equal(root, panel); calls.push('enhance-photos'); }; },
    createStorePhotoLoader: () => () => Promise.resolve({}),
    loadAreaPanels(callback) { calls.push('load'); ready = callback; },
    initializePlanOverview(root, shared) { assert.equal(root, panel); assert.equal(shared, schedule); calls.push('overview'); },
    initializePublicationNotes(root) { assert.equal(root, panel); calls.push('publication'); },
    initializeRatings(root) { assert.equal(root, panel); calls.push('ratings'); },
    initializeWalkMaps(root) { assert.equal(root, panel); calls.push('maps'); },
    initializeSky() { calls.push('sky'); return () => calls.push('refresh-sky'); },
    initializeGalleries(callback, root) { assert.equal(root, panel); calls.push('galleries'); onLayoutChange = callback; return () => calls.push('refresh-galleries'); },
    initializeAreaTabs(callback) { calls.push('tabs'); onTabChange = callback; return Object.assign(() => true, { syncHash() { calls.push('hash'); } }); },
    initializePageTools() { calls.push('tools'); return () => calls.push('refresh-tools'); }
  };
  new vm.Script(withoutImports(fs.readFileSync(path.join(publicDir, 'js/app.js'), 'utf8'))).runInNewContext(context);
  assert.deepEqual(calls, ['updates', 'schedule', 'focus', 'store-photos', 'sky', 'tabs', 'tools', 'load'], 'Navigation is ready before any area content returns');
  onScheduleChange();
  assert.equal(calls.pop(), 'refresh-sky', 'Schedule edits recalculate the sky for the new page height');
  listeners.visibilitychange();
  assert.equal(calls.pop(), 'schedule', 'Returning to the page fetches shared schedule changes');
  ready(panel, true);
  assert.deepEqual(calls.slice(8), ['overview', 'publication', 'enhance-photos', 'ratings', 'maps', 'galleries', 'hash', 'refresh-sky', 'refresh-tools']);
  onTabChange('first');
  assert.deepEqual(calls.slice(-3), ['refresh-sky', 'refresh-galleries', 'refresh-tools']);
  onLayoutChange();
  assert.equal(calls[calls.length - 1], 'refresh-sky');
  const beforeFailure = calls.length;
  ready(panel, false);
  assert.deepEqual(calls.slice(beforeFailure), ['refresh-sky', 'refresh-tools'], 'A failed area does not initialize content-dependent features');
}

function checkPublication() {
  const env = environment();
  const updated = new Element('time', { 'data-site-updated': '', datetime: '2026-11-30' });
  env.document.body.append(updated);
  const footers = [0, 1, 2].map(index => {
    const footer = new Element('footer', { 'data-publication': '' });
    const sources = element('ul', 'credits-sources'); sources.append(element('li', '', `source-${index}`));
    footer.append(sources); env.document.body.append(footer); return footer;
  });
  env.load(['js/ui/publication.js']); env.context.initializePublicationNotes();
  assert.equal(updated.textContent, '11/30 更新');
  assert.equal(new Set(footers.map(footer => footer.querySelector('.credits').children.slice(0, 4).map(n => n.textContent).join('|'))).size, 1);
  footers.forEach((footer, index) => {
    assert.equal(footer.querySelector('time').getAttribute('datetime'), '2026-11-30');
    assert.equal(footer.querySelector('.credits-sources').textContent, `source-${index}`);
  });
  updated.setAttribute('datetime', '2026-12-01');
  env.context.initializePublicationNotes();
  assert.equal(updated.textContent, '12/1 更新');
  footers.forEach(footer => {
    assert.equal(footer.querySelector('time').getAttribute('datetime'), '2026-12-01');
    assert.equal(footer.children.length, 1, 'Refreshing metadata does not duplicate notices');
  });
}

function checkUpdatesProgress() {
  const env = environment();
  const panel = element('details', 'updates checks');
  panel.toggleAttribute = (key, on) => { if (on) panel.setAttribute(key, ''); else panel.removeAttribute(key); };
  const ring = element('span', 'checks-progress');
  const count = new Element('span', { 'data-updates-count': '' });
  const viewport = element('div', 'updates-scroll');
  const list = element('ul', 'checks-list');
  const help = element('p', 'updates-help');
  const boxes = [false, false, true].map(checked => {
    const row = element('li');
    const box = new Element('input', { type: 'checkbox' });
    box.checked = checked;
    row.append(box); list.append(row);
    return box;
  });
  viewport.append(list); panel.append(ring, count, viewport, help); env.document.body.append(panel);
  let refresh;
  let ringUpdates = 0;
  const setProgress = ring.style.setProperty.bind(ring.style);
  ring.style.setProperty = (...args) => { ringUpdates++; setProgress(...args); };
  env.load(['js/ui/updates.js']);
  env.context.initializeUpdates((_panel, _list, resize) => { refresh = resize; });
  assert.equal(ring.style.values['--checks-progress'], String(1 / 3));
  assert.equal(panel.style.values['--checks-progress'], undefined, 'Progress is local to the ring, never the ancestor of all illustrations');
  const initialUpdates = ringUpdates;
  refresh(); refresh();
  assert.equal(ringUpdates, initialUpdates, 'Unchanged sync and layout events do not restart progress painting');
  boxes[0].checked = true; refresh();
  assert.equal(ring.style.values['--checks-progress'], String(2 / 3));
  assert.equal(count.textContent, '2/3 確認済み');
  boxes[1].checked = true; refresh();
  assert.equal(panel.hasAttribute('data-checks-complete'), true);
  boxes[2].checked = false; refresh();
  assert.equal(panel.hasAttribute('data-checks-complete'), false);
  list.children[2].hidden = true; refresh();
  assert.equal(ring.style.values['--checks-progress'], '1', 'Only the selected area contributes to progress');
  list.children.forEach(row => { row.hidden = true; }); refresh();
  assert.equal(ring.style.values['--checks-progress'], '0');
  assert.equal(panel.hasAttribute('data-checks-complete'), false);
}

async function checkChecklistOrdering(useCache = true) {
  const env = environment();
  const item = (id, area, checked = false) => ({ id, area, checked, text: id, character: 'snowman' });
  const cached = [item('local-1', 'roppongi'), item('shared-1', 'all', true), item('other', 'marunouchi'),
    item('shared-2', 'all'), item('local-2', 'roppongi')];
  let serverItems = [...cached];
  const storage = new Map(useCache ? [['christmas2026-checklist', JSON.stringify(cached)]] : []);
  env.window.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  env.context.Option = function (name, value, _default, selected) {
    const option = element('option', '', name); option.value = value; option.selected = selected; return option;
  };
  env.document.createElement = tag => {
    const node = element(tag);
    if (tag === 'select') Object.defineProperty(node, 'options', { get: () => node.children });
    if (tag === 'input') {
      // Reflect the properties used by checklist.js so its real checkbox selector is exercised.
      Object.defineProperty(node, 'type', { get: () => node.getAttribute('type'), set: value => node.setAttribute('type', value) });
      node.dataset = new Proxy(node.dataset, { set(target, key, value) {
        target[key] = value;
        node.setAttribute(`data-${key.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}`, value);
        return true;
      } });
    }
    return node;
  };
  const tabs = element('div', 'area-tabs');
  const roppongi = new Element('button', { role: 'tab', 'aria-controls': 'roppongi', 'aria-selected': 'true' }, '六本木');
  const marunouchi = new Element('button', { role: 'tab', 'aria-controls': 'marunouchi', 'aria-selected': 'false' }, '丸の内');
  tabs.append(roppongi, marunouchi);
  const panel = element('details');
  panel.toggleAttribute = (key, on) => { if (on) panel.setAttribute(key, ''); else panel.removeAttribute(key); };
  const list = element('ul', 'checks-list');
  const add = (tag, attr) => { const node = new Element(tag, { [attr]: '' }); panel.append(node); return node; };
  add('span', 'data-checks-status'); add('p', 'data-checks-empty'); add('span', 'data-checks-area');
  const edit = add('button', 'data-checks-edit');
  const form = add('form', 'data-checks-add');
  form.elements = { text: element('input'), area: element('select') };
  form.append(form.elements.text, form.elements.area);
  const markupRows = new Map();
  cached.forEach(entry => {
    const seed = new Element('li', { 'data-check-area': entry.area });
    const label = element('label', 'check-item');
    label.append(new Element('input', { type: 'checkbox', 'data-check-id': entry.id }),
      element('span', 'updates-area', entry.area), element('span', 'check-text', entry.text),
      new Element('span', { class: 'check-face', 'data-character': entry.character }));
    seed.append(label); list.append(seed); markupRows.set(entry.id, seed);
  });
  panel.append(list); env.document.body.append(tabs, panel);
  let finishFirstPull;
  let finishCheck;
  const laterPulls = [];
  const checkRequests = [];
  let failNextCheck = false;
  let firstPull = true;
  const response = () => {
    const snapshot = serverItems.map(entry => ({ ...entry }));
    return { ok: true, json: async () => ({ items: snapshot }) };
  };
  env.context.fetch = async (_url, options) => {
    if (firstPull) { firstPull = false; return new Promise(resolve => { finishFirstPull = (answer = response()) => resolve(answer); }); }
    if (!options?.body) {
      const snapshot = response();
      return new Promise(resolve => { laterPulls.push(() => resolve(snapshot)); });
    }
    const body = JSON.parse(options.body);
    if (body.op === 'check') {
      checkRequests.push(body);
      if (failNextCheck) { failNextCheck = false; throw new Error('offline'); }
      return new Promise(resolve => { finishCheck = () => {
        serverItems = serverItems.map(entry => entry.id === body.id ? { ...entry, checked: body.checked } : entry);
        resolve(response());
      }; });
    }
    if (body.op === 'add') serverItems = [...serverItems, item('shared-new', body.area)];
    if (body.op === 'edit') serverItems = serverItems.map(entry => entry.id === body.id ? { ...entry, area: body.area, text: body.text } : entry);
    return response();
  };
  // Flush only the deterministic promise chain of the mocked fetch and JSON response.
  const settle = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); };
  const idOf = li => li.children[0].children[0].dataset.checkId;
  const ids = (visibleOnly = false) => list.children.filter(li => !visibleOnly || !li.hidden).map(idOf);
  env.load(['js/checklist/checklist.js', 'js/checklist/checklist-adapters.js', 'js/areas/area-state.js']);
  const areas = env.context.createAreaState('roppongi');
  env.context.initializeChecklist(panel, list, () => {}, {
    areas, cache: env.context.createChecklistCache(() => env.window.localStorage),
    gateway: env.context.createChecklistGateway((...args) => env.context.fetch(...args))
  });
  assert.deepEqual(ids(), ['shared-1', 'shared-2', 'local-1', 'other', 'local-2'], 'Cached shared items are grouped first');
  assert.deepEqual(ids(true), ['shared-1', 'shared-2', 'local-1', 'local-2']);
  assert.equal(list.children[0].children[0].children[0].checked, useCache, 'Sorting preserves check state');
  list.children.forEach(row => assert.equal(row, markupRows.get(idOf(row)), 'Initialization keeps the existing illustrations even without a cache'));
  serverItems = [cached[4], cached[3], cached[2], cached[1], cached[0]];
  const firstAnswer = response();
  if (!useCache) {
    const coldBox = markupRows.get('local-2').querySelector('input[type="checkbox"]');
    coldBox.checked = true; await coldBox.emit('change');
    finishFirstPull(firstAnswer); await settle();
    finishCheck(); await settle();
    assert.equal(coldBox.checked, true, 'A delayed initial read cannot undo a check made on a cold page');
  } else {
    finishFirstPull(); await settle();
  }
  list.children.forEach(row => assert.equal(row, markupRows.get(idOf(row)), 'The first server response reorders existing rows without replacing them'));
  assert.deepEqual(ids(), ['shared-2', 'shared-1', 'local-2', 'other', 'local-1'], 'Server updates preserve order within each group');
  assert.deepEqual(JSON.parse(storage.get('christmas2026-checklist')).items.map(entry => entry.id), serverItems.map(entry => entry.id), 'Rendering does not sort the saved server copy');
  const rows = [...list.children];
  let redundantVisibilityWrites = 0;
  rows.forEach(row => {
    let hidden = row.hidden;
    Object.defineProperty(row, 'hidden', {
      get: () => hidden,
      set(value) { if (hidden === value) redundantVisibilityWrites++; hidden = value; }
    });
  });
  assert.equal(markupRows.get('shared-1').querySelector('.check-item').hasAttribute('data-check-changed'), false, 'Loading shared checks does not trigger the character animation');
  const checkedRow = rows[0];
  const checkBox = checkedRow.querySelector('input[type="checkbox"][data-check-id]');
  const face = checkedRow.querySelector('.check-face');
  for (const checked of [true, false]) {
    checkBox.checked = checked;
    await checkBox.emit('change'); await settle();
    assert.equal(checkBox.closest('.check-item').hasAttribute('data-check-changed'), true, 'Direct checks enable the character animation');
    assert.equal(checkBox.checked, checked, 'The chosen expression is shown while saving');
    finishCheck(); await settle();
    rows.forEach((row, index) => assert.equal(list.children[index], row, 'Saving a tick preserves every row'));
    assert.equal(checkedRow.querySelector('.check-face'), face, 'Saving does not replace the character');
    assert.equal(checkBox.checked, checked, 'The save response preserves the selected expression');
    assert.equal(redundantVisibilityWrites, 0, 'Checking and saving never rewrite neighbouring rows visibility');
  }
  const writesBefore = checkRequests.length;
  checkBox.checked = true; await checkBox.emit('change'); await settle();
  checkBox.checked = false; await checkBox.emit('change'); await settle();
  assert.equal(checkRequests.length, writesBefore + 1, 'Rapid clicks use one in-flight write');
  panel.open = true; await panel.emit('toggle'); await settle();
  assert.equal(laterPulls.length, 0, 'Opening the panel while saving does not start a stale read');
  finishCheck(); await settle();
  assert.equal(checkBox.checked, false, 'The first save response does not undo a newer click');
  assert.equal(checkRequests.length, writesBefore + 2, 'The latest click is saved after the first response');
  finishCheck(); await settle();
  assert.equal(checkBox.checked, false);
  await panel.emit('toggle'); await settle();
  const staleRead = laterPulls.shift();
  serverItems = serverItems.map(entry => entry.id === checkBox.dataset.checkId ? { ...entry, checked: true } : entry);
  await panel.emit('toggle'); await settle();
  laterPulls.shift()(); await settle();
  assert.equal(checkBox.checked, true, 'A newer read reflects shared changes');
  staleRead(); await settle();
  assert.equal(checkBox.checked, true, 'An older read arriving last cannot restore the previous expression');
  rows.forEach((row, index) => assert.equal(list.children[index], row, 'Reads and rapid clicks keep all illustrations attached'));
  failNextCheck = true;
  checkBox.checked = false; await checkBox.emit('change'); await settle(); await settle();
  assert.equal(checkBox.checked, false, 'A failed save keeps the chosen expression');
  assert.equal(JSON.parse(storage.get('christmas2026-checklist')).pendingChecks.find(entry => entry.id === checkBox.dataset.checkId).checked, false);
  await panel.emit('toggle'); await settle();
  laterPulls.shift()(); await settle();
  assert.equal(checkBox.checked, false, 'Reconnecting keeps the pending choice over the server copy');
  finishCheck(); await settle();
  assert.equal(checkBox.checked, false, 'The pending choice is saved on reconnect');
  serverItems = [item('remote-new', 'all'), ...serverItems.map(entry => entry.id === checkBox.dataset.checkId ? { ...entry, text: 'updated remotely' } : entry)];
  await panel.emit('toggle'); await settle(); laterPulls.shift()(); await settle();
  assert.equal(checkedRow.querySelector('.check-text').textContent, 'updated remotely');
  assert.equal(checkedRow.querySelector('.check-face'), face, 'Adding or editing another item preserves existing illustrations');
  serverItems = serverItems.filter(entry => entry.id !== 'remote-new');
  await panel.emit('toggle'); await settle(); laterPulls.shift()(); await settle();
  rows.forEach((row, index) => assert.equal(list.children[index], row, 'Removing a remote item preserves other rows'));
  await edit.emit('click');
  form.elements.text.value = 'new shared item'; form.elements.area.value = 'all';
  await form.emit('submit'); await settle();
  assert.deepEqual(ids(true), ['shared-2', 'shared-1', 'shared-new', 'local-2', 'local-1'], 'New shared items move above area-specific items');
  const localRow = list.children.find(li => idOf(li) === 'local-1');
  await localRow.children[1].children[0].emit('click');
  const editor = list.children.find(li => li.children[0].tag === 'form').children[0];
  editor.children[1].children[0].value = 'all';
  await editor.emit('submit'); await settle();
  assert.deepEqual(ids(true), ['shared-2', 'shared-1', 'local-1', 'shared-new', 'local-2'], 'Changing an item to all moves it into the shared group');
  roppongi.setAttribute('aria-selected', 'false'); marunouchi.setAttribute('aria-selected', 'true'); areas.set('marunouchi');
  assert.deepEqual(ids(true), ['shared-2', 'shared-1', 'local-1', 'shared-new', 'other'], 'Every area shows the shared group first');
}

async function checkAreaLoading() {
  const env = environment();
  const fast = new Element('section', { 'data-content': 'fast.html' });
  const slow = new Element('section', { 'data-content': 'slow.html' });
  env.document.body.append(fast, slow);
  let finishSlow;
  env.context.fetch = async url => url === 'slow.html'
    ? new Promise(resolve => { finishSlow = () => resolve({ ok: true, text: async () => '<article>slow</article>' }); })
    : { ok: true, text: async () => '<article>fast</article>' };
  env.load(['js/areas/area-content.js']);
  const loaded = [];
  const loading = env.context.loadAreaPanels((panel, ok) => loaded.push([panel, ok]));
  for (let i = 0; i < 20; i++) await Promise.resolve();
  assert.equal(loaded.length, 1, 'A ready area initializes before a slow area finishes');
  assert.equal(loaded[0][0], fast);
  assert.equal(slow.hasAttribute('aria-busy'), true);
  finishSlow(); await loading;
  assert.equal(loaded.length, 2);
  assert.equal(slow.hasAttribute('aria-busy'), false);
  const failed = environment();
  const panel = new Element('section', { 'data-content': 'missing.html' });
  failed.document.body.append(panel);
  let attempt = 0;
  failed.context.console = { error() {} };
  failed.context.fetch = async () => ({ ok: true, text: async () => ++attempt === 1 ? '<html>fallback</html>' : '<article>recovered</article>' });
  failed.load(['js/areas/area-content.js']);
  const results = [];
  await failed.context.loadAreaPanels((_panel, ok) => results.push(ok));
  assert.deepEqual(results, [false], 'A hosting fallback page is rejected');
  const retry = panel.querySelector('button');
  await Promise.all([retry.emit('click'), retry.emit('click')]);
  assert.deepEqual(results, [false, true], 'Only the latest retry initializes the recovered area');
}

async function checkStorePhotos() {
  const env = environment();
  const { document, window } = env;
  const dialog = element('dialog', 'store-photo-viewer');
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; return dialog.emit('close'); };
  const content = element('div', 'store-photo-content');
  const stage = element('div', 'store-photo-stage');
  const status = element('p', 'store-photo-status'); stage.append(status);
  for (const name of ['title', 'position']) content.append(element('div', `store-photo-${name}`));
  const close = new Element('button', { 'data-photo-close': '' });
  const previous = new Element('button', { 'data-photo-previous': '' });
  const next = new Element('button', { 'data-photo-next': '' });
  const more = new Element('a', { 'data-photo-more': '' });
  content.append(stage, close, previous, next, more); dialog.append(content); document.body.append(dialog);
  const panel = element('section', 'area-panel');
  const sources = element('ul', 'credits-sources'); sources.append(element('li', '', 'Photographer / license / year'));
  const card = element('article', 'cafe-card');
  const pictures = element('div', 'cafe-photos');
  const images = [], links = [];
  for (let index = 0; index < 2; index++) {
    const figure = element('figure');
    const link = new Element('a', { href: `https://external.test/original-${index}.jpg` });
    const image = new Element('img', { src: `media/photo-${index}.webp` }); image.alt = `Photo ${index}`;
    link.append(image); figure.append(link); pictures.append(figure); images.push(image); links.push(link);
  }
  const photoSource = element('p', 'cafe-photo-source', 'Other store / past example');
  photoSource.append(new Element('a', { href: 'https://source.test/' }, 'Photo source'));
  const photosLink = new Element('a', { 'data-store-action': 'photos', href: 'https://external.test/gallery/' });
  card.append(element('h3', '', 'Cafe'), pictures, photoSource, photosLink);
  panel.append(card, sources); document.body.append(panel);
  const noPhoto = element('aside', 'cafe-card');
  const noPhotoLink = new Element('a', { 'data-store-action': 'photos', href: 'https://external.test/other/' });
  noPhoto.append(noPhotoLink); panel.append(noPhoto);
  window.scrollX = 5; window.scrollY = 1234;
  window.scrollTo = options => { window.lastScroll = options; };
  document.body.style.position = 'relative'; document.body.style.top = '2px';
  env.load(['js/ui/store-photos.js']);
  let collectionsProvider = async () => ({});
  const enhance = env.context.initializeStorePhotos(() => collectionsProvider());
  enhance(panel); enhance(panel);
  assert.equal(photosLink.events.click.length, 1, 'Retrying enhancement must not bind a link twice');
  assert.equal(noPhotoLink.hasAttribute('aria-haspopup'), false, 'Cards without images retain navigation');
  assert.equal(photosLink.getAttribute('href'), 'https://external.test/gallery/', 'Original links stay intact');
  await photosLink.emit('click', { ctrlKey: true });
  assert.ok(!dialog.open, 'Modified clicks retain normal link behavior');
  await links[1].emit('click');
  assert.equal(dialog.open, true);
  assert.equal(dialog.getAttribute('aria-label'), 'Cafeの写真');
  assert.equal(stage.querySelector('img').src, 'media/photo-1.webp', 'The clicked photograph opens using its local source');
  assert.equal(dialog.querySelector('.store-photo-position').textContent, '2 / 2枚');
  assert.equal(document.body.style.top, '-1234px');
  assert.equal(close.focused, true);
  assert.equal(more.getAttribute('href'), 'https://external.test/gallery/');
  assert.equal(photoSource.querySelector('a').hasAttribute('target'), false, 'Original credit markup stays intact');
  assert.equal(dialog.querySelector('.store-photo-source'), null, 'Do not duplicate page credits in the popup');
  assert.equal(dialog.querySelector('.store-photo-caption'), null, 'Do not add per-photo commentary');
  const oldImage = stage.querySelector('img');
  await next.emit('click');
  const current = stage.querySelector('img');
  assert.equal(current.src, 'media/photo-0.webp', 'Next wraps to the first photograph');
  await oldImage.emit('error');
  assert.equal(status.textContent, '写真を読み込んでいます…', 'A stale image error cannot overwrite the current status');
  await current.emit('error');
  assert.match(status.textContent, /読み込めません/);
  assert.equal(next.hidden, false, 'A broken image does not prevent moving to another photograph');
  await dialog.emit('keydown', { key: 'ArrowLeft' });
  const loaded = stage.querySelector('img'); await loaded.emit('load');
  assert.equal(loaded.hidden, false); assert.equal(status.hidden, true);
  assert.equal(dialog.querySelector('.store-photo-position').textContent, '2 / 2枚');
  assert.equal(loaded.fetchPriority, 'high', 'The visible photo has priority over background work');
  await next.emit('click');
  assert.equal(stage.contains(loaded), true, 'Keep the previous image visible until its replacement is ready');
  const replacement = stage.querySelector('img'); await replacement.emit('load');
  assert.equal(stage.contains(loaded), false);
  await previous.emit('click'); await stage.querySelector('img').emit('load');
  await stage.emit('touchstart', { touches: [{ clientX: 200, clientY: 40 }] });
  await stage.emit('touchend', { touches: [], changedTouches: [{ clientX: 100, clientY: 44 }] });
  assert.equal(dialog.querySelector('.store-photo-position').textContent, '1 / 2枚', 'Horizontal swipes change photographs');
  await stage.emit('touchstart', { touches: [{ clientX: 200, clientY: 40 }] });
  await stage.emit('touchend', { touches: [], changedTouches: [{ clientX: 190, clientY: 200 }] });
  assert.equal(dialog.querySelector('.store-photo-position').textContent, '1 / 2枚', 'Vertical scrolling must not change photographs');
  await dialog.emit('cancel');
  assert.equal(dialog.open, false);
  assert.equal(document.body.style.position, 'relative'); assert.equal(document.body.style.top, '2px');
  assert.equal(window.lastScroll.top, 1234); assert.equal(window.lastScroll.left, 5);
  assert.equal(document.activeElement, links[1], 'Escape returns focus to the opening photograph');
  assert.equal(stage.querySelector('img'), null);

  // Dinner cards have one photo, a caption, and area-level attribution rather than cafe credits.
  const dinner = element('article', 'restaurant');
  const dinnerLink = new Element('a', { class: 'restaurant-photo', href: 'https://official.test/' });
  const dinnerImage = new Element('img', { src: 'media/dinner.webp' }); dinnerImage.alt = 'Stock example';
  dinnerLink.append(dinnerImage, element('span', 'restaurant-photo-caption', '料理イメージ'));
  const dinnerPhotos = new Element('a', { 'data-store-action': 'photos', href: 'https://external.test/dinner/' });
  dinner.append(dinnerLink, element('h4', '', 'Dinner'), dinnerPhotos); panel.append(dinner); enhance(panel);
  await dinnerPhotos.emit('click');
  assert.equal(previous.hidden, true); assert.equal(next.hidden, true);
  await dialog.emit('pointerdown', { target: dialog }); await dialog.emit('click', { target: content });
  assert.equal(dialog.open, true, 'An outside press ending inside must not close the viewer');
  await close.emit('click');
  assert.equal(dialog.open, false); assert.equal(document.activeElement, dinnerPhotos);
  await dinnerLink.emit('click');
  await dialog.emit('pointerdown', { target: dialog }); await dialog.emit('click', { target: dialog });
  assert.equal(dialog.open, false, 'A backdrop click closes the viewer');

  // Additional photos arrive lazily, without resetting the selected image or reviving closed stores.
  card.setAttribute('id', 'cafe'); dinner.setAttribute('id', 'dinner');
  let finishCollection;
  const pendingCollections = () => new Promise(resolve => { finishCollection = resolve; });
  // Fresh links avoid binding a second viewer to already enhanced cards.
  const lateCard = element('article', 'cafe-card'); lateCard.setAttribute('id', 'late');
  const latePicture = element('div', 'cafe-photos'); const lateImage = new Element('img', { src: 'media/local.webp' }); latePicture.append(lateImage);
  const lateLink = new Element('a', { 'data-store-action': 'photos', href: 'https://external.test/late/' });
  lateCard.append(element('h3', '', 'Late cafe'), latePicture, lateLink); panel.append(lateCard);
  collectionsProvider = pendingCollections;
  enhance(panel);
  await lateLink.emit('click');
  const initial = stage.querySelector('img');
  finishCollection({ late: { photos: [{ src: 'media/extra.webp', category: 'food' }] } });
  for (let i = 0; i < 5; i++) await Promise.resolve();
  assert.equal(stage.querySelector('img'), initial, 'Manifest arrival preserves the current image');
  assert.equal(dialog.querySelector('.store-photo-position').textContent, '1 / 2枚');
  await next.emit('click'); assert.equal(stage.querySelector('img').src, 'media/extra.webp');
  await close.emit('click');
  await lateLink.emit('click'); await close.emit('click');
  finishCollection({ late: { photos: [{ src: 'media/stale.webp', category: 'food' }] } });
  for (let i = 0; i < 5; i++) await Promise.resolve();
  assert.equal(stage.querySelector('img'), null, 'Closing while metadata loads leaves the viewer closed');
  let requests = 0;
  const loader = env.context.createStorePhotoLoader(async () => {
    requests++;
    return requests === 1 ? { ok: false, status: 503 } : { ok: true, json: async () => ({ late: {} }) };
  });
  await assert.rejects(loader(), /503/);
  await Promise.all([loader(), loader()]);
  assert.equal(requests, 2, 'Failed metadata can retry; concurrent opens share the cached request');
  const ordinaryCreate = document.createElement;
  document.createElement = tag => {
    const image = ordinaryCreate(tag);
    if (tag === 'img') Object.defineProperty(image, 'src', {
      get() { return this.cachedSource; },
      set(value) { this.cachedSource = value; this.complete = true; this.naturalWidth = 640; }
    });
    return image;
  };
  // A fresh store avoids reusing any of this fixture's intentionally unfinished image requests.
  const cachedCard = element('article', 'cafe-card');
  const cachedPictures = element('div', 'cafe-photos'); cachedPictures.append(new Element('img', { src: 'media/cached.webp' }));
  const cachedLink = new Element('a', { 'data-store-action': 'photos', href: 'https://external.test/cached/' });
  cachedCard.append(cachedPictures, cachedLink); panel.append(cachedCard); enhance(panel);
  collectionsProvider = async () => ({});
  await cachedLink.emit('click');
  const cachedImage = stage.querySelector('img');
  assert.equal(cachedImage.hidden, false, 'An already complete image is shown without a loading flash');
  await cachedImage.emit('load');
  assert.equal(stage.contains(cachedImage), true, 'A later load event must not detach an already revealed image');
  await close.emit('click');
  dialog.showModal = undefined;
  assert.equal(typeof env.context.initializeStorePhotos(), 'function', 'Unsupported browsers keep ordinary links');
}

async function checkStorePhotoPreloading() {
  const env = environment();
  env.load(['js/ui/store-photo-preloader.js']);
  let allowed = true, requests = 0;
  const images = [];
  const collections = { other: { area: 'other', photos: [{ category: 'food', src: 'other.webp' }] } };
  for (let i = 0; i < 13; i++) collections[`store-${i}`] = { area: 'selected', photos: [
    { category: 'food', src: `food-${i}.webp` }, { category: 'interior', src: `interior-${i}.webp` },
    { category: 'food', src: `second-food-${i}.webp` }
  ] };
  const make = loadCollections => env.context.createStorePhotoPreloader({
    loadCollections,
    createImage: () => { const image = element('img'); images.push(image); return image; },
    schedule: env.window.setTimeout, cancel: env.window.clearTimeout,
    canPrefetch: () => allowed
  });
  const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
  const preloader = make(async () => { requests++; return collections; });
  preloader.selectArea('other'); preloader.selectArea('selected');
  env.advance(599); await settle(); assert.equal(requests, 0, 'Wait for tab selection to settle before loading');
  env.advance(1); await settle();
  assert.equal(requests, 1); assert.equal(images.length, 2, 'Only two background downloads start together');
  assert.equal(images[0].src, 'food-0.webp'); assert.equal(images[1].src, 'interior-0.webp');
  assert.equal(images[0].fetchPriority, 'low', 'Background work must not compete with the selected photograph');
  const inProgress = preloader.take('food-0.webp');
  assert.equal(inProgress, images[0], 'Opening an in-flight prefetch reuses its existing image and request');
  preloader.nearby([{ src: 'current.webp' }, { src: 'next.webp' }, { src: 'after-next.webp' }, { src: 'previous.webp' }], 0);
  await images[0].emit('load'); assert.equal(images[2].src, 'next.webp', 'Adjacent photos jump ahead of queued area previews');
  await images[1].emit('load'); assert.equal(images[3].src, 'previous.webp');
  allowed = false;
  await images[2].emit('load'); await images[3].emit('error');
  assert.equal(images.length, 4, 'Turning prefetch off stops queued downloads');
  preloader.selectArea('selected'); env.advance(600); await settle();
  assert.equal(requests, 1, 'Slow/save-data/hidden policy must also skip metadata work');
  allowed = true;
  const cachedNext = preloader.take('next.webp');
  assert.equal(cachedNext, images[2], 'Opening a completed prefetch uses the same decoded image');
  preloader.remember('next.webp', cachedNext);
  preloader.nearby([{ src: 'current.webp' }, { src: 'next.webp' }], 0);
  assert.equal(images.length, 4, 'A successful prefetch is not downloaded twice');
  preloader.nearby([{ src: 'current.webp' }, { src: 'previous.webp' }], 0);
  assert.equal(images.length, 5, 'Failed photographs remain retryable');
  preloader.pause(); await images[4].emit('load');

  const start = images.length;
  const bounded = make(async () => collections);
  bounded.selectArea('selected'); env.advance(600); await settle();
  for (let i = start; i < images.length; i++) await images[i].emit('load');
  assert.equal(images.length - start, 24, 'An area can warm at most 24 preview photographs');
  assert.ok(images.slice(start).every(image => !image.src.includes('second-food') && image.src !== 'other.webp'));

  const beforeStale = images.length;
  const responses = [];
  const stale = make(() => new Promise(resolve => responses.push(resolve)));
  stale.selectArea('other'); env.advance(600); await settle();
  stale.selectArea('selected'); env.advance(600); await settle();
  responses[0](collections); await settle();
  assert.equal(images.length, beforeStale, 'Late metadata for an abandoned area must not start downloads');
  responses[1](collections); await settle(); assert.equal(images.length, beforeStale + 2);
  stale.pause();
}

for (const filename of moduleFiles(publicDir)) {
  new vm.Script(compileModule(fs.readFileSync(filename, 'utf8')), { filename });
}
checkRatings();
checkTabsAndGalleries();
checkReloadStartsAtTop();
checkEffects();
checkSky();
checkInitialization();
checkPublication();
checkUpdatesProgress();
checkPlanOverview();
Promise.all([checkScheduleEditing(), checkPageTools(), checkStorePhotos(), checkStorePhotoPreloading(), checkChecklistOrdering(), checkChecklistOrdering(false), checkAreaLoading()]).then(() => console.log('PASS: JS syntax, plan overview/shared schedule editing/dinner comparison, ratings, tabs/hash/keyboard/reload at top, galleries, store photo viewer/adaptive bounded preloading, sky/effects, route navigation, publication dates, checklist ordering/cold start and independent area loading'))
  .catch(error => { console.error(error); throw error; });
