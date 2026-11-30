const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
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
    this.style = { values: {}, setProperty(key, value) { this.values[key] = value; } };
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
  remove() { this.parent.children = this.parent.children.filter(child => child !== this); }
  addEventListener(type, listener) { (this.events[type] ||= []).push(listener); }
  emit(type, data = {}) { (this.events[type] || []).forEach(fn => fn({ preventDefault() {}, ...data })); }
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
  focus() { this.focused = true; }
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
  window.location = { hash: '' };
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
  const context = vm.createContext({ document, window, Math: math, performance: { now: () => now }, console });
  const load = names => names.forEach(name => new vm.Script(fs.readFileSync(path.join(publicDir, name), 'utf8'), { filename: name }).runInContext(context));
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

function addGallery(panel, count = 2) {
  const gallery = element('section', 'skate-gallery');
  gallery.setAttribute('data-stage', 'skate');
  const layout = element('details', 'skate-layout');
  layout.open = true;
  const track = element('div', 'skate-track');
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
  env.load(['ratings.js']);
  for (const score of [4, 2, 5]) {
    row.dataset.score = String(score);
    env.context.initializeRatings();
    const stars = row.querySelector('.skate-rating-stars');
    assert.equal(stars.getAttribute('aria-label'), `5点満点中${score}点`);
    assert.equal(stars.textContent, '★'.repeat(score) + '☆'.repeat(5 - score));
    assert.equal(note.querySelector('dt').textContent, `レンタル充実度 · ${score}点`);
    assert.equal(value.textContent, `★${score}つ`);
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
  const nested = new Element('h3', { id: 'nested-cafe' }); panels[1].append(nested);
  env.window.location.hash = '#nested-cafe';
  env.load(['area-tabs.js', 'galleries.js', 'accessibility.js']);
  let changes = 0; let layoutChanges = 0;
  const update = env.context.initializeGalleries(() => layoutChanges++);
  env.context.initializeAreaTabs(() => { changes++; update(); });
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
  env.context.initializeKeyboardFocus();
  env.document.emit('keydown', { key: 'Tab' });
  assert.equal(env.document.documentElement.classList.contains('keyboard-navigation'), true);
  env.document.emit('pointerdown');
  assert.equal(env.document.documentElement.classList.contains('keyboard-navigation'), false);
}

function checkEffects() {
  const env = environment(); const sky = addSky(env);
  env.load(['sky-effects.js']);
  const setNight = env.context.initializeSkyEffects(sky, env.media);
  const star = sky.querySelector('.shooting-star'); const santa = sky.querySelector('.santa-sleigh');
  setNight(true);
  assert.equal(env.document.body.classList.contains('snowing'), true);
  env.advance(10000); assert.equal(star.classList.contains('is-shooting'), true);
  env.advance(5000); assert.equal(santa.classList.contains('is-flying'), true);
  star.emit('animationend'); santa.emit('animationend');
  setNight(false); setNight(true);
  assert.equal(env.timers.size, 0, 'Effects play only once');

  const paused = environment(); const pausedSky = addSky(paused);
  paused.load(['sky-effects.js']); const pauseNight = paused.context.initializeSkyEffects(pausedSky, paused.media);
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
  dry.load(['sky-effects.js']); dry.context.initializeSkyEffects(drySky, dry.media)(true);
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
  env.load(['sky-effects.js', 'sky.js']); const update = env.context.initializeSky();
  assert.equal(sky.style.values['--night-opacity'], 0);
  env.window.scrollY = 2200; update(); env.flush();
  assert.equal(sky.style.values['--night-opacity'], 1);
  assert.equal(env.document.body.classList.contains('night'), true);
  panel.hidden = true; update(); env.flush();
  assert.equal(sky.style.values['--night-opacity'], 0);
  assert.equal(env.timers.size, 0, 'Leaving the active area cancels effects');
}

function checkInitialization() {
  const calls = [];
  let ready;
  let onTabChange;
  let onLayoutChange;
  const context = {
    initializeUpdates() { calls.push('updates'); },
    initializeKeyboardFocus() { calls.push('focus'); },
    loadAreaPanels() { calls.push('load'); return { then(callback) { ready = callback; } }; },
    initializeRatings() { calls.push('ratings'); },
    initializeSky() { calls.push('sky'); return () => calls.push('refresh-sky'); },
    initializeGalleries(callback) {
      calls.push('galleries'); onLayoutChange = callback;
      return () => calls.push('refresh-galleries');
    },
    initializeAreaTabs(callback) { calls.push('tabs'); onTabChange = callback; }
  };
  new vm.Script(fs.readFileSync(path.join(publicDir, 'app.js'), 'utf8')).runInNewContext(context);
  assert.deepEqual(calls, ['updates', 'focus', 'load']);
  ready();
  assert.deepEqual(calls, ['updates', 'focus', 'load', 'ratings', 'sky', 'galleries', 'tabs']);
  onTabChange();
  assert.deepEqual(calls.slice(-2), ['refresh-sky', 'refresh-galleries']);
  onLayoutChange();
  assert.equal(calls[calls.length - 1], 'refresh-sky');
}

for (const name of fs.readdirSync(publicDir).filter(name => name.endsWith('.js'))) {
  new vm.Script(fs.readFileSync(path.join(publicDir, name), 'utf8'), { filename: name });
}
checkRatings();
checkTabsAndGalleries();
checkEffects();
checkSky();
checkInitialization();
console.log('PASS: JS syntax, ratings, tabs/hash/keyboard, galleries, sky/effects lifecycle and startup order');
