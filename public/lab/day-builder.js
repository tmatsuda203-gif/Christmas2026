// Prototype: hang an area on the tree's star and cafe / dinner ornaments on its hooks,
// then confirm to see both people's choices on two horizontal time axes.
// Reads the published area fragments; it never writes to them or to the shared schedule.
import { WALK_MAPS } from '../js/walk-map/walk-maps.js';

const BASE = new URL('../', location.href);
const CUSTOM_KEY = 'christmas2026-day-builder-custom-v1';
const ROLE_KEY = 'christmas2026-day-builder-role';
const LOCAL_PLANS_KEY = 'christmas2026-day-builder-plans';
// Ornaments, top to bottom = time order.
const SCENES = [
  { key: 'skate', label: 'スケート' },
  { key: 'cafe', label: 'カフェ' },
  { key: 'lights', label: 'イルミ' },
  { key: 'dinner', label: 'ディナー' }
];
const SCENE_KEYS = SCENES.map(scene => scene.key);
// What each person chooses. Skate and lights follow from the area.
const STEPS = [
  { key: 'area', label: 'エリア', hint: 'てっぺんの<strong>星</strong>に、過ごすエリアを飾ろう' },
  { key: 'cafe', label: 'カフェ', hint: '<strong>カフェ</strong>のオーナメントをツリーにかけよう' },
  { key: 'dinner', label: 'ディナー', hint: '最後に<strong>ディナー</strong>をかけよう' }
];
const AUTO_SCENES = ['skate', 'lights'];
const ROLES = {
  reindeer: { label: 'トナカイ', image: 'media/characters/reindeer.svg', color: '#f29bb5' },
  snowman: { label: 'ゆきだるま', image: 'media/characters/snowman.svg', color: '#8fc2f4' }
};
const ROLE_KEYS = Object.keys(ROLES);
const ICONS = {
  area: '<path d="M12 21s-6.5-5.6-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21Z"/><circle cx="12" cy="10.5" r="2.3"/>',
  skate: '<path d="M6 3.5h4.5v6l6.2 2.2a2.6 2.6 0 0 1 1.8 2.5V16H6Z"/><path d="M3.5 19.5h14.8a2.6 2.6 0 0 0 2.2-1.2"/><path d="M8.5 16v3.5M15.5 16v3.5"/>',
  cafe: '<path d="M4.5 9.5h12v3.5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5Z"/><path d="M16.5 11h1.3a2.4 2.4 0 0 1 0 4.8h-1.9"/><path d="M8.5 3.5c-.8 1 .8 1.8 0 3M12.5 3.5c-.8 1 .8 1.8 0 3"/>',
  lights: '<path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z"/><path d="m18.5 15 .7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7Z"/>',
  dinner: '<path d="M7.5 3.5h9l-.6 5a3.9 3.9 0 0 1-7.8 0Z"/><path d="M12 12.5v7M8.5 20h7"/>'
};
const AREA_COLORS = ['#f4c46b', '#f29bb5', '#8fd8c4', '#8fc2f4', '#c3a6f2'];
const TABELOG_URL = /^https:\/\/(?:s\.)?tabelog\.com\/[a-z]+\/A\d{4}\/A\d{6}\/(\d{6,10})(?:\/\S*)?$/;
const CAFE_WORDS = /カフェ|喫茶|スイーツ|ケーキ|パン|甘味|パフェ|紅茶|コーヒー|チョコレート|ジェラート|アイス|フルーツパーラー|タルト|ドーナツ/;
const MIN_STAY = 30;
const LATE_MARGIN = 5;
const DRAG_THRESHOLD = 6;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

const $ = (selector, root = document) => root.querySelector(selector);
const state = {
  areas: [], areaById: new Map(), items: new Map(), skateOf: new Map(), lightsOf: new Map(),
  // The tree starts bare on every visit; only a confirmed plan is kept (on the server).
  area: null,
  picks: { cafe: null, dinner: null },
  custom: loadJSON(CUSTOM_KEY, []),
  role: ROLE_KEYS.includes(localStorage.getItem(ROLE_KEY)) ? localStorage.getItem(ROLE_KEY) : null,
  plans: { reindeer: null, snowman: null }, online: false,
  step: 'area', bubbles: [], pending: null, drag: null, suppressClickUntil: 0, advanceTimer: 0,
  obstacles: []
};

function node(tag, className, text) {
  const result = document.createElement(tag);
  if (className) result.className = className;
  if (text) result.textContent = text;
  return result;
}
const svgIcon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
const text = element => element ? element.textContent.replace(/\s+/g, ' ').trim() : '';
const toMinutes = value => { const [h, m] = value.split(':').map(Number); return h * 60 + m; };
const clock = total => `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
const timeOf = element => {
  const value = element?.getAttribute('datetime');
  return value ? toMinutes(value.slice(11, 16)) : null;
};
const firstSentence = value => value.split(/(?<=。)/)[0].replace(/。$/, '');
const photoOf = img => img ? new URL(img.getAttribute('src'), BASE).href : '';
const sceneOf = key => SCENES.find(scene => scene.key === key);
const stepOf = key => STEPS.find(step => step.key === key);
const otherRole = role => ROLE_KEYS.find(key => key !== role);

function image(src, className = '') {
  const img = node('img', className);
  img.src = src;
  img.alt = '';
  img.draggable = false;
  img.referrerPolicy = 'no-referrer';
  return img;
}

function loadJSON(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value && typeof value === 'object' ? value : fallback;
  } catch { return fallback; }
}
function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
}

// ---- Reading the area fragments -------------------------------------------------------------

async function fetchDoc(url) {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return new DOMParser().parseFromString(await response.text(), 'text/html');
}

function shortLabel(name) {
  const plain = name.replace(/（.*?）|\(.*?\)/g, '').trim();
  return plain.replace(/\s+\S+店$/, '') || plain || name;
}

function parseArea(doc, meta) {
  const area = { ...meta, times: {}, stays: {}, skateEnd: null, dinnerEnd: null, meeting: null, photo: '' };
  const items = [];
  const add = (scene, data) => items.push({ facts: [], ...data, scene, area: area.id });

  const meeting = doc.querySelector('.meeting h2');
  if (meeting) area.meeting = { name: text(meeting), time: timeOf(meeting.parentElement.querySelector('time')) };

  const skate = doc.querySelector('.skate-gallery');
  if (skate) {
    const heading = skate.querySelector('h2');
    const box = heading?.parentElement;
    area.times.skate = timeOf(box?.querySelector('time'));
    const end = text(box?.querySelector('.time-end')).match(/\d{1,2}:\d{2}/);
    area.skateEnd = end ? toMinutes(end[0]) : area.times.skate + 60;
    const ratings = [...skate.querySelectorAll('.skate-rating-row')]
      .map(row => ({ label: text(row.querySelector('dt')), score: Number(row.dataset.score) }))
      .sort((a, b) => b.score - a.score).slice(0, 3);
    add('skate', {
      id: heading?.id || `${area.id}-skate`, name: text(heading), label: area.name,
      place: area.meeting?.name ?? '', line: firstSentence(text(skate.querySelector(':scope > .stop-note'))),
      photo: photoOf(skate.querySelector('.skate-track img')),
      facts: ratings.map(rating => `${rating.label} ${'★'.repeat(rating.score)}`)
    });
  }

  const cafes = doc.querySelector('.cafe-section');
  area.times.cafe = timeOf(cafes?.querySelector(':scope > header time'));
  cafes?.querySelectorAll(':scope > article.cafe-card').forEach((card, index) => {
    const name = text(card.querySelector('h3'));
    add('cafe', {
      id: card.id || `${area.id}-cafe-${index}`, name, label: shortLabel(name),
      place: text(card.querySelector('.cafe-location')), line: text(card.querySelector('.cafe-recommendation')),
      photo: photoOf(card.querySelector('.cafe-photos img')),
      facts: [...card.querySelectorAll('.cafe-facts > div')].map(row => `${text(row.querySelector('dt'))}：${text(row.querySelector('dd'))}`)
    });
  });

  // The lights stop is one time slot, even when it visits more than one event.
  const lights = doc.querySelector('[data-stage="lights"]');
  if (lights) {
    const heading = lights.querySelector(':scope > header h2');
    const galleries = [...lights.querySelectorAll('section.light-gallery')];
    area.times.lights = timeOf(lights.querySelector(':scope > header time'));
    area.photo = photoOf(galleries[0]?.querySelector('.gallery-track img'));
    add('lights', {
      id: heading?.id || `${area.id}-lights`, name: text(heading), label: area.name,
      place: galleries.map(gallery => text(gallery.querySelector('.light-location')).split('｜')[0]).join('・'),
      line: firstSentence(text(galleries[0]?.querySelector(':scope > .stop-note'))),
      photo: area.photo, facts: galleries.map(gallery => text(gallery.querySelector('h3')))
    });
  }

  const dinnerTimes = doc.querySelectorAll('.dinner-header time');
  area.times.dinner = timeOf(dinnerTimes[0]);
  area.dinnerEnd = timeOf(dinnerTimes[1]);
  doc.querySelectorAll('.dinner-stop article.restaurant').forEach((card, index) => {
    const heading = card.querySelector('h4').cloneNode(true);
    heading.querySelector('.pick-label')?.remove();
    const name = text(heading);
    add('dinner', {
      id: card.id || `${area.id}-dinner-${index}`, name, label: shortLabel(name),
      pick: card.classList.contains('restaurant-pick'),
      place: text(card.querySelector('.restaurant-meta > span')), line: text(card.querySelector('.recommendation')),
      photo: photoOf(card.querySelector('.restaurant-photo img')),
      facts: [text(card.querySelector('.xmas-status')), text(card.querySelector('.duration'))].filter(Boolean)
    });
  });

  // The page's own gaps between stops are how long each stop lasts there.
  const { cafe, lights: lightsAt, dinner } = area.times;
  area.stays.cafe = Math.max(MIN_STAY, (lightsAt ?? cafe + 45) - cafe);
  area.stays.lights = Math.max(MIN_STAY, (dinner ?? lightsAt + 60) - lightsAt);
  area.photo ||= items.find(item => item.photo)?.photo ?? '';
  state.areas.push(area);
  state.areaById.set(area.id, area);
  items.forEach(item => {
    state.items.set(item.id, item);
    if (item.scene === 'skate') state.skateOf.set(area.id, item);
    if (item.scene === 'lights') state.lightsOf.set(area.id, item);
  });
}

async function loadAreas() {
  const index = await fetchDoc(new URL('index.html', BASE));
  const metas = [...index.querySelectorAll('.area-panel[data-content]')].map((panel, i) => ({
    id: panel.id,
    name: text(index.getElementById(`tab-${panel.id}`)) || panel.id,
    url: new URL(panel.dataset.content, BASE),
    color: AREA_COLORS[i % AREA_COLORS.length]
  }));
  const results = await Promise.allSettled(metas.map(meta => fetchDoc(meta.url)));
  results.forEach((result, i) => { if (result.status === 'fulfilled') parseArea(result.value, metas[i]); });
  if (!state.areas.length) throw new Error('No area content');
  state.custom = Array.isArray(state.custom) ? state.custom.filter(entry => state.areaById.has(entry?.area)) : [];
  state.custom.forEach(entry => state.items.set(entry.id, customItem(entry)));
}

// ---- Travel and timing -------------------------------------------------------------------------

function centerOf(areaId) {
  const bounds = WALK_MAPS[areaId]?.bounds;
  return bounds ? [(bounds[0][0] + bounds[1][0]) / 2, (bounds[0][1] + bounds[1][1]) / 2] : null;
}

function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const h = Math.sin((b[0] - a[0]) * rad / 2) ** 2
    + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin((b[1] - a[1]) * rad / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

// A rough door-to-door estimate from straight-line distance: route detour, train speed, waiting.
function travelMinutes(from, to) {
  if (from === to) return 0;
  const a = centerOf(from);
  const b = centerOf(to);
  if (!a || !b) return 30;
  return Math.ceil((distanceKm(a, b) * 1.35 / 24 * 60 + 12) / 5) * 5;
}

// One person's day: the area brings skate and lights, the person adds cafe and dinner.
function stopsFor(area, cafe, dinner) {
  return { area, skate: state.skateOf.get(area) ?? null, cafe, lights: state.lightsOf.get(area) ?? null, dinner };
}
function myStops() {
  return stopsFor(state.area, state.items.get(state.picks.cafe) ?? null, state.items.get(state.picks.dinner) ?? null);
}
const pickOf = scene => myStops()[scene];

function computePlan(stops = myStops()) {
  const rows = [];
  let previous = null;
  for (const scene of SCENE_KEYS) {
    const item = stops[scene];
    const area = item && state.areaById.get(item.area);
    if (!area || area.times[scene] == null) continue;
    const planned = area.times[scene];
    const travel = previous ? travelMinutes(previous.item.area, item.area) : 0;
    const row = { scene, item, area, planned, travel, late: 0, rushed: false, start: planned, end: planned };
    if (scene === 'skate') {
      row.end = area.skateEnd;
    } else if (scene === 'dinner') {
      if (previous) {
        const leaveBy = planned - travel;
        if (previous.end > leaveBy && previous.scene !== 'skate') {
          const shortened = Math.max(previous.start + MIN_STAY, leaveBy);
          if (shortened < previous.end) { previous.end = shortened; previous.rushed = true; }
        }
        row.late = Math.max(0, previous.end + travel - planned);
      }
      row.end = area.dinnerEnd ?? planned + 120;
    } else {
      // Within one area keep the page's own times; after a transfer, start once we arrive.
      if (!previous) row.start = planned;
      else if (travel === 0) row.start = Math.max(previous.end, planned);
      else row.start = Math.max(previous.end + travel, planned - 30);
      row.end = row.start + area.stays[scene];
    }
    rows.push(row);
    previous = row;
  }
  return rows;
}

// The area a bubble is measured from: the chosen area, otherwise the nearest pick.
function anchorArea() {
  return state.area ?? pickOf('cafe')?.area ?? pickOf('dinner')?.area ?? null;
}

// ---- The tree ------------------------------------------------------------------------------------

const slots = new Map();

function buildTree() {
  document.querySelectorAll('[data-slot]').forEach(slot => {
    const scene = slot.dataset.slot;
    slot.innerHTML = `<span class="ornament-ball">${svgIcon(scene)}</span><span class="ornament-text"><span class="ornament-time"></span><span class="ornament-name">${sceneOf(scene).label}</span></span><span class="ornament-tag"></span>`;
    slot.addEventListener('pointerdown', event => onSlotDown(event, slot));
    slot.addEventListener('click', () => onSlotClick(slot));
    slots.set(scene, slot);
  });
  $('[data-star]').addEventListener('click', () => {
    if (performance.now() < state.suppressClickUntil) return;
    setStep('area');
  });
  const chips = $('[data-chips]');
  STEPS.forEach(step => {
    const chip = node('button', 'chip');
    chip.type = 'button';
    chip.dataset.step = step.key;
    chip.innerHTML = `${svgIcon(step.key)}<span>${step.label}</span>`;
    chip.addEventListener('click', () => setStep(step.key));
    chips.append(chip);
  });
}

function stepDone(key) {
  return key === 'area' ? Boolean(state.area) : Boolean(state.picks[key]);
}

function renderTree() {
  const stops = myStops();
  const plan = computePlan(stops);
  const byScene = new Map(plan.map(row => [row.scene, row]));
  const chosen = state.areaById.get(state.area);

  const star = $('[data-star]');
  star.classList.toggle('is-filled', Boolean(chosen));
  star.classList.toggle('is-active', state.step === 'area');
  star.style.setProperty('--area', chosen?.color ?? '#fff');
  $('[data-star-label]').textContent = chosen ? chosen.name : 'エリア';
  star.setAttribute('aria-label', chosen ? `星：${chosen.name}（エリアを変える）` : '星：エリアを選ぶ');

  slots.forEach((slot, scene) => {
    const item = stops[scene];
    const row = byScene.get(scene);
    const area = item ? state.areaById.get(item.area) : chosen;
    const ball = slot.querySelector('.ornament-ball');
    slot.style.setProperty('--area', area?.color ?? '#fff');
    slot.classList.toggle('is-filled', Boolean(item));
    slot.classList.toggle('is-shifted', Boolean(row && row.start !== row.planned));
    slot.classList.toggle('is-late', Boolean(row && row.late > LATE_MARGIN));
    slot.classList.toggle('is-active', state.step === scene && Boolean(state.area));
    const current = ball.querySelector('img');
    if (item && current?.dataset.id !== item.id) {
      const img = image(item.photo);
      img.dataset.id = item.id;
      ball.replaceChildren(img);
    } else if (!item && !ball.querySelector('svg')) {
      ball.innerHTML = svgIcon(scene);
    }
    const time = row ? row.start : area?.times[scene];
    slot.querySelector('.ornament-time').textContent = time != null ? clock(time) : '';
    slot.querySelector('.ornament-name').textContent = item && !AUTO_SCENES.includes(scene) ? item.label : sceneOf(scene).label;
    slot.querySelector('.ornament-tag').textContent = row?.late > LATE_MARGIN ? `約${row.late}分遅れ`
      : row?.travel ? `移動 約${row.travel}分` : '';
    slot.setAttribute('aria-label', `${sceneOf(scene).label}${time != null ? ` ${clock(time)}` : ''}：${item ? item.name : '空き'}`);
  });

  document.querySelectorAll('.chip').forEach(chip => {
    const key = chip.dataset.step;
    chip.setAttribute('aria-pressed', String(key === state.step));
    chip.classList.toggle('is-done', stepDone(key));
    chip.querySelector('span').textContent = key === 'area' && chosen ? chosen.name : stepOf(key).label;
  });

  const done = STEPS.every(step => stepDone(step.key));
  const late = plan.find(row => row.late > LATE_MARGIN);
  const status = $('[data-status]');
  status.className = 'status';
  status.textContent = '';
  if (late) {
    status.textContent = `ディナーに約${late.late}分遅れそう`;
    status.classList.add('is-late');
  } else if (done) {
    status.textContent = plan.some(row => row.rushed) ? '少し駆け足。でも間に合いそう' : 'ゆったり回れそう';
    status.classList.add('is-ok');
  }
  const hint = stepOf(state.step).hint;
  $('[data-hint]').innerHTML = done ? 'ぜんぶ飾れた！ <strong>確定</strong>すると、ふたりの軸が見られるよ' : hint;
  const finish = $('[data-finish]');
  const mine = state.role ? state.plans[state.role]?.plan : null;
  finish.hidden = !done;
  finish.textContent = mine && JSON.stringify(mine) !== JSON.stringify(planSnapshot()) ? '確定し直す' : '確定';
  $('[data-open-axes]').hidden = !ROLE_KEYS.some(role => state.plans[role]?.plan);
  requestAnimationFrame(measureObstacles);
}

const targetCenter = element => {
  const shape = element.querySelector('.ornament-ball, .star-icon') ?? element;
  const rect = shape.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
};

// ---- Bubble placement ----------------------------------------------------------------------------

// The tree is a triangle: three stacked boxes keep bubbles off it without wasting its corners.
function measureObstacles() {
  const pad = 8;
  const box = rect => ({ left: rect.left - pad, top: rect.top - pad, right: rect.right + pad, bottom: rect.bottom + pad });
  const rects = ['.top', '.link-bar', '.status', '[data-finish]:not([hidden])']
    .map(selector => document.querySelector(selector))
    .filter(element => element && element.offsetParent !== null)
    .map(element => box(element.getBoundingClientRect()));
  const tree = $('[data-tree]').getBoundingClientRect();
  [[-.08, .3, .34], [.3, .62, .16], [.62, 1.02, 0]].forEach(([top, bottom, inset]) => rects.push(box({
    left: tree.left + tree.width * inset, right: tree.right - tree.width * inset,
    top: tree.top + tree.height * top, bottom: tree.top + tree.height * bottom
  })));
  state.obstacles = rects;
}

function viewport() {
  return { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight };
}

function circleHitsRect(x, y, r, rect) {
  const nx = Math.max(rect.left, Math.min(x, rect.right));
  const ny = Math.max(rect.top, Math.min(y, rect.bottom));
  return (x - nx) ** 2 + (y - ny) ** 2 < r * r;
}

// A free spot. With rank (0 = nearest), spots are chosen by distance from the tree, so the
// order of the candidates reads outward from it.
function freePoint(radius, rank) {
  const { width, height } = viewport();
  const tree = $('[data-tree]').getBoundingClientRect();
  const center = { x: tree.left + tree.width / 2, y: tree.top + tree.height / 2 };
  const spots = [];
  for (let attempt = 0; attempt < 70; attempt++) {
    const x = radius + Math.random() * Math.max(1, width - radius * 2);
    const y = radius + Math.random() * Math.max(1, height - radius * 2);
    if (state.obstacles.some(rect => circleHitsRect(x, y, radius, rect))) continue;
    const room = state.bubbles.reduce((min, b) => b.leaving ? min : Math.min(min, Math.hypot(b.x - x, b.y - y) - b.radius), 999);
    spots.push({ x, y, room, distance: Math.hypot(x - center.x, y - center.y) });
  }
  if (!spots.length) return { x: width / 2, y: height - radius };
  if (rank == null) return spots.reduce((best, spot) => spot.room > best.room ? spot : best);
  const roomy = spots.filter(spot => spot.room > radius * .6);
  const pool = (roomy.length ? roomy : spots).sort((a, b) => a.distance - b.distance);
  return pool[Math.min(pool.length - 1, Math.floor(rank * pool.length))];
}

function freeArea() {
  const { width, height } = viewport();
  const blocked = state.obstacles.reduce((sum, rect) => sum + Math.max(0, rect.right - rect.left) * Math.max(0, rect.bottom - rect.top), 0);
  return Math.max(width * height * .15, width * height - blocked);
}

// Size bubbles so the candidates fill about a third of the free space.
function baseSize(count) {
  const radius = Math.sqrt(freeArea() * .32 / (Math.max(1, count) * Math.PI)) - 10;
  return Math.max(46, Math.min(viewport().width < 600 ? 68 : 84, radius * 2));
}

function bubbleSize(item, base) {
  let size = base * (item.pick ? 1.1 : 1);
  const near = anchorArea();
  if (near) {
    const minutes = travelMinutes(near, item.area);
    size *= minutes === 0 ? 1.12 : minutes <= 30 ? 1 : .86;
  }
  return Math.round(size);
}

// ---- Bubbles -------------------------------------------------------------------------------------

// kind: 'item' (a store to hang) or 'area' (for the star).
function createBubble({ kind, item = null, area, size, photo, label, ariaLabel, badge, classes = '', ...options }) {
  const areaData = state.areaById.get(area);
  const element = node('button', `bubble ${classes}`.trim());
  element.type = 'button';
  element.style.setProperty('--size', `${size}px`);
  element.style.setProperty('--area', areaData.color);
  element.style.setProperty('--delay', `${-Math.random() * 9}s`);
  element.style.setProperty('--sway', `${6 + Math.random() * 4}s`);
  element.setAttribute('aria-label', ariaLabel);
  const orb = node('span', 'bubble-orb');
  orb.append(node('span', 'bubble-hook'));
  if (photo) orb.append(image(photo));
  element.append(orb);
  if (badge) element.append(node('span', 'bubble-count', badge));
  if (label) element.append(node('span', 'bubble-name', label));
  const radius = size / 2 + (label ? 10 : 4);
  const at = options.at ?? freePoint(radius, options.rank);
  const bubble = {
    kind, item, area, element, size, radius, x: at.x, y: at.y,
    vx: options.vx ?? (Math.random() - .5) * .6, vy: options.vy ?? (Math.random() - .5) * .6,
    scale: options.scale ?? 0, targetScale: 1, wait: options.wait ?? 0,
    phase: Math.random() * Math.PI * 2, fx: .6 + Math.random() * .8, fy: .6 + Math.random() * .8,
    dragging: false, leaving: false, fly: null
  };
  element.addEventListener('pointerdown', event => onBubbleDown(event, bubble));
  element.addEventListener('click', () => {
    if (performance.now() < state.suppressClickUntil) return;
    if (kind === 'area') chooseArea(area, bubble);
    else openSheet(item);
  });
  $('[data-bubbles]').append(element);
  state.bubbles.push(bubble);
  render(bubble);
  return bubble;
}

function addItemBubble(item, options = {}) {
  const area = state.areaById.get(item.area);
  return createBubble({
    kind: 'item', item, area: item.area, size: options.size ?? bubbleSize(item, baseSize(10)),
    photo: item.photo, label: item.label, badge: item.custom && item.rating ? item.rating.toFixed(2) : '',
    classes: [item.pick ? 'is-pick' : '', item.custom ? 'is-custom' : ''].join(' '),
    ariaLabel: `${item.name}（${area.name}・${sceneOf(item.scene).label}${item.custom ? '・食べログから追加' : ''}）`,
    ...options
  });
}

function addAreaBubble(area, options = {}) {
  return createBubble({
    kind: 'area', area: area.id, size: options.size, photo: area.photo, label: area.name,
    classes: 'is-area', ariaLabel: `${area.name}で過ごす`, ...options
  });
}

// Candidates for a step: the chosen area's stores, and any store added from a Tabelog link.
function sceneItems(scene) {
  return [...state.items.values()].filter(item => item.scene === scene && state.picks[scene] !== item.id
    && (item.area === state.area || item.custom));
}

function spawnStep() {
  if (state.step === 'area') {
    const areas = state.areas.filter(area => area.id !== state.area);
    const size = Math.round(baseSize(areas.length) * 1.1);
    areas.forEach((area, index) => addAreaBubble(area, { size, wait: index * 3 }));
    return;
  }
  const items = sceneItems(state.step);
  const base = baseSize(items.length);
  items.forEach((item, index) => addItemBubble(item, { size: bubbleSize(item, base), wait: index * 2, rank: index / Math.max(1, items.length) }));
}

// Fly a bubble to a point, then run done. The timer finishes the move even when animation
// frames are paused (a background tab), so a choice is never left half made.
function flyTo(bubble, point, done, scale) {
  const fly = { x: point.x, y: point.y, done };
  bubble.dragging = true;
  if (scale != null) bubble.targetScale = scale;
  bubble.fly = fly;
  setTimeout(() => {
    if (bubble.fly !== fly) return;
    bubble.fly = null;
    done();
  }, 700);
}

function leave(bubble) {
  bubble.leaving = true;
  bubble.targetScale = 0;
  bubble.element.disabled = true;
}

function removeBubble(bubble) {
  bubble.element.remove();
  state.bubbles = state.bubbles.filter(entry => entry !== bubble);
}

function render(bubble) {
  const half = bubble.size / 2;
  bubble.element.style.transform = `translate3d(${bubble.x - half}px, ${bubble.y - half}px, 0) scale(${bubble.scale})`;
}

let lastFrame = performance.now();
function step(now) {
  tick(Math.min(2, (now - lastFrame) / 16.67));
  lastFrame = now;
  requestAnimationFrame(step);
}

function tick(dt) {
  const { width, height } = viewport();
  const still = reduceMotion.matches;
  const active = state.bubbles.filter(b => !b.dragging && !b.leaving && !b.fly);

  for (const b of state.bubbles) {
    if (b.wait > 0) { b.wait -= dt; continue; }
    b.scale += (b.targetScale - b.scale) * Math.min(1, (still ? 1 : .14) * dt);
    if (b.fly) {
      b.x += (b.fly.x - b.x) * Math.min(1, .28 * dt);
      b.y += (b.fly.y - b.y) * Math.min(1, .28 * dt);
      if (Math.hypot(b.fly.x - b.x, b.fly.y - b.y) < 2) { const done = b.fly.done; b.fly = null; done(); continue; }
    }
    if (b.leaving) {
      b.y -= 1.2 * dt;
      if (b.scale < .04) removeBubble(b);
    }
  }
  for (const b of active) {
    if (b.wait > 0 || still) continue;
    b.phase += .012 * dt;
    b.vx += Math.cos(b.phase * b.fx * 3) * .012 * dt;
    b.vy += Math.sin(b.phase * b.fy * 3) * .012 * dt;
  }
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distance = Math.hypot(dx, dy) || .01;
      const overlap = a.radius + b.radius - distance;
      if (overlap > 0) {
        const nx = dx / distance;
        const ny = dy / distance;
        const push = overlap * .25;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        a.vx -= nx * .04; a.vy -= ny * .04;
        b.vx += nx * .04; b.vy += ny * .04;
      }
    }
  }
  for (const b of active) {
    for (const rect of state.obstacles) {
      if (!circleHitsRect(b.x, b.y, b.radius, rect)) continue;
      const exits = [
        { d: b.x + b.radius - rect.left, x: -1, y: 0 }, { d: rect.right - (b.x - b.radius), x: 1, y: 0 },
        { d: b.y + b.radius - rect.top, x: 0, y: -1 }, { d: rect.bottom - (b.y - b.radius), x: 0, y: 1 }
      ].filter(exit => (exit.x < 0 ? rect.left - b.radius > 0 : exit.x > 0 ? rect.right + b.radius < width : true)
        && (exit.y < 0 ? rect.top - b.radius > 0 : exit.y > 0 ? rect.bottom + b.radius < height : true));
      const exit = exits.sort((p, q) => p.d - q.d)[0];
      if (!exit) continue;
      const move = Math.min(exit.d, 6 * dt);
      b.x += exit.x * move; b.y += exit.y * move;
      b.vx += exit.x * .08; b.vy += exit.y * .08;
    }
    if (b.x < b.radius) { b.x = b.radius; b.vx = Math.abs(b.vx) * .6; }
    if (b.x > width - b.radius) { b.x = width - b.radius; b.vx = -Math.abs(b.vx) * .6; }
    if (b.y < b.radius) { b.y = b.radius; b.vy = Math.abs(b.vy) * .6; }
    if (b.y > height - b.radius - 6) { b.y = height - b.radius - 6; b.vy = -Math.abs(b.vy) * .6; }
    b.vx *= .97; b.vy *= .97;
    const speed = Math.hypot(b.vx, b.vy);
    const max = still ? 0 : 1.6;
    if (speed > max) { b.vx *= max / (speed || 1); b.vy *= max / (speed || 1); }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
  }
  state.bubbles.forEach(render);
}

// ---- Dragging ------------------------------------------------------------------------------------

function onBubbleDown(event, bubble) {
  if (event.button > 0 || bubble.leaving || bubble.fly) return;
  clearTimeout(state.advanceTimer);
  state.pending = { kind: 'bubble', bubble, id: event.pointerId, x: event.clientX, y: event.clientY, touch: event.pointerType !== 'mouse' };
}

function onSlotDown(event, slot) {
  if (event.button > 0 || !slot.classList.contains('is-filled') || AUTO_SCENES.includes(slot.dataset.slot)) return;
  clearTimeout(state.advanceTimer);
  state.pending = { kind: 'slot', slot, id: event.pointerId, x: event.clientX, y: event.clientY, touch: event.pointerType !== 'mouse' };
}

// An area bubble goes to the star; a store to its own ornament.
function targetOf(bubble) {
  return bubble.kind === 'area' ? $('[data-star]') : slots.get(bubble.item.scene);
}

function beginDrag(pending, event) {
  let bubble = pending.bubble;
  if (pending.kind === 'slot') {
    const scene = pending.slot.dataset.slot;
    const item = pickOf(scene);
    // Switch first: the step's bubbles are spawned while this item still counts as hung.
    if (state.step !== scene) switchStep(scene);
    state.picks[scene] = null;
    renderTree();
    bubble = addItemBubble(item, { at: { x: event.clientX, y: event.clientY }, scale: 1 });
  }
  state.drag = { bubble, id: pending.id, offsetY: pending.touch ? -46 : 0, lastX: event.clientX, lastY: event.clientY, lastTime: performance.now(), vx: 0, vy: 0 };
  bubble.dragging = true;
  bubble.element.classList.add('is-dragging');
  targetOf(bubble)?.classList.add('is-target');
  $('[data-tree]').classList.add('is-dragging');
  moveDrag(event);
}

function nearTarget(bubble) {
  const target = targetOf(bubble);
  if (!target) return false;
  const tree = $('[data-tree]').getBoundingClientRect();
  const inTree = bubble.x > tree.left && bubble.x < tree.right && bubble.y > tree.top - 30 && bubble.y < tree.bottom;
  const center = targetCenter(target);
  return inTree || Math.hypot(center.x - bubble.x, center.y - bubble.y) < 90;
}

function moveDrag(event) {
  const drag = state.drag;
  const now = performance.now();
  const elapsed = Math.max(1, now - drag.lastTime);
  drag.vx = (event.clientX - drag.lastX) / elapsed * 16;
  drag.vy = (event.clientY - drag.lastY) / elapsed * 16;
  drag.lastX = event.clientX;
  drag.lastY = event.clientY;
  drag.lastTime = now;
  const { bubble } = drag;
  bubble.x = event.clientX;
  bubble.y = event.clientY + drag.offsetY;
  const target = targetOf(bubble);
  target?.classList.toggle('is-near', nearTarget(bubble));
  if (target) {
    const center = targetCenter(target);
    $('.guide path').setAttribute('d', `M${bubble.x} ${bubble.y}L${center.x} ${center.y}`);
  }
}

function clearDragMarks() {
  document.querySelectorAll('.is-target, .is-near').forEach(element => element.classList.remove('is-target', 'is-near'));
  $('[data-tree]').classList.remove('is-dragging');
  $('.guide path').setAttribute('d', '');
}

function endDrag(cancelled) {
  const { bubble, vx, vy } = state.drag;
  state.drag = null;
  state.suppressClickUntil = performance.now() + 400;
  const drop = !cancelled && nearTarget(bubble);
  clearDragMarks();
  bubble.element.classList.remove('is-dragging');
  if (drop && bubble.kind === 'area') {
    chooseArea(bubble.area, bubble);
  } else if (drop) {
    placeItem(bubble.item, bubble);
  } else {
    bubble.dragging = false;
    bubble.vx = Math.max(-6, Math.min(6, vx));
    bubble.vy = Math.max(-6, Math.min(6, vy));
  }
}

window.addEventListener('pointermove', event => {
  const pending = state.pending;
  if (state.drag) {
    if (event.pointerId === state.drag.id) moveDrag(event);
    return;
  }
  if (pending && pending.id === event.pointerId && Math.hypot(event.clientX - pending.x, event.clientY - pending.y) > DRAG_THRESHOLD) {
    state.pending = null;
    beginDrag(pending, event);
  }
});
window.addEventListener('pointerup', event => {
  if (state.drag?.id === event.pointerId) endDrag(false);
  if (state.pending?.id === event.pointerId) state.pending = null;
});
window.addEventListener('pointercancel', event => {
  if (state.drag?.id === event.pointerId) endDrag(true);
  state.pending = null;
});

// ---- Hanging -------------------------------------------------------------------------------------

function pop(x, y, color, count = 14) {
  if (reduceMotion.matches) return;
  const layer = $('[data-bubbles]');
  const ring = node('span', 'pop-ring');
  ring.style.cssText = `left:${x}px;top:${y}px;--area:${color}`;
  layer.append(ring);
  ring.animate([
    { transform: 'translate(-50%, -50%) scale(.4)', opacity: 1 },
    { transform: 'translate(-50%, -50%) scale(2.4)', opacity: 0 }
  ], { duration: 560, easing: 'cubic-bezier(.2, .7, .3, 1)' }).onfinish = () => ring.remove();
  for (let i = 0; i < count; i++) {
    const drop = node('span', 'droplet');
    const angle = i / count * Math.PI * 2 + Math.random() * .4;
    const distance = 30 + Math.random() * 34;
    drop.style.left = `${x}px`;
    drop.style.top = `${y}px`;
    layer.append(drop);
    drop.animate([
      { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
      { transform: `translate(calc(-50% + ${Math.cos(angle) * distance}px), calc(-50% + ${Math.sin(angle) * distance}px)) scale(.2)`, opacity: 0 }
    ], { duration: 480 + Math.random() * 260, easing: 'cubic-bezier(.1, .8, .3, 1)' }).onfinish = () => drop.remove();
  }
}

function bounce(element) {
  element.classList.remove('is-bounce');
  void element.offsetWidth;
  element.classList.add('is-bounce');
}

function announce(message) {
  const live = $('[data-live]');
  live.textContent = '';
  requestAnimationFrame(() => { live.textContent = message; });
}

// The star takes the area; its skate and lights ornaments then hang themselves, one by one.
function chooseArea(areaId, bubble) {
  const area = state.areaById.get(areaId);
  if (!area) return;
  clearTimeout(state.advanceTimer);
  const star = $('[data-star]');
  const finish = () => {
    if (bubble) removeBubble(bubble);
    state.area = areaId;
    renderTree();
    const center = targetCenter(star);
    pop(center.x, center.y, area.color);
    bounce(star);
    AUTO_SCENES.forEach((scene, index) => setTimeout(() => {
      const slot = slots.get(scene);
      const at = targetCenter(slot);
      pop(at.x, at.y, area.color, 10);
      bounce(slot);
    }, 280 + index * 260));
    announce(`星に${area.name}を飾りました。スケートとイルミがかかりました`);
    scheduleAdvance('area');
  };
  if (bubble && !reduceMotion.matches) {
    flyTo(bubble, targetCenter(star), finish, .45);
  } else {
    finish();
  }
}

function placeItem(item, bubble) {
  const slot = slots.get(item.scene);
  if (!slot) return;
  const center = targetCenter(slot);
  const finish = () => {
    if (bubble) removeBubble(bubble);
    const previous = pickOf(item.scene);
    if (previous && previous.id !== item.id && state.step === item.scene) {
      addItemBubble(previous, { at: center, scale: .6, vx: (Math.random() - .5) * 4, vy: 3 + Math.random() * 2 });
    }
    state.picks[item.scene] = item.id;
    renderTree();
    pop(center.x, center.y, state.areaById.get(item.area).color);
    bounce(slot);
    announce(`${item.name}を${sceneOf(item.scene).label}のオーナメントにかけました`);
    scheduleAdvance(item.scene);
  };
  if (bubble && !reduceMotion.matches) {
    flyTo(bubble, center, finish, .6);
  } else {
    finish();
  }
}

function unpick(scene) {
  const item = pickOf(scene);
  if (!item) return;
  const from = targetCenter(slots.get(scene));
  state.picks[scene] = null;
  if (state.step === scene) {
    addItemBubble(item, { at: from, scale: .6, vx: (Math.random() - .5) * 4, vy: 3 });
    renderTree();
  } else {
    setStep(scene);
  }
  announce(`${item.name}をツリーから外しました`);
}

function scheduleAdvance(from) {
  clearTimeout(state.advanceTimer);
  const index = STEPS.findIndex(entry => entry.key === from);
  const order = [...STEPS.slice(index + 1), ...STEPS.slice(0, index)];
  const next = order.find(entry => !stepDone(entry.key));
  if (next) state.advanceTimer = setTimeout(() => setStep(next.key), 900);
}

function switchStep(key) {
  state.step = key;
  state.bubbles.forEach(bubble => { if (!bubble.dragging) leave(bubble); });
  spawnStep();
}

function setStep(key) {
  clearTimeout(state.advanceTimer);
  if (key !== 'area' && !state.area) {
    bounce($('[data-star]'));
    $('[data-hint]').innerHTML = 'さきに<strong>星</strong>へエリアを飾ってね';
    key = 'area';
  }
  if (key === state.step && state.bubbles.some(bubble => !bubble.leaving)) return;
  switchStep(key);
  renderTree();
}

function onSlotClick(slot) {
  if (performance.now() < state.suppressClickUntil) return;
  const scene = slot.dataset.slot;
  const item = pickOf(scene);
  if (item) openSheet(item);
  else setStep(AUTO_SCENES.includes(scene) ? 'area' : scene);
}

// ---- Bubbles from a Tabelog link -----------------------------------------------------------------

function nearestArea(lat, lng) {
  if (lat == null || lng == null) return { area: anchorArea() ?? state.areas[0].id, km: null };
  return state.areas
    .map(area => ({ area: area.id, km: centerOf(area.id) ? distanceKm([lat, lng], centerOf(area.id)) : Infinity }))
    .reduce((best, entry) => entry.km < best.km ? entry : best);
}

function customItem(entry) {
  return {
    id: entry.id, custom: true, scene: entry.scene, area: entry.area, url: entry.url,
    name: entry.name, label: shortLabel(entry.name), photo: entry.photo, rating: entry.rating ?? null,
    place: entry.cuisine, line: entry.comment, km: entry.km,
    facts: [entry.rating ? `食べログ ${entry.rating.toFixed(2)}` : '', entry.address].filter(Boolean)
  };
}

function saveCustom() {
  saveJSON(CUSTOM_KEY, state.custom);
}

function linkStatus(message, isError = false) {
  const status = $('[data-link-status]');
  status.textContent = message;
  status.classList.toggle('is-error', isError);
  clearTimeout(linkStatus.timer);
  if (message) linkStatus.timer = setTimeout(() => { status.textContent = ''; }, 4200);
}

// The spot just above the link bar, at the right edge.
function birthPoint(radius) {
  const { width } = viewport();
  const bar = $('.link-bar').getBoundingClientRect();
  return { x: width - radius - 10, y: bar.top - radius - 10 };
}

async function createFromLink(raw) {
  const url = raw.trim();
  const match = url.match(TABELOG_URL);
  if (!match) { linkStatus('食べログのお店のページのURLを貼ってね', true); return; }
  const id = `tabelog-${match[1]}`;
  if (state.items.has(id)) {
    const item = state.items.get(id);
    linkStatus(`${item.name}はもうオーナメントになっているよ`);
    if (state.step !== item.scene) setStep(item.scene);
    return;
  }
  const form = $('[data-link-form]');
  form.classList.add('is-busy');
  linkStatus('食べログから読み込み中…');
  const forming = node('span', 'forming');
  const start = birthPoint(34);
  forming.style.left = `${start.x}px`;
  forming.style.top = `${start.y}px`;
  $('[data-bubbles]').append(forming);
  try {
    const response = await fetch(new URL(`api/tabelog?url=${encodeURIComponent(url)}`, BASE), { cache: 'no-store' });
    const data = await response.json().catch(() => null);
    if (!data?.ok) throw new Error(data?.error ?? (response.status === 404 ? 'この環境ではまだ食べログを読めません' : 'お店の情報を読めませんでした'));
    const store = data.store;
    const near = nearestArea(store.lat, store.lng);
    const entry = {
      id, url: store.url, name: store.name, photo: store.photo, rating: store.rating, cuisine: store.cuisine,
      comment: store.comment, address: store.address, area: near.area, km: near.km,
      scene: CAFE_WORDS.test(store.cuisine) ? 'cafe' : 'dinner'
    };
    state.custom.push(entry);
    saveCustom();
    if (state.step !== entry.scene) switchStep(entry.scene);
    const item = customItem(entry);
    state.items.set(id, item);
    renderTree();
    const size = bubbleSize(item, baseSize(10));
    const at = birthPoint(size / 2 + 10);
    forming.remove();
    pop(at.x, at.y, '#ffffff', 8);
    addItemBubble(item, { size, at, scale: .5, vx: -3.4, vy: -4.4 });
    $('[data-link-input]').value = '';
    const area = state.areaById.get(item.area);
    linkStatus(`${item.name}が生まれたよ（${area.name}・${sceneOf(item.scene).label}）`);
    announce(`${item.name}のオーナメントを${area.name}の${sceneOf(item.scene).label}候補に追加しました`);
  } catch (error) {
    const rect = forming.getBoundingClientRect();
    forming.remove();
    pop(rect.left + rect.width / 2, rect.top + rect.height / 2, '#ff8282', 8);
    linkStatus(error.message, true);
  } finally {
    form.classList.remove('is-busy');
  }
}

function removeCustom(item) {
  state.custom = state.custom.filter(entry => entry.id !== item.id);
  saveCustom();
  if (state.picks[item.scene] === item.id) { state.picks[item.scene] = null; }
  state.items.delete(item.id);
  state.bubbles.filter(bubble => bubble.item === item).forEach(bubble => {
    pop(bubble.x, bubble.y, state.areaById.get(item.area).color, 10);
    removeBubble(bubble);
  });
  renderTree();
  announce(`${item.name}のオーナメントを消しました`);
}

function moveCustom(item) {
  const entry = state.custom.find(candidate => candidate.id === item.id);
  if (!entry) return;
  if (state.picks[item.scene] === item.id) { state.picks[item.scene] = null; }
  entry.scene = item.scene = item.scene === 'cafe' ? 'dinner' : 'cafe';
  saveCustom();
  switchStep(item.scene);
  renderTree();
  announce(`${item.name}を${sceneOf(item.scene).label}候補に移しました`);
}

// ---- Detail sheet --------------------------------------------------------------------------------

function sheetButton(label, onClick, className = 'secondary') {
  const button = node('button', className, label);
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

function openSheet(item) {
  const dialog = $('#sheet');
  const area = state.areaById.get(item.area);
  dialog.style.setProperty('--area', area.color);
  const photo = $('[data-sheet-photo]', dialog);
  photo.hidden = !item.photo;
  photo.referrerPolicy = 'no-referrer';
  photo.src = item.photo;
  const time = area.times[item.scene];
  $('[data-sheet-meta]', dialog).textContent = `${area.name} · ${sceneOf(item.scene).label}${time != null ? ` · ${clock(time)}ごろ` : ''}`;
  $('[data-sheet-title]', dialog).textContent = item.name;
  $('[data-sheet-place]', dialog).textContent = item.place;
  $('[data-sheet-line]', dialog).textContent = item.line;
  $('[data-sheet-quote]', dialog).hidden = !(item.custom && item.line);
  const facts = [...item.facts];
  if (item.custom && item.km > 3) facts.push(`${area.name}から約${Math.round(item.km)}km離れたお店`);
  $('[data-sheet-facts]', dialog).replaceChildren(...facts.map(fact => node('li', '', fact)));

  const close = then => () => { dialog.close(); then(); };
  const buttons = [];
  if (AUTO_SCENES.includes(item.scene)) {
    if (item.area !== state.area) buttons.push(sheetButton(`${area.name}で過ごす`, close(() => chooseArea(item.area)), 'primary'));
  } else if (state.picks[item.scene] === item.id) {
    buttons.push(sheetButton('ツリーから外す', close(() => unpick(item.scene)), 'primary'));
  } else {
    buttons.push(sheetButton('ツリーにかける', close(() => {
      if (state.step !== item.scene) setStep(item.scene);
      placeItem(item, state.bubbles.find(bubble => bubble.item === item && !bubble.leaving));
    }), 'primary'));
  }
  const link = node('a', 'secondary', item.custom ? '食べログで見る' : '元のページでくわしく');
  link.href = item.custom ? item.url : new URL(`index.html#${area.id}`, BASE).href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  buttons.push(link);
  if (item.custom) {
    buttons.push(sheetButton(item.scene === 'cafe' ? 'ディナー候補に移す' : 'カフェ候補に移す', close(() => moveCustom(item))));
    buttons.push(sheetButton('このオーナメントを消す', close(() => removeCustom(item))));
  }
  $('[data-sheet-actions]', dialog).replaceChildren(...buttons);
  dialog.showModal();
}

// ---- Confirming and the two axes -----------------------------------------------------------------

// Stores are sent as snapshots so the other person can see them, even ones added on this device.
function snapshotOf(item) {
  const photo = item.photo?.startsWith(BASE.href) ? item.photo.slice(BASE.href.length) : item.photo ?? '';
  return { id: item.id, name: item.name, area: item.area, photo, ...(item.custom ? { url: item.url } : {}) };
}
function planSnapshot() {
  const cafe = pickOf('cafe');
  const dinner = pickOf('dinner');
  return state.area && cafe && dinner ? { area: state.area, cafe: snapshotOf(cafe), dinner: snapshotOf(dinner) } : null;
}
function itemFromSnapshot(snapshot, scene) {
  if (!snapshot || !state.areaById.has(snapshot.area)) return null;
  const known = state.items.get(snapshot.id);
  if (known && known.scene === scene) return known;
  const photo = snapshot.photo ? new URL(snapshot.photo, BASE).href : '';
  return { ...snapshot, scene, photo, label: shortLabel(snapshot.name), facts: [] };
}

async function fetchPlans() {
  try {
    const response = await fetch(new URL('api/day-plans', BASE), { cache: 'no-store' });
    const data = await response.json();
    if (!data?.ok) throw new Error('No plans API');
    state.plans = { reindeer: data.plans.reindeer ?? null, snowman: data.plans.snowman ?? null };
    state.online = true;
  } catch {
    // Without the API (static hosting), only this device's own confirmed plan is shown.
    state.online = false;
    const local = loadJSON(LOCAL_PLANS_KEY, {});
    state.plans = { reindeer: local.reindeer ?? null, snowman: local.snowman ?? null };
  }
}

async function savePlan(entry) {
  try {
    const response = await fetch(new URL('api/day-plans', BASE), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: state.role, ...entry })
    });
    const data = await response.json();
    if (!data?.ok) throw new Error(data?.error ?? 'save failed');
    state.plans = data.plans;
    state.online = true;
  } catch {
    state.online = false;
    const local = loadJSON(LOCAL_PLANS_KEY, {});
    local[state.role] = entry;
    saveJSON(LOCAL_PLANS_KEY, local);
    state.plans = { ...state.plans, [state.role]: entry };
  }
}

function chooseRole() {
  const dialog = $('#role');
  const choices = $('[data-role-choices]', dialog);
  choices.replaceChildren(...ROLE_KEYS.map(role => {
    const button = node('button', 'role-choice');
    button.value = role;
    const face = node('span', 'role-face');
    face.append(image(new URL(ROLES[role].image, BASE).href));
    const taken = state.plans[role]?.name || (state.plans[role]?.plan ? '確定済み' : '');
    button.append(face, node('strong', '', ROLES[role].label));
    if (taken) button.append(node('small', '', `${taken}が使用中`));
    return button;
  }));
  const name = $('[data-role-name]', dialog);
  name.value = '';
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise(resolve => dialog.addEventListener('close', () => {
    const role = ROLE_KEYS.includes(dialog.returnValue) ? dialog.returnValue : null;
    resolve(role ? { role, name: name.value.trim().slice(0, 12) } : null);
  }, { once: true }));
}

async function confirmPlan() {
  const plan = planSnapshot();
  if (!plan) return;
  let name = state.role ? state.plans[state.role]?.name ?? '' : '';
  if (!state.role) {
    await fetchPlans();
    const choice = await chooseRole();
    if (!choice) return;
    state.role = choice.role;
    name = choice.name;
    localStorage.setItem(ROLE_KEY, state.role);
  }
  const finish = $('[data-finish]');
  finish.disabled = true;
  await savePlan({ name, plan });
  finish.disabled = false;
  renderTree();
  openAxes();
  announce('確定しました。ふたりの軸を表示します');
}

function openAxes() {
  renderAxes();
  $('[data-axes]').hidden = false;
  document.body.classList.add('is-axes');
  $('[data-axes-back]').focus();
}

function closeAxes() {
  $('[data-axes]').hidden = true;
  document.body.classList.remove('is-axes');
  renderTree();
}

const PX_PER_MIN = 2.2;
const MIN_GAP = 92;
const LABEL_WIDTH = 92;

function renderAxes() {
  const roles = state.role ? [state.role, otherRole(state.role)] : ROLE_KEYS;
  const rows = roles.map(role => {
    const entry = state.plans[role];
    const plan = entry?.plan;
    const stops = plan ? stopsFor(plan.area, itemFromSnapshot(plan.cafe, 'cafe'), itemFromSnapshot(plan.dinner, 'dinner')) : null;
    const area = plan ? state.areaById.get(plan.area) : null;
    const computed = stops ? computePlan(stops) : [];
    const meeting = area?.meeting?.time != null && computed[0]?.scene === 'skate'
      ? { scene: 'meeting', start: area.meeting.time, item: { name: area.meeting.name, area: area.id }, area, travel: 0 } : null;
    return { role, entry, area, stops: meeting ? [meeting, ...computed] : computed };
  });
  const times = rows.flatMap(row => row.stops.map(stop => stop.start));
  const from = Math.floor(((times.length ? Math.min(...times) : 14 * 60) - 20) / 60) * 60;
  const to = Math.ceil(((times.length ? Math.max(...times) : 20 * 60) + 90) / 60) * 60;
  const span = (to - from) * PX_PER_MIN;
  const x = minutes => (minutes - from) * PX_PER_MIN;

  const track = $('[data-axes-track]');
  track.replaceChildren();
  track.style.width = `${LABEL_WIDTH + span}px`;
  track.style.setProperty('--label', `${LABEL_WIDTH}px`);
  const ticks = node('div', 'axes-ticks');
  ticks.style.setProperty('--rows', `${rows.length * 9.6}rem`);
  for (let minutes = from; minutes <= to; minutes += 60) {
    const tick = node('span', 'tick', clock(minutes));
    tick.style.left = `${x(minutes)}px`;
    ticks.append(tick);
  }
  track.append(ticks);

  // Same store, same scene, on both axes: mark it on both.
  const ids = rows.map(row => new Map(row.stops.filter(stop => stop.scene !== 'meeting').map(stop => [stop.scene, stop.item.id])));
  const matches = new Set(SCENE_KEYS.filter(scene => ids[0].get(scene) && ids[0].get(scene) === ids[1]?.get(scene)));
  const positions = [];

  rows.forEach((row, rowIndex) => {
    const element = node('div', 'axis-row');
    element.style.setProperty('--row', ROLES[row.role].color);
    const label = node('div', 'axis-label');
    const face = node('span', 'axis-avatar');
    face.append(image(new URL(ROLES[row.role].image, BASE).href));
    const who = node('span', 'axis-who', row.entry?.name || ROLES[row.role].label);
    if (row.role === state.role) who.append(node('small', '', 'あなた'));
    label.append(face, who);
    if (row.area) {
      const chip = node('span', 'axis-area', row.area.name);
      chip.style.setProperty('--area', row.area.color);
      label.append(chip);
    }
    const lane = node('div', 'axis-lane');
    lane.style.width = `${span}px`;
    if (!row.stops.length) {
      lane.append(node('p', 'axis-empty', state.online || row.role === state.role
        ? 'まだツリーを飾っていないよ' : 'まだ届いていないよ（相手の選択はサーバーにつながると見られます）'));
    }
    let lastX = -Infinity;
    const placed = new Map();
    row.stops.forEach(stop => {
      // Keep the time scale, but never let two ornaments overlap.
      const left = Math.max(x(stop.start), lastX + MIN_GAP);
      if (stop.travel > 0) {
        const move = node('span', `axis-move${stop.late > LATE_MARGIN ? ' is-late' : ''}`, stop.late > LATE_MARGIN ? `約${stop.late}分遅れ` : `移動 約${stop.travel}分`);
        move.style.left = `${(lastX + left) / 2}px`;
        lane.append(move);
      }
      lastX = left;
      const item = node('div', `axis-stop${matches.has(stop.scene) ? ' is-match' : ''}`);
      item.style.left = `${left}px`;
      item.style.setProperty('--area', stop.area.color);
      const ball = node('span', 'axis-ball');
      if (stop.scene === 'meeting' || !stop.item.photo) ball.innerHTML = svgIcon(stop.scene === 'meeting' ? 'area' : stop.scene);
      else ball.append(image(stop.item.photo));
      item.append(node('span', 'axis-time', clock(stop.start)), ball, node('span', 'axis-name', stop.item.name),
        node('span', 'axis-kind', stop.scene === 'meeting' ? '集合' : sceneOf(stop.scene).label));
      lane.append(item);
      placed.set(stop.scene, left);
    });
    positions[rowIndex] = placed;
    element.append(label, lane);
    track.append(element);
  });

  // A dotted thread between the two ornaments of each matching store.
  if (matches.size && rows.length === 2) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('axis-links');
    const rowElements = track.querySelectorAll('.axis-row');
    const top = rowElements[0].offsetTop + 70;
    const bottom = rowElements[1].offsetTop + 30;
    matches.forEach(scene => {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const a = LABEL_WIDTH + positions[0].get(scene);
      const b = LABEL_WIDTH + positions[1].get(scene);
      path.setAttribute('d', `M${a} ${top}C${a} ${(top + bottom) / 2} ${b} ${(top + bottom) / 2} ${b} ${bottom}`);
      svg.append(path);
    });
    track.append(svg);
  }

  const both = rows.every(row => row.stops.length);
  $('[data-axes-note]').innerHTML = both
    ? (matches.size ? `おそろいが<strong>${matches.size}つ</strong>。♥の玉がふたりとも選んだもの` : 'ふたりの選んだ一日を見くらべてみて')
    : '相手が確定すると、もう一本の軸に並びます';
}

function resetAll() {
  state.area = null;
  state.picks = { cafe: null, dinner: null };
  switchStep('area');
  renderTree();
  announce('最初からやり直します');
}

// ---- Start ---------------------------------------------------------------------------------------

async function start() {
  try {
    await loadAreas();
  } catch (error) {
    $('[data-hint]').textContent = '本文を読み込めませんでした。プレビュー用のサーバーから開いてください。';
    console.error(error);
    return;
  }
  buildTree();
  state.step = STEPS.find(entry => !stepDone(entry.key))?.key ?? 'area';
  renderTree();
  measureObstacles();
  spawnStep();
  renderTree();
  requestAnimationFrame(step);
  fetchPlans().then(renderTree);

  $('[data-reset]').addEventListener('click', resetAll);
  $('[data-finish]').addEventListener('click', confirmPlan);
  $('[data-open-axes]').addEventListener('click', () => fetchPlans().then(openAxes));
  $('[data-axes-back]').addEventListener('click', closeAxes);
  $('[data-axes-refresh]').addEventListener('click', () => fetchPlans().then(renderAxes));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !$('[data-axes]').hidden && !document.querySelector('dialog[open]')) closeAxes();
  });
  $('[data-role-name]').addEventListener('keydown', event => { if (event.key === 'Enter') event.preventDefault(); });
  $('#sheet').addEventListener('click', event => { if (event.target === event.currentTarget) event.currentTarget.close(); });

  const form = $('[data-link-form]');
  const input = $('[data-link-input]');
  form.addEventListener('submit', event => { event.preventDefault(); if (!form.classList.contains('is-busy')) createFromLink(input.value); });
  // Pasting a link is enough: in the field, or anywhere on the page outside a text field.
  input.addEventListener('paste', () => setTimeout(() => { if (TABELOG_URL.test(input.value.trim())) form.requestSubmit(); }));
  document.addEventListener('paste', event => {
    if (event.target.closest?.('input, textarea')) return;
    const pasted = event.clipboardData?.getData('text') ?? '';
    const found = pasted.match(/https:\/\/(?:s\.)?tabelog\.com\/\S+/);
    if (found) { input.value = found[0]; form.requestSubmit(); }
  });
  window.addEventListener('resize', () => requestAnimationFrame(() => {
    measureObstacles();
    if (!$('[data-axes]').hidden) renderAxes();
  }));
}

start();
