// Prototype: hang an area on the tree's star and cafe / dinner ornaments on its hooks,
// then confirm to see both people's choices side by side on one time line running down the page.
// Reads the published area fragments; it never writes to them or to the shared schedule.
import { WALK_MAPS } from '../js/walk-map/walk-maps.js';
import { buildSkylines, showSkyline } from './day-skyline.js';
import { blowBlizzard } from './day-blizzard.js';

const BASE = new URL('../', location.href);
const CUSTOM_KEY = 'christmas2026-day-builder-custom-v1';
// The most ornaments one step shows; a Tabelog link past it is refused.
const MAX_ORNAMENTS = 10;
// The field for making an ornament from a Tabelog link. Off for now: the stores listed on the area
// pages (day-stores.json) are the candidates. Set to true to bring the field back.
const LINK_FIELD = false;
// Which of the two people this device is. (The key changed when the question became the person's
// name: a device that only chose a character is asked again.)
const ROLE_KEY = 'christmas2026-day-builder-person';
// The person's reset count when this device learned who it is: a higher one on the server means
// they were started over (by the other person), and the device asks again.
const RESET_KEY = 'christmas2026-day-builder-person-reset';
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
  { key: 'area', label: 'エリア', hint: 'てっぺんの<strong>星</strong>に、過ごしたいエリアを飾ってね' },
  { key: 'cafe', label: 'カフェ', hint: '<strong>カフェ</strong>のオーナメントをツリーにかけてね' },
  { key: 'dinner', label: 'ディナー', hint: '最後に<strong>ディナー</strong>をかけてね' }
];
const AUTO_SCENES = ['skate', 'lights'];
// The two people. The keys are kept from when each was one fixed character (saved plans use them);
// each person now chooses any character once, and not the other person's.
const PEOPLE = {
  // call: how the greeting calls them. startsOver: may start the other person over (the axes screen).
  // stocking: their knitted stocking in "どっちがあなた？": its body, heel and toe, the Fair Isle
  // band's ground, stars and zigzags, the name's thread and the lights that drift out when tapped.
  reindeer: { name: 'たくや', call: 'たくやくん', startsOver: true,
    stocking: { base: '#ffc99a', patch: '#ffdf8a', band: '#fff6e6', motif: '#ef8a4c', zig: '#f2bf4a', ink: '#8a4a1c', spark: '#f6b26b' } },
  snowman: { name: 'あかり', call: 'あかりちゃん',
    stocking: { base: '#a9d6f2', patch: '#f7b6cf', band: '#fdf6f9', motif: '#e27fa8', zig: '#6fa8d8', ink: '#5d4a8c', spark: '#f29bbd' } }
};
const ROLE_KEYS = Object.keys(PEOPLE);
const AVATARS = {
  reindeer: { label: 'トナカイ', color: '#f29bb5' },
  snowman: { label: 'ゆきだるま', color: '#8fc2f4' },
  elf: { label: 'エルフ', color: '#9fd88f' },
  gingerbread: { label: 'ジンジャーマン', color: '#f4c46b' },
  polarbear: { label: 'シロクマ', color: '#c3a6f2' },
  tree: { label: 'ツリー', color: '#8fd8c4' }
};
const AVATAR_KEYS = Object.keys(AVATARS);
const NO_AVATAR_COLOR = '#9a9cc0';
const ICONS = {
  area: '<path d="M12 21s-6.5-5.6-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21Z"/><circle cx="12" cy="10.5" r="2.3"/>',
  skate: '<path d="M6 3.5h4.5v6l6.2 2.2a2.6 2.6 0 0 1 1.8 2.5V16H6Z"/><path d="M3.5 19.5h14.8a2.6 2.6 0 0 0 2.2-1.2"/><path d="M8.5 16v3.5M15.5 16v3.5"/>',
  cafe: '<path d="M4.5 9.5h12v3.5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5Z"/><path d="M16.5 11h1.3a2.4 2.4 0 0 1 0 4.8h-1.9"/><path d="M8.5 3.5c-.8 1 .8 1.8 0 3M12.5 3.5c-.8 1 .8 1.8 0 3"/>',
  lights: '<path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z"/><path d="m18.5 15 .7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7Z"/>',
  dinner: '<path d="M7.5 3.5h9l-.6 5a3.9 3.9 0 0 1-7.8 0Z"/><path d="M12 12.5v7M8.5 20h7"/>'
};
const AREA_COLORS = ['#f4c46b', '#f29bb5', '#8fd8c4', '#8fc2f4', '#c3a6f2'];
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
  custom: [],
  role: ROLE_KEYS.includes(localStorage.getItem(ROLE_KEY)) ? localStorage.getItem(ROLE_KEY) : null,
  plans: { reindeer: null, snowman: null }, online: false,
  step: 'area', bubbles: [], pending: null, drag: null, suppressClickUntil: 0, advanceTimer: 0,
  obstacles: [], blockers: [], layout: '',
  // Ids of the area pages' listed stores the server has already received (see seedListedStores).
  seeded: [],
  // The area pages' listed stores (day-stores.json), and their chosen photos by store id.
  listed: [], listedPhotos: new Map()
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
// A person's character, kept with them on the server: null until they choose one (a plan saved
// before characters could be chosen has none, and its person is asked).
function avatarOf(role) {
  const avatar = state.plans[role]?.avatar;
  return AVATAR_KEYS.includes(avatar) ? avatar : null;
}
const avatarImage = avatar => image(new URL(`media/characters/${avatar}.svg`, BASE).href);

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

  // Cafes and dinners are chosen from the stores added from Tabelog links (shared by both people);
  // the page gives only their times.
  area.times.cafe = timeOf(doc.querySelector('.cafe-section > header time'));

  // The lights stop is one time slot, even when it visits more than one event.
  const lights = doc.querySelector('[data-stage="lights"]');
  if (lights) {
    const heading = lights.querySelector(':scope > header h2');
    const galleries = [...lights.querySelectorAll('section.light-gallery')];
    area.times.lights = timeOf(lights.querySelector(':scope > header time'));
    area.photo = photoOf(galleries[0]?.querySelector('.gallery-track img'));
    area.lightPhotos = galleries.flatMap(gallery => [...gallery.querySelectorAll('.gallery-track img')].map(img => ({
      src: photoOf(img), alt: img.getAttribute('alt') ?? '', event: text(gallery.querySelector('h3'))
    })));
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
    const row = { scene, item, area, planned, travel, late: 0, start: planned, end: planned };
    if (scene === 'skate') {
      row.end = area.skateEnd;
    } else if (scene === 'dinner') {
      if (previous) {
        const leaveBy = planned - travel;
        if (previous.end > leaveBy && previous.scene !== 'skate') {
          const shortened = Math.max(previous.start + MIN_STAY, leaveBy);
          if (shortened < previous.end) previous.end = shortened;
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
  const star = $('[data-star]');
  star.addEventListener('pointerdown', event => onStarDown(event));
  star.addEventListener('click', () => {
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
  // The town behind the tree follows the star: the chosen area's, or Tokyo.
  showSkyline($('[data-skyline]'), state.area);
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
    const shown = ball.dataset.item ?? '';
    if (item && shown !== item.id) {
      if (item.photo) ball.replaceChildren(image(item.photo)); else ball.innerHTML = svgIcon(scene);
      ball.dataset.item = item.id;
    } else if (!item && shown) {
      ball.innerHTML = svgIcon(scene);
      ball.dataset.item = '';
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
  // Only a problem is worth a line under the tree: a plan that fits says nothing.
  if (late) {
    status.textContent = `ディナーに約${late.late}分遅れそう`;
    status.classList.add('is-late');
  }
  // A step with nothing to choose yet asks for a Tabelog link first.
  const empty = (state.step === 'cafe' || state.step === 'dinner') && !state.picks[state.step] && !sceneItems(state.step).length;
  const hint = !empty ? stepOf(state.step).hint
    : LINK_FIELD ? `食べログのURLを貼って<strong>${stepOf(state.step).label}</strong>をつくろう`
    : `このエリアの<strong>${stepOf(state.step).label}</strong>候補はまだないよ`;
  $('[data-hint]').innerHTML = done ? 'ぜんぶ飾れた！ <strong>確定</strong>すると、ふたりの軸が見られるよ' : hint;
  const finish = $('[data-finish]');
  const mine = state.role ? state.plans[state.role]?.plan : null;
  $('[data-finish-bar]').hidden = !done;
  $('.stage').classList.toggle('has-finish', done);
  // No link field on the area step, but its messages still show (a store from the shortcut can
  // arrive on any step).
  $('[data-link-form]').classList.toggle('is-off', state.step === 'area');
  $('[data-finish-label]', finish).textContent = mine && JSON.stringify(mine) !== JSON.stringify(planSnapshot()) ? '確定し直す' : '確定';
  $('[data-open-axes]').hidden = !ROLE_KEYS.some(role => state.plans[role]?.plan);
  requestAnimationFrame(measureObstacles);
}

const targetCenter = element => {
  const shape = element.querySelector('.ornament-ball, .star-icon') ?? element;
  const rect = shape.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
};

// ---- Bubble placement ----------------------------------------------------------------------------

// Bubbles do not drift: each has a home spot around the tree and stays there, swaying in CSS.
// The tree is a triangle: three stacked boxes stand for it when sizing bubbles by the free space.
function measureObstacles() {
  // The dinner ornament's time and name hang below the tree: the warning under the tree ("ディナー
  // に約N分遅れそう") starts beneath them instead of running through them.
  const status = $('[data-status]');
  status.style.marginTop = '';
  const hang = slots.get('dinner')?.getBoundingClientRect().bottom - $('[data-tree]').getBoundingClientRect().bottom;
  if (hang > 0) status.style.marginTop = `${Math.ceil(hang)}px`;
  const pad = 8;
  const box = rect => ({ left: rect.left - pad, top: rect.top - pad, right: rect.right + pad, bottom: rect.bottom + pad });
  const rects = ['.top', '.link-bar', '.status', '[data-finish-bar]:not([hidden])']
    .map(selector => document.querySelector(selector))
    .filter(element => element && element.offsetParent !== null)
    .map(element => box(element.getBoundingClientRect()));
  const tree = $('[data-tree]').getBoundingClientRect();
  state.blockers = rects.slice();
  [[-.08, .3, .34], [.3, .62, .16], [.62, 1.02, 0]].forEach(([top, bottom, inset]) => rects.push(box({
    left: tree.left + tree.width * inset, right: tree.right - tree.width * inset,
    top: tree.top + tree.height * top, bottom: tree.top + tree.height * bottom
  })));
  state.obstacles = rects;
  // When the layout moves (a resize, the confirm button appearing), the homes move with it.
  const { width, height } = viewport();
  const layout = [width, height, ...rects.flatMap(rect => [rect.left, rect.top, rect.right, rect.bottom])].map(Math.round).join();
  if (layout !== state.layout) {
    state.layout = layout;
    relayout();
  }
}

// The tips of the tree's tiers, in the units of its SVG (viewBox 300 × 360).
const TREE_TIPS = [[38, 322], [68, 232], [94, 142], [150, 40], [206, 142], [232, 232], [262, 322]];

// The outline to hang bubbles around: the top of the convex hull of the tiers' tips and the star,
// closed by straight drops from the bottom tips to the bottom of the screen. Screen coordinates.
function treeOutline() {
  const tree = $('[data-tree]').getBoundingClientRect();
  const star = $('[data-star]').getBoundingClientRect();
  const points = [
    ...TREE_TIPS.map(([x, y]) => [tree.left + x / 300 * tree.width, tree.top + y / 360 * tree.height]),
    [star.left, star.top], [star.right, star.top], [star.left, star.bottom], [star.right, star.bottom]
  ].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const hull = [];
  for (const point of points) {
    while (hull.length >= 2 && cross(hull[hull.length - 2], hull[hull.length - 1], point) <= 0) hull.pop();
    hull.push(point);
  }
  const { height } = viewport();
  return [[hull[0][0], height], ...hull, [hull[hull.length - 1][0], height]];
}

// Points along the outline pushed out by distance, from the bottom left over the top to the
// bottom right, a few pixels apart, each with its length along the curve.
function offsetCurve(outline, distance) {
  const curve = [];
  const add = (x, y) => {
    const last = curve[curve.length - 1];
    curve.push({ x, y, s: last ? last.s + Math.hypot(x - last.x, y - last.y) : 0 });
  };
  const normals = outline.slice(1).map((point, i) => {
    const dx = point[0] - outline[i][0];
    const dy = point[1] - outline[i][1];
    const length = Math.hypot(dx, dy) || 1;
    return [dy / length, -dx / length];
  });
  const step = 4;
  normals.forEach(([nx, ny], i) => {
    const [ax, ay] = outline[i];
    const [bx, by] = outline[i + 1];
    const count = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let k = 0; k <= count; k++) add(ax + (bx - ax) * k / count + nx * distance, ay + (by - ay) * k / count + ny * distance);
    const next = normals[i + 1];
    if (!next) return;
    const from = Math.atan2(ny, nx);
    let turn = Math.atan2(next[1], next[0]) - from;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    const arcCount = Math.ceil(Math.abs(turn) * distance / step);
    for (let k = 1; k < arcCount; k++) {
      const angle = from + turn * k / arcCount;
      add(bx + Math.cos(angle) * distance, by + Math.sin(angle) * distance);
    }
  });
  return curve;
}

function pointAt(curve, s) {
  let low = 0;
  let high = curve.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (curve[mid].s < s) low = mid + 1; else high = mid;
  }
  return curve[low];
}

// The home for a bubble of this radius: the first free spot on rings around the tree, the nearest
// ring first, from the top centre outward to the left and right in turn.
function findHome(radius, self = null) {
  const { width, height } = viewport();
  const gap = 8;
  const others = state.bubbles.filter(b => b !== self && !b.leaving && b.home);
  const outline = treeOutline();
  const spacing = radius * 2 + gap;
  for (let ring = 0; ring < 6; ring++) {
    // Outer rings sit closer and half a step along, like stacked balls.
    const curve = offsetCurve(outline, radius + gap + ring * spacing * .87);
    const total = curve[curve.length - 1].s;
    const shift = ring % 2 ? .5 : 0;
    for (let k = 0; (k + shift) * spacing <= total / 2; k++) {
      for (const side of k || shift ? [-1, 1] : [0]) {
        const { x, y } = pointAt(curve, total / 2 + side * (k + shift) * spacing);
        if (x < radius || x > width - radius || y < radius || y > height - radius) continue;
        if (state.blockers.some(rect => circleHitsRect(x, y, radius, rect))) continue;
        if (others.some(b => Math.hypot(b.home.x - x, b.home.y - y) < b.radius + radius + gap / 2)) continue;
        return { x, y };
      }
    }
  }
  return freePoint(radius, self);
}

// The band between the hint and the star, where the step's ornaments hang in rows.
function ornamentBand() {
  const { width } = viewport();
  return {
    left: 6, right: width - 6,
    top: $('.top').getBoundingClientRect().bottom + 4,
    bottom: $('[data-star]').getBoundingClientRect().top - 2
  };
}

// An ornament with a ball of size s needs about s + 22px across (its name) and 1.25 s + 20px
// down (its loop above, its name below). The rows and columns that give the largest balls.
function ornamentGrid(count, band) {
  const width = band.right - band.left;
  const height = band.bottom - band.top;
  let best = null;
  for (let rows = 1; rows <= count; rows++) {
    const cols = Math.ceil(count / rows);
    const size = Math.min(width / cols - 22, (height / rows - 20) / 1.25);
    if (!best || size > best.size) best = { rows, cols, size };
  }
  return best;
}

// Stores nearer the chosen area hang a little larger.
function sizeFactor(bubble) {
  const item = bubble.item;
  if (!item) return 1;
  const near = anchorArea();
  const minutes = near ? travelMinutes(near, item.area) : 0;
  return minutes === 0 ? 1 : minutes <= 30 ? .93 : .84;
}

function setSize(bubble, size) {
  bubble.size = Math.round(size);
  // The loop above and the name below make an ornament a little taller than its ball.
  bubble.radius = bubble.size * .55 + (bubble.labelled ? 10 : 4);
  bubble.element.style.setProperty('--size', `${bubble.size}px`);
}

// Every ornament takes its place again, in the order they came: rows between the hint and the
// star, centred, sized so all of them fit (up to MAX_ORNAMENTS on a phone). On a screen too short
// for that band they hang on rings around the tree instead.
function relayout() {
  const active = state.bubbles.filter(b => !b.leaving);
  if (!active.length) return;
  const band = ornamentBand();
  const grid = ornamentGrid(active.length, band);
  const largest = viewport().width < 600 ? 62 : 84;
  if (grid.size >= 38) {
    const size = Math.min(largest, grid.size);
    const tall = size * 1.25 + 20;
    const rowHeight = Math.min((band.bottom - band.top) / grid.rows, tall + 14);
    const colWidth = Math.min((band.right - band.left) / grid.cols, size + 44);
    const top = band.top + (band.bottom - band.top - rowHeight * grid.rows) / 2;
    const middle = (band.left + band.right) / 2;
    active.forEach((b, i) => {
      const row = Math.floor(i / grid.cols);
      const inRow = Math.min(grid.cols, active.length - row * grid.cols);
      setSize(b, size * sizeFactor(b));
      b.home = {
        x: middle + (i % grid.cols - (inRow - 1) / 2) * colWidth,
        y: top + row * rowHeight + (rowHeight - tall) / 2 + size * .7
      };
    });
  } else {
    const size = baseSize(active.length);
    active.forEach(b => { setSize(b, size * sizeFactor(b)); b.home = null; });
    active.forEach(b => { b.home = findHome(b.radius, b); });
  }
  // Ornaments not shown yet start in place; the rest glide there.
  active.forEach(b => {
    if (b.scale < .05 && !b.fly && !b.dragging) { b.x = b.home.x; b.y = b.home.y; render(b); }
  });
  wake();
}

function viewport() {
  return { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight };
}

function circleHitsRect(x, y, r, rect) {
  const nx = Math.max(rect.left, Math.min(x, rect.right));
  const ny = Math.max(rect.top, Math.min(y, rect.bottom));
  return (x - nx) ** 2 + (y - ny) ** 2 < r * r;
}

// When the rings are full (a very small screen): the roomiest spot clear of everything.
function freePoint(radius, self = null) {
  const { width, height } = viewport();
  const spots = [];
  for (let attempt = 0; attempt < 70; attempt++) {
    const x = radius + Math.random() * Math.max(1, width - radius * 2);
    const y = radius + Math.random() * Math.max(1, height - radius * 2);
    if (state.obstacles.some(rect => circleHitsRect(x, y, radius, rect))) continue;
    const room = state.bubbles.reduce((min, b) => b === self || b.leaving || !b.home ? min
      : Math.min(min, Math.hypot(b.home.x - x, b.home.y - y) - b.radius), 999);
    spots.push({ x, y, room });
  }
  if (!spots.length) return { x: width / 2, y: height - radius };
  const best = spots.reduce((top, spot) => spot.room > top.room ? spot : top);
  return { x: best.x, y: best.y };
}

function freeArea() {
  const { width, height } = viewport();
  const blocked = state.obstacles.reduce((sum, rect) => sum + Math.max(0, rect.right - rect.left) * Math.max(0, rect.bottom - rect.top), 0);
  return Math.max(width * height * .15, width * height - blocked);
}

// Size bubbles so the candidates fill about a third of the free space.
function baseSize(count) {
  const radius = Math.sqrt(freeArea() * .32 / (Math.max(1, count) * Math.PI)) - 10;
  return Math.max(46, Math.min(viewport().width < 600 ? 62 : 84, radius * 2));
}

// ---- Bubbles -------------------------------------------------------------------------------------

// kind: 'item' (a store to hang) or 'area' (for the star). relayout() sets its size and place.
function createBubble({ kind, item = null, area, photo, label, ariaLabel, badge, classes = '', ...options }) {
  const areaData = state.areaById.get(area);
  const element = node('button', `bubble ${classes}`.trim());
  element.type = 'button';
  element.style.setProperty('--area', areaData.color);
  element.style.setProperty('--delay', `${-Math.random() * 9}s`);
  element.style.setProperty('--sway', `${6 + Math.random() * 4}s`);
  element.setAttribute('aria-label', ariaLabel);
  const orb = node('span', 'bubble-orb');
  orb.append(node('span', 'bubble-hook'));
  if (photo) orb.append(image(photo));
  else if (item) orb.insertAdjacentHTML('beforeend', svgIcon(item.scene));
  element.append(orb);
  if (badge) element.append(node('span', 'bubble-count', badge));
  if (label) element.append(node('span', 'bubble-name', label));
  const at = options.at ?? { x: viewport().width / 2, y: 0 };
  const bubble = {
    kind, item, area, element, size: 0, radius: 0, labelled: Boolean(label), home: null, x: at.x, y: at.y,
    scale: options.scale ?? 0, targetScale: 1, wait: options.wait ?? 0,
    dragging: false, leaving: false, fly: null
  };
  element.addEventListener('pointerdown', event => onBubbleDown(event, bubble));
  element.addEventListener('click', () => {
    if (performance.now() < state.suppressClickUntil) return;
    // A tap shows the details; an area goes on the star by dragging it there (or from its sheet).
    if (kind === 'area') openAreaSheet(area);
    else openSheet(item);
  });
  $('[data-bubbles]').append(element);
  state.bubbles.push(bubble);
  relayout();
  render(bubble);
  wake();
  return bubble;
}

function addItemBubble(item, options = {}) {
  const area = state.areaById.get(item.area);
  return createBubble({
    kind: 'item', item, area: item.area,
    photo: item.photo, label: item.label, badge: item.custom && item.rating ? item.rating.toFixed(2) : '',
    ariaLabel: `${item.name}（${area.name}・${sceneOf(item.scene).label}）`,
    ...options
  });
}

function addAreaBubble(area, options = {}) {
  return createBubble({
    kind: 'area', area: area.id, photo: area.photo, label: area.name,
    classes: 'is-area', ariaLabel: `${area.name}で過ごす`, ...options
  });
}

// Candidates for a step: the chosen area's shared stores (listed on its page or added from a link).
function sceneItems(scene) {
  return [...state.items.values()].filter(item => item.custom && item.scene === scene && item.area === state.area
    && state.picks[scene] !== item.id);
}

// How many stores one area already has for a step (the limit is per area and step).
const storesAt = (area, scene) => state.custom.filter(entry => entry.area === area && entry.scene === scene).length;

function spawnStep() {
  if (state.step === 'area') {
    const areas = state.areas.filter(area => area.id !== state.area);
    areas.forEach((area, index) => addAreaBubble(area, { wait: index * 3 }));
    return;
  }
  const items = sceneItems(state.step);
  items.forEach((item, index) => addItemBubble(item, { wait: index * 2 }));
}

// Fly a bubble to a point, then run done. The timer finishes the move even when animation
// frames are paused (a background tab), so a choice is never left half made.
function flyTo(bubble, point, done, scale) {
  const fly = { x: point.x, y: point.y, done };
  bubble.dragging = true;
  if (scale != null) bubble.targetScale = scale;
  bubble.fly = fly;
  wake();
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
  wake();
}

function removeBubble(bubble) {
  bubble.element.remove();
  state.bubbles = state.bubbles.filter(entry => entry !== bubble);
  if (!bubble.leaving) relayout();
}

// Returns whether the bubble was moved: the style is written only when the place or size changed.
function render(bubble) {
  const half = bubble.size / 2;
  const transform = `translate3d(${bubble.x - half}px, ${bubble.y - half}px, 0) scale(${bubble.scale})`;
  if (transform === bubble.drawn) return false;
  bubble.drawn = transform;
  bubble.element.style.transform = transform;
  return true;
}

// Frames are asked for only while a bubble moves. A page left open with every ornament in place
// draws nothing, instead of rewriting each bubble on every frame of the screen (60-120 a second).
let frame = null;
let lastFrame = 0;
function wake() {
  if (frame !== null) return;
  lastFrame = performance.now();
  frame = requestAnimationFrame(step);
}

function step(now) {
  frame = null;
  const moving = tick(Math.min(2, Math.max(0, now - lastFrame) / 16.67));
  lastFrame = now;
  // A callback during the tick (a flight landing) may already have asked for the next frame.
  if (moving && frame === null) frame = requestAnimationFrame(step);
}

// Near enough is the end: the last fraction of a pixel snaps, so the glide comes to rest.
const approach = (value, target, ease, close) => Math.abs(target - value) < close ? target : value + (target - value) * ease;

// Bubbles grow in, shrink away, fly to the tree, and otherwise glide back to their home spot.
// Returns whether any bubble still needs another frame.
function tick(dt) {
  const still = reduceMotion.matches;
  const ease = Math.min(1, (still ? 1 : .14) * dt);
  let moving = false;
  for (const b of state.bubbles) {
    if (b.wait > 0) { b.wait -= dt; moving = true; continue; }
    b.scale = approach(b.scale, b.targetScale, ease, .001);
    if (b.fly) {
      b.x += (b.fly.x - b.x) * Math.min(1, .28 * dt);
      b.y += (b.fly.y - b.y) * Math.min(1, .28 * dt);
      if (Math.hypot(b.fly.x - b.x, b.fly.y - b.y) < 2) { const done = b.fly.done; b.fly = null; done(); }
    } else if (b.leaving) {
      if (b.scale < .04) removeBubble(b);
    } else if (!b.dragging && b.home) {
      b.x = approach(b.x, b.home.x, ease, .2);
      b.y = approach(b.y, b.home.y, ease, .2);
    }
    if (render(b) || b.fly || b.leaving || b.dragging) moving = true;
  }
  return moving;
}

// ---- Dragging ------------------------------------------------------------------------------------

function onBubbleDown(event, bubble) {
  if (event.button > 0 || bubble.leaving || bubble.fly) return;
  clearTimeout(state.advanceTimer);
  state.pending = { kind: 'bubble', bubble, id: event.pointerId, x: event.clientX, y: event.clientY, touch: event.pointerType !== 'mouse' };
}

// A filled star can be dragged off like an ornament: the area goes back among the candidates.
function onStarDown(event) {
  if (event.button > 0 || !state.area) return;
  clearTimeout(state.advanceTimer);
  state.pending = { kind: 'star', id: event.pointerId, x: event.clientX, y: event.clientY, touch: event.pointerType !== 'mouse' };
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
  } else if (pending.kind === 'star') {
    const area = state.areaById.get(state.area);
    // Switch first: the area step's ornaments are spawned while this area is still on the star.
    if (state.step !== 'area') switchStep('area');
    // The cafe and dinner belong to the area's day: with the star off, every ornament comes off
    // (skate and lights follow the star by themselves).
    const hung = SCENE_KEYS.filter(scene => state.picks[scene]);
    state.area = null;
    state.picks = { cafe: null, dinner: null };
    renderTree();
    hung.forEach(scene => {
      const at = targetCenter(slots.get(scene));
      pop(at.x, at.y, area.color, 8);
    });
    bubble = addAreaBubble(area, { at: { x: event.clientX, y: event.clientY }, scale: 1 });
    announce(hung.length ? `星から${area.name}を外しました。オーナメントもすべて外しました` : `星から${area.name}を外しました`);
  }
  state.drag = { bubble, id: pending.id, offsetY: pending.touch ? -46 : 0 };
  bubble.dragging = true;
  bubble.element.classList.add('is-dragging');
  targetOf(bubble)?.classList.add('is-target');
  $('[data-tree]').classList.add('is-dragging');
  if (bubble.kind === 'item') $('[data-trash]').hidden = false;
  moveDrag(event);
}

// While a store ornament is dragged, a bin covers the link bar: dropping it there takes it off.
function overTrash(bubble) {
  const bin = $('[data-trash]');
  if (bubble.kind !== 'item' || bin.hidden) return false;
  const rect = bin.getBoundingClientRect();
  return bubble.y > rect.top - 24 && bubble.x > rect.left - 24 && bubble.x < rect.right + 24;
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
  const { bubble } = drag;
  bubble.x = event.clientX;
  bubble.y = event.clientY + drag.offsetY;
  wake();
  const trash = overTrash(bubble);
  $('[data-trash]').classList.toggle('is-near', trash);
  const target = targetOf(bubble);
  target?.classList.toggle('is-near', !trash && nearTarget(bubble));
  const center = target && !trash ? targetCenter(target) : null;
  $('.guide path').setAttribute('d', center ? `M${bubble.x} ${bubble.y}L${center.x} ${center.y}` : '');
}

function clearDragMarks() {
  document.querySelectorAll('.is-target, .is-near').forEach(element => element.classList.remove('is-target', 'is-near'));
  $('[data-tree]').classList.remove('is-dragging');
  $('[data-trash]').hidden = true;
  $('.guide path').setAttribute('d', '');
}

function endDrag(cancelled) {
  const { bubble } = state.drag;
  state.drag = null;
  state.suppressClickUntil = performance.now() + 400;
  const trash = !cancelled && overTrash(bubble);
  const drop = !cancelled && !trash && nearTarget(bubble);
  clearDragMarks();
  bubble.element.classList.remove('is-dragging');
  wake();
  if (trash) {
    bubble.dragging = false;
    removeItem(bubble.item);
  } else if (drop && bubble.kind === 'area') {
    chooseArea(bubble.area, bubble);
  } else if (drop) {
    placeItem(bubble.item, bubble);
  } else {
    // Missed: it glides back to its home spot.
    bubble.dragging = false;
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
    // Cafes and dinners belong to an area: another area's ones come off the tree.
    for (const scene of ['cafe', 'dinner']) {
      if (state.picks[scene] && state.items.get(state.picks[scene])?.area !== areaId) state.picks[scene] = null;
    }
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
      addItemBubble(previous, { at: center, scale: .6 });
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
    addItemBubble(item, { at: from, scale: .6 });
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

// Tabelog's copy button gives the name, phone number and address on lines before the URL.
const TABELOG_IN_TEXT = /https?:\/\/(?:s\.)?tabelog\.com\/([a-z]+)\/(A\d{4})\/(A\d{6})\/(\d{6,10})/;
const PREFECTURE = /^(?:東京都|北海道|(?:京都|大阪)府|\S{2,3}県)/;
const PHONE = /^[0-9０-９()（）+\-－‐ー\s]{8,}$/;
const STATION_KM = 1;

// The store URL anywhere in the text, made canonical, and the name and address when the text
// has them on lines of their own.
function readLink(text) {
  const value = String(text ?? '');
  const match = value.match(TABELOG_IN_TEXT);
  if (!match) return null;
  const lines = value.slice(0, match.index).split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const address = lines.find(line => PREFECTURE.test(line)) ?? '';
  const name = lines.length > 1 ? lines.find(line => line !== address && !PHONE.test(line)) ?? '' : '';
  return {
    id: `tabelog-${match[4]}`, url: `https://tabelog.com/${match[1]}/${match[2]}/${match[3]}/${match[4]}/`,
    name, address: name ? address : ''
  };
}

// The stations each area is walked from: the station marks on its walk map.
function stationsOf(areaId) {
  const map = WALK_MAPS[areaId];
  return (map?.landmarks ?? []).filter(mark => mark.kind === 'station')
    .map(mark => ({ area: areaId, label: mark.label, at: typeof mark.at === 'string' ? map.places?.[mark.at]?.at : mark.at }))
    .filter(station => Array.isArray(station.at));
}

// The nearest station of any area, with its distance.
function nearestStation(lat, lng) {
  return state.areas.flatMap(area => stationsOf(area.id))
    .map(station => ({ ...station, km: distanceKm([lat, lng], station.at) }))
    .reduce((best, station) => !best || station.km < best.km ? station : best, null);
}

// The address search of the Geospatial Information Authority of Japan, for a pasted address when
// the store page cannot be read. Only the street part is sent: building names confuse it.
async function geocode(address) {
  const street = address.split(/[\s　]/)[0];
  const response = await fetch(`https://msearch.gsi.go.jp/address-search/AddressSearch?q=${encodeURIComponent(street)}`, { referrerPolicy: 'no-referrer' });
  const [lng, lat] = (await response.json().catch(() => null))?.[0]?.geometry?.coordinates ?? [];
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

// The store from the server; when that fails, from the name and address pasted with the link.
async function readStore(link) {
  let reason = 'お店の情報を読めませんでした';
  try {
    const response = await fetch(new URL(`api/tabelog?url=${encodeURIComponent(link.url)}`, BASE), { cache: 'no-store' });
    const data = await response.json().catch(() => null);
    if (data?.ok && (data.store.lat == null || data.store.lng == null) && data.store.address) {
      return { ...data.store, ...await geocode(data.store.address).catch(() => null) };
    }
    if (data?.ok) return data.store;
    reason = data?.error ?? (response.status === 404 ? 'この環境ではまだ食べログを読めません' : reason);
    // Why, as the server saw it: tabelog-403 means Tabelog refused the server.
    const why = String(data?.reason ?? '').replace(/^tabelog-(\d+)$/, '食べログ $1')
      .replace(/^not-store-page$/, 'ページの形が違う').replace(/^network$/, '通信できない');
    if (why) reason += `（${why}）`;
  } catch { /* offline or the server is down: try the pasted text */ }
  if (!link.name || !link.address) throw new Error(`${reason}。食べログの「コピー」で店名・住所ごと貼ってみてね`);
  const place = await geocode(link.address).catch(() => null);
  if (!place) throw new Error(`${reason}。住所から場所もわかりませんでした`);
  return { url: link.url, name: link.name, address: link.address, photo: '', rating: null, cuisine: '', comment: '', ...place, unread: reason };
}

// A listed store shows the photo chosen for it now, even when the shared copy was sent with an
// older one; a photo on this site (media/...) is read from the site's root.
function customItem(entry) {
  const photo = state.listedPhotos.get(entry.id) || entry.photo;
  return {
    id: entry.id, custom: true, scene: entry.scene, area: entry.area, url: entry.url,
    name: entry.name, label: shortLabel(entry.name), photo: photo ? new URL(photo, BASE).href : '', rating: entry.rating ?? null,
    place: entry.cuisine, line: entry.comment, km: entry.km,
    facts: [
      entry.rating ? `食べログ ${entry.rating.toFixed(2)}` : '', entry.address,
      entry.station ? `${entry.station}から約${Math.max(50, Math.round(entry.km * 20) * 50)}m` : ''
    ].filter(Boolean)
  };
}

// The stores both people choose from. With the server they are shared: every change goes to it
// and its answer is the list. Without it (static hosting) they stay on this device.
function applyStores(stores) {
  const list = Array.isArray(stores) ? stores.filter(entry => state.areaById.has(entry?.area)) : [];
  const ids = new Set(list.map(entry => entry.id));
  for (const [id, item] of state.items) if (item.custom && !ids.has(id)) state.items.delete(id);
  // An item keeps its object, so the ornaments and picks that hold it stay in step.
  list.forEach(entry => {
    const item = state.items.get(entry.id);
    if (item) Object.assign(item, customItem(entry)); else state.items.set(entry.id, customItem(entry));
  });
  SCENE_KEYS.forEach(scene => { if (state.picks[scene] && !state.items.has(state.picks[scene])) state.picks[scene] = null; });
  state.custom = list;
  // The ornaments on screen follow the list: removed or moved stores go, new ones of this step come.
  state.bubbles.filter(b => b.item?.custom && !b.leaving && !b.fly && !b.dragging
    && (!state.items.has(b.item.id) || b.item.scene !== state.step || b.item.area !== state.area)).forEach(removeBubble);
  if (state.step === 'cafe' || state.step === 'dinner') {
    sceneItems(state.step).filter(item => !state.bubbles.some(b => !b.leaving && b.item === item)).forEach(item => addItemBubble(item));
  }
}

async function changeStores(body) {
  if (!state.online) {
    const id = body.id ?? body.store?.id;
    const list = state.custom.filter(entry => entry.id !== id);
    if (body.op === 'add-store') list.push(body.store);
    const moved = body.op === 'move-store' && state.custom.find(entry => entry.id === id);
    if (moved) list.push({ ...moved, scene: body.scene });
    saveJSON(CUSTOM_KEY, list);
    applyStores(list);
    return;
  }
  const response = await fetch(new URL('api/day-plans', BASE), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => null);
  if (Array.isArray(data?.stores)) applyStores(data.stores);
  if (Array.isArray(data?.seeded)) state.seeded = data.seeded;
  if (!data?.ok) throw new Error(data?.error ?? 'お店を保存できませんでした');
}

// The cafes and dinners listed on the area pages, read from Tabelog on a PC (Tabelog refuses this
// site's server) by scripts/build_day_stores.py. Each is sent to the shared stores once: the server
// remembers which, so one that someone removed does not come back.
async function loadListedStores() {
  const listed = await fetch(new URL('lab/day-stores.json', BASE), { cache: 'no-store' })
    .then(response => (response.ok ? response.json() : [])).catch(() => []);
  state.listed = Array.isArray(listed) ? listed.filter(store => store?.id) : [];
  state.listedPhotos = new Map(state.listed.filter(store => typeof store.photo === 'string').map(store => [store.id, store.photo]));
}

async function seedListedStores() {
  if (!state.online) return;
  const done = new Set(state.seeded);
  const fresh = state.listed.filter(store => !done.has(store.id) && state.areaById.has(store.area));
  // With the distance from the nearest station of the store's own area, as for a pasted store.
  const withStation = store => {
    const near = Number.isFinite(store.lat) && Number.isFinite(store.lng)
      ? stationsOf(store.area).map(station => ({ ...station, km: distanceKm([store.lat, store.lng], station.at) }))
        .reduce((best, station) => (!best || station.km < best.km ? station : best), null)
      : null;
    return { ...store, station: near?.label ?? '', km: near?.km ?? null };
  };
  // A few at a time keeps each request small.
  for (let i = 0; i < fresh.length; i += 5) {
    await changeStores({ op: 'seed-stores', stores: fresh.slice(i, i + 5).map(withStation) }).catch(() => {});
  }
}

// Stores kept on this device before they were shared go to the server once, then leave the device.
async function shareLocalStores() {
  const local = loadJSON(CUSTOM_KEY, []);
  if (!state.online || !Array.isArray(local) || !local.length) return;
  for (const store of local) {
    if (!state.items.has(store?.id)) await changeStores({ op: 'add-store', store }).catch(() => {});
  }
  localStorage.removeItem(CUSTOM_KEY);
}

function linkStatus(message, isError = false, duration = isError ? 8000 : 4200) {
  const status = $('[data-link-status]');
  status.textContent = message;
  status.classList.toggle('is-error', isError);
  clearTimeout(linkStatus.timer);
  if (message) linkStatus.timer = setTimeout(() => { status.textContent = ''; }, duration);
}

// The spot just above the link bar, at the right edge.
function birthPoint(radius) {
  const { width, height } = viewport();
  const bar = $('.link-bar').getBoundingClientRect();
  // The bar is hidden on the area step: then just above where it would be.
  const top = bar.height ? bar.top : height - 60;
  return { x: width - radius - 10, y: top - radius - 10 };
}

// A store shows among the candidates of its own area only: elsewhere, say where it went.
const whereLabel = item => {
  const area = state.areaById.get(item.area);
  return `${area.name}・${sceneOf(item.scene).label}`;
};

// raw is the field's text; pasted is what readLink found in a paste, which keeps its lines.
async function createFromLink(raw, pasted = null) {
  const typed = readLink(raw);
  if (!typed) { linkStatus('食べログのお店のページのURLを貼ってね', true); return; }
  const link = pasted?.id === typed.id ? pasted : typed;
  const { id } = link;
  if (state.items.has(id)) {
    const item = state.items.get(id);
    const here = item.area === state.area;
    linkStatus(`${item.name}はもう${whereLabel(item)}のオーナメントになっているよ${here ? '' : `。${state.areaById.get(item.area).name}を星に飾ると出てくるよ`}`);
    if (here && state.step !== item.scene) { switchStep(item.scene); renderTree(); }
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
    const store = await readStore(link);
    // Only stores within walking distance of an area's station: 1 km from the nearest one.
    if (!Number.isFinite(store.lat) || !Number.isFinite(store.lng)) throw new Error(`${store.name}の場所がわからないため追加できません`);
    const near = nearestStation(store.lat, store.lng);
    if (!near) throw new Error('エリアの駅の位置を読めませんでした');
    if (near.km > STATION_KM) {
      throw new Error(`${store.name}は${near.label}から約${near.km.toFixed(1)}km。エリアの駅から${STATION_KM}km以内のお店だけ追加できます`);
    }
    // Without a genre (read from the pasted text), the step being filled decides.
    const scene = store.cuisine ? (CAFE_WORDS.test(store.cuisine) ? 'cafe' : 'dinner')
      : state.step === 'cafe' || state.step === 'dinner' ? state.step : CAFE_WORDS.test(store.name) ? 'cafe' : 'dinner';
    if (storesAt(near.area, scene) >= MAX_ORNAMENTS) {
      throw new Error(`${state.areaById.get(near.area).name}の${sceneOf(scene).label}は${MAX_ORNAMENTS}個までです。いらないものを消してから貼ってね`);
    }
    const entry = {
      id, url: store.url, name: store.name, photo: store.photo, rating: store.rating, cuisine: store.cuisine,
      comment: store.comment, address: store.address, area: near.area, km: near.km, station: near.label, scene
    };
    await changeStores({ op: 'add-store', store: entry });
    const item = state.items.get(id);
    const here = item.area === state.area;
    // In the chosen area, its step comes up with the new one born like the others.
    if (here && state.step !== scene) switchStep(scene);
    renderTree();
    const at = birthPoint(40);
    forming.remove();
    pop(at.x, at.y, '#ffffff', 8);
    if (here) {
      const bubble = state.bubbles.find(b => !b.leaving && b.item === item) ?? addItemBubble(item, { at, scale: .5 });
      Object.assign(bubble, { x: at.x, y: at.y, wait: 0, scale: Math.max(bubble.scale, .5) });
    }
    const input = $('[data-link-input]');
    input.value = '';
    // Done: the keyboard goes away so the new ornament can be seen.
    input.blur();
    const area = state.areaById.get(item.area);
    linkStatus(`${item.name}が生まれたよ（${whereLabel(item)}）`
      + (here ? '' : `。${area.name}を星に飾ると出てくるよ`)
      + (store.unread ? `。食べログを読めなかったので、店名と住所だけで作りました：${store.unread}` : ''), false, store.unread || !here ? 9000 : 4200);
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

// Take a store off the list, for both people.
async function removeItem(item) {
  const spots = state.bubbles.filter(bubble => bubble.item === item).map(bubble => [bubble.x, bubble.y]);
  try {
    await changeStores({ op: 'remove-store', id: item.id });
  } catch (error) {
    linkStatus(error.message, true);
    return;
  }
  spots.forEach(([x, y]) => pop(x, y, state.areaById.get(item.area).color, 10));
  renderTree();
  announce(`${item.name}のオーナメントを消しました`);
}

async function moveCustom(item) {
  const scene = item.scene === 'cafe' ? 'dinner' : 'cafe';
  try {
    await changeStores({ op: 'move-store', id: item.id, scene });
  } catch (error) {
    linkStatus(error.message, true);
    return;
  }
  SCENE_KEYS.forEach(key => { if (state.picks[key] === item.id && key !== scene) state.picks[key] = null; });
  switchStep(scene);
  renderTree();
  announce(`${item.name}を${sceneOf(scene).label}候補に移しました`);
}

// ---- Detail sheet --------------------------------------------------------------------------------

function sheetButton(label, onClick, className = 'secondary') {
  const button = node('button', className, label);
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

// An area's sheet: its photo, the day's times there, and what the star brings (skate and lights).
function openAreaSheet(areaId) {
  const area = state.areaById.get(areaId);
  if (!area) return;
  const dialog = $('#sheet');
  dialog.style.setProperty('--area', area.color);
  // The illuminations to see there, one photo after another (swipe sideways).
  const photos = area.lightPhotos ?? [];
  const photo = $('[data-sheet-photo]', dialog);
  photo.hidden = Boolean(photos.length) || !area.photo;
  if (photo.hidden) photo.removeAttribute('src'); else photo.src = area.photo;
  const gallery = $('[data-sheet-gallery]', dialog);
  gallery.hidden = !photos.length;
  gallery.replaceChildren(...photos.map(entry => {
    const figure = node('figure');
    const img = image(entry.src);
    img.alt = entry.alt;
    img.loading = 'lazy';
    figure.append(img, node('figcaption', '', [entry.alt, entry.event].filter(Boolean).join(' · ')));
    return figure;
  }));
  const skate = state.skateOf.get(area.id);
  const lights = state.lightsOf.get(area.id);
  $('[data-sheet-meta]', dialog).textContent = 'エリア';
  $('[data-sheet-title]', dialog).textContent = area.name;
  $('[data-sheet-place]', dialog).textContent = area.meeting
    ? `集合：${area.meeting.name}${area.meeting.time != null ? ` ${clock(area.meeting.time)}` : ''}` : '';
  $('[data-sheet-line]', dialog).textContent = [skate && `スケート：${skate.name}`, lights && `イルミ：${lights.name}`].filter(Boolean).join('／');
  $('[data-sheet-quote]', dialog).hidden = true;
  $('[data-sheet-facts]', dialog).replaceChildren(...(photos.length ? [node('li', '', '写真の出典は元のページに載っています')] : []));

  const buttons = [];
  if (area.id !== state.area) {
    buttons.push(sheetButton('星に飾る', () => {
      dialog.close();
      chooseArea(area.id, state.bubbles.find(bubble => bubble.kind === 'area' && bubble.area === area.id && !bubble.leaving));
    }, 'primary'));
  }
  const link = node('a', 'secondary', '元のページでくわしく');
  link.href = new URL(`index.html#${area.id}`, BASE).href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  buttons.push(link);
  $('[data-sheet-actions]', dialog).replaceChildren(...buttons);
  showSheet(dialog);
}

// Every sheet opens at its top, its photos at the first one: a sheet scrolled down (or swiped
// along) and closed must not leave the next one there. A closed dialog is not laid out, so the
// scroll can only be set once it is shown; it is also cleared on closing.
function showSheet(dialog) {
  dialog.showModal();
  resetSheetScroll(dialog);
}
function resetSheetScroll(dialog) {
  dialog.scrollTop = 0;
  $('[data-sheet-gallery]', dialog).scrollLeft = 0;
}

function openSheet(item) {
  const dialog = $('#sheet');
  $('[data-sheet-gallery]', dialog).hidden = true;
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
    buttons.push(sheetButton('このオーナメントを消す', close(() => removeItem(item))));
  }
  $('[data-sheet-actions]', dialog).replaceChildren(...buttons);
  showSheet(dialog);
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
    applyStores(data.stores);
    state.seeded = Array.isArray(data.seeded) ? data.seeded : [];
  } catch {
    // Without the API (static hosting), only this device's own plan and stores are shown.
    state.online = false;
    const local = loadJSON(LOCAL_PLANS_KEY, {});
    state.plans = { reindeer: local.reindeer ?? null, snowman: local.snowman ?? null };
    applyStores(loadJSON(CUSTOM_KEY, []));
  }
}

// Resolves false when the server refuses the character: the other person took it, or this slot,
// first. The plans it sends back are kept, so the next choice shows them.
async function savePlan(entry, role = state.role) {
  try {
    const response = await fetch(new URL('api/day-plans', BASE), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role, ...entry })
    });
    const data = await response.json();
    if (response.status === 409 && data?.plans) {
      state.plans = { reindeer: data.plans.reindeer ?? null, snowman: data.plans.snowman ?? null };
      state.online = true;
      return false;
    }
    if (!data?.ok) throw new Error(data?.error ?? 'save failed');
    state.plans = data.plans;
    state.online = true;
    if (Array.isArray(data.stores)) applyStores(data.stores);
  } catch {
    state.online = false;
    const local = loadJSON(LOCAL_PLANS_KEY, {});
    local[role] = entry;
    saveJSON(LOCAL_PLANS_KEY, local);
    state.plans = { ...state.plans, [role]: entry };
  }
  return true;
}

// Clear this person's own confirmed day (the character stays); the other person's axis is theirs.
async function clearMyPlan() {
  if (!state.role || !state.plans[state.role]?.plan) return;
  if (!confirm('あなたの軸をクリアします。よろしいですか？')) return;
  await savePlan({ avatar: avatarOf(state.role), plan: null });
  renderAxes();
  renderTree();
  announce('あなたの軸をクリアしました');
}

// A modal question that must be answered: Escape does not close it.
function askInDialog(dialog, accept) {
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise(resolve => {
    const refuse = event => event.preventDefault();
    dialog.addEventListener('cancel', refuse);
    dialog.addEventListener('close', function done() {
      if (!accept(dialog.returnValue)) {
        dialog.returnValue = '';
        dialog.showModal();
        return;
      }
      dialog.removeEventListener('close', done);
      dialog.removeEventListener('cancel', refuse);
      resolve(dialog.returnValue);
    });
  });
}

// The room of "どっちがあなた？" (400 × 760): a cream wall with a teapot and a teacup turned down on its saucer on an oak shelf, a window onto
// Santa Claus Village's night (the page's own background: the northern lights, snowy spruces, a lit
// cabin) with a glowing advent star, a wreath, and a white brick fireplace with an oak
// mantelpiece (a garland with small lights, candles, wooden trees and a tomte on it), birch logs
// in the firebox, a basket of logs and a little potted fir on the oak floor. The flames and the
// fire's glow are separate layers, so they can flicker without the drawing being repainted.
function fireplaceArt() {
  const parts = [];
  // The garland along the mantelpiece: fir sprigs, rounder eucalyptus leaves and small warm lights.
  for (let x = 44, i = 0; x <= 356; x += 8, i++) {
    parts.push(i % 3 === 1
      ? `<circle cx="${x}" cy="${369 + (i % 2) * 2}" r="4.4" fill="#a3bba8"/>`
      : `<ellipse cx="${x}" cy="${368 + (i % 2) * 3}" rx="8" ry="3.4" transform="rotate(${i % 2 ? 26 : -26} ${x} 370)" fill="${i % 2 ? '#4d7559' : '#628b6b'}"/>`);
  }
  for (let x = 52; x <= 350; x += 23) parts.push(`<circle cx="${x}" cy="370" r="7" fill="url(#who-bulb)"/><circle cx="${x}" cy="370" r="1.9" fill="#fff1c4"/>`);
  const garland = parts.join('');
  // The wreath: two rings of leaves, berries and a bow, hung on a ribbon.
  const wreath = [];
  for (let a = 0; a < 360; a += 15) {
    for (const [r, shift, color] of [[40, 0, '#4d7559'], [33, 7.5, '#6f9a78']]) {
      const t = (a + shift) * Math.PI / 180;
      const x = (200 + r * Math.cos(t)).toFixed(1);
      const y = (252 + r * Math.sin(t)).toFixed(1);
      wreath.push(`<ellipse cx="${x}" cy="${y}" rx="10" ry="4.6" transform="rotate(${a + shift + 70} ${x} ${y})" fill="${color}"/>`);
    }
  }
  for (const a of [20, 65, 110, 160, 205, 250, 320]) {
    const t = a * Math.PI / 180;
    wreath.push(`<circle cx="${(200 + 37 * Math.cos(t)).toFixed(1)}" cy="${(252 + 37 * Math.sin(t)).toFixed(1)}" r="2.6" fill="#d9655a"/>`);
  }
  const spruce = (x, base, h) => `<path d="M${x} ${base - h}L${x - h * .3} ${base - h * .45}H${x + h * .3}ZM${x} ${base - h * .7}L${x - h * .4} ${base - h * .1}H${x + h * .4}ZM${x} ${base - h * .4}L${x - h * .48} ${base + 2}H${x + h * .48}Z" fill="#12142b"/>
    <path d="M${x - h * .18} ${base - h * .62}L${x} ${base - h * .72}L${x + h * .18} ${base - h * .62}M${x - h * .26} ${base - h * .3}L${x} ${base - h * .42}L${x + h * .26} ${base - h * .3}" fill="none" stroke="#dfe6f7" stroke-width="1.6" stroke-linecap="round"/>`;
  const candle = (x, h) => `<circle cx="${x}" cy="${356 - h}" r="16" fill="url(#who-bulb)"/>
    <rect x="${x - 5}" y="${360 - h}" width="10" height="${h}" rx="2" fill="url(#who-wax)"/>
    <path d="M${x} ${347 - h}Q${x + 4} ${354 - h} ${x} ${358 - h}Q${x - 4} ${354 - h} ${x} ${347 - h}Z" fill="#ffc861"/>
    <ellipse cx="${x}" cy="361" rx="9" ry="3" fill="#c9a25a"/><rect x="${x - 6}" y="358" width="12" height="4" rx="1.5" fill="#d8b36a"/>`;
  const birch = (y, rotate, end) => `<g transform="rotate(${rotate} 200 ${y})">
    <rect x="146" y="${y - 7}" width="108" height="14" rx="7" fill="#efe9df"/>
    <path d="M160 ${y - 3}h7M182 ${y + 2}h10M206 ${y - 4}h6M226 ${y + 1}h9" stroke="#4a443e" stroke-width="2" stroke-linecap="round"/>
    <ellipse cx="${end}" cy="${y}" rx="4.5" ry="7" fill="#d9be93"/></g>`;
  return `<svg class="who-art" viewBox="0 0 400 760" aria-hidden="true">
    <defs>
      <pattern id="who-brick" width="30" height="14" patternUnits="userSpaceOnUse">
        <rect width="30" height="14" fill="#ddd2c4"/>
        <rect x=".8" y=".8" width="13.4" height="5.6" rx="1" fill="#f6f1ea"/><rect x="15.8" y=".8" width="13.4" height="5.6" rx="1" fill="#f1ebe2"/>
        <rect x="-6.7" y="7.6" width="13.4" height="5.6" rx="1" fill="#f3ede5"/><rect x="8.3" y="7.6" width="13.4" height="5.6" rx="1" fill="#f8f4ee"/><rect x="23.3" y="7.6" width="13.4" height="5.6" rx="1" fill="#efe8de"/>
      </pattern>
      <radialGradient id="who-light" cx=".5" cy=".82" r=".62">
        <stop offset="0" stop-color="#ffb25c" stop-opacity=".45"/><stop offset=".5" stop-color="#ff9a4c" stop-opacity=".12"/><stop offset="1" stop-color="#ff9a4c" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="who-box" cx=".5" cy="1" r=".95">
        <stop offset="0" stop-color="#ffb05a"/><stop offset=".2" stop-color="#c8502a"/><stop offset=".48" stop-color="#3a1a14"/><stop offset="1" stop-color="#1c1513"/>
      </radialGradient>
      <linearGradient id="who-oak" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#e2bf92"/><stop offset=".55" stop-color="#d1a774"/><stop offset="1" stop-color="#b98a58"/>
      </linearGradient>
      <linearGradient id="who-wax" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#eadcc4"/><stop offset=".5" stop-color="#fdf6ea"/><stop offset="1" stop-color="#dcc9a8"/>
      </linearGradient>
      <linearGradient id="who-night" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0c1529"/><stop offset=".6" stop-color="#1b1a33"/><stop offset="1" stop-color="#2c2140"/>
      </linearGradient>
      <linearGradient id="who-aurora" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#9f8cff" stop-opacity="0"/><stop offset=".45" stop-color="#9f8cff" stop-opacity=".25"/>
        <stop offset=".8" stop-color="#5ff0b0" stop-opacity=".7"/><stop offset="1" stop-color="#9dffd2" stop-opacity="0"/>
      </linearGradient>
      <filter id="who-blur"><feGaussianBlur stdDeviation="3"/></filter>
      <clipPath id="who-glass"><rect x="261" y="73" width="110" height="182"/></clipPath>
      <radialGradient id="who-bulb"><stop offset="0" stop-color="#ffd98a" stop-opacity=".75"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>
    </defs>

    <rect x="28" y="207" width="114" height="3" rx="1.5" fill="#5a3b28" opacity=".08"/>
    <rect x="24" y="200" width="122" height="7" rx="1.5" fill="url(#who-oak)"/>
    <rect x="24" y="200" width="122" height="1.6" rx=".8" fill="#f0d6b0"/>
    <path d="M47 189C39 187 34 181 30 172L34.5 170.5C38 177 42 181 49 182Z" fill="#f4eee4" stroke="#d6c6b0" stroke-width="1"/>
    <path d="M80 178C93 177 93 195 80 195" fill="none" stroke="#d6c6b0" stroke-width="6.5" stroke-linecap="round"/>
    <path d="M80 178C93 177 93 195 80 195" fill="none" stroke="#f4eee4" stroke-width="4.2" stroke-linecap="round"/>
    <path d="M45 200C38 190 40 172 62 170C84 172 86 190 79 200Z" fill="#fdfaf5" stroke="#d6c6b0" stroke-width="1"/>
    <path d="M73 172C82 177 84 190 79 200H71C76 190 76 179 73 172Z" fill="#5a3b28" opacity=".07"/>
    <path d="M42 186Q62 191 82 186" fill="none" stroke="#7f9cba" stroke-width="3"/>
    ${[[50, 179], [62, 177], [74, 179], [54, 194], [70, 194]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6" fill="#7f9cba"/>`).join('')}
    <path d="M45 200C42 193 41 186 43 180C45 189 48 196 52 200Z" fill="#5a3b28" opacity=".07"/>
    <path d="M50 170Q62 159 74 170Z" fill="#f4eee4" stroke="#d6c6b0" stroke-width="1"/>
    <ellipse cx="62" cy="170" rx="14" ry="3.2" fill="#e9dfd0" stroke="#d6c6b0" stroke-width="1"/>
    <circle cx="62" cy="160.5" r="3" fill="#7f9cba"/>
    <ellipse cx="118" cy="199" rx="17" ry="3.6" fill="#f4eee4" stroke="#d6c6b0" stroke-width="1"/>
    <path d="M127.5 189C135 189 135 196 128.5 196" fill="none" stroke="#d6c6b0" stroke-width="5" stroke-linecap="round"/>
    <path d="M127.5 189C135 189 135 196 128.5 196" fill="none" stroke="#f4eee4" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M106 198H130L127 187H109Z" fill="#fdfaf5" stroke="#d6c6b0" stroke-width="1"/>
    <path d="M107 194H129" stroke="#7f9cba" stroke-width="2.4"/>
    <ellipse cx="118" cy="187" rx="8" ry="1.6" fill="#e9dfd0" stroke="#d6c6b0" stroke-width="1"/>

    <rect x="252" y="64" width="128" height="200" rx="4" fill="#fdfbf7"/>
    <g clip-path="url(#who-glass)">
      <rect x="261" y="73" width="110" height="182" fill="url(#who-night)"/>
      <path d="M240 168C268 140 296 176 322 150C344 128 364 156 392 136V112C364 132 344 104 322 126C296 152 268 116 240 144Z" fill="url(#who-aurora)" filter="url(#who-blur)"/>
      ${[[272, 92], [300, 84], [356, 96], [344, 186], [280, 196], [362, 202], [296, 210]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4" fill="#fff" opacity=".8"/>`).join('')}
      <path d="M261 228Q300 216 330 226Q352 232 371 222V255H261Z" fill="#c3cdea"/>
      ${spruce(270, 238, 30)}${spruce(284, 240, 21)}${spruce(358, 236, 28)}${spruce(369, 238, 19)}
      <circle cx="336" cy="229" r="10" fill="url(#who-bulb)"/>
      <rect x="325" y="222" width="22" height="14" fill="#2a2238"/>
      <path d="M321 223L336 211L351 223Z" fill="#dfe6f7"/>
      <rect x="333" y="226" width="6" height="5" fill="#ffd98a"/>
      <path d="M261 240Q292 228 318 236Q344 244 371 232V255H261Z" fill="#dfe6f7"/>
    </g>
    <rect x="244" y="262" width="144" height="9" rx="2" fill="#f4eee5"/>
    <rect x="244" y="271" width="144" height="3" fill="#e2d5c3"/>

    <path d="M200 160V210" stroke="#d9655a" stroke-width="2"/>
    <circle cx="200" cy="159" r="2" fill="#b9a58c"/>
    ${wreath.join('')}
    <path d="M200 292C190 284 182 286 184 293C186 299 194 297 200 292ZM200 292C210 284 218 286 216 293C214 299 206 297 200 292ZM198 292L190 310M202 292L210 310" fill="#e07a6a" stroke="#e07a6a" stroke-width="3" stroke-linecap="round"/>

    <rect x="64" y="392" width="272" height="308" fill="url(#who-brick)"/>
    <rect x="64" y="392" width="272" height="308" fill="url(#who-light)"/>
    <rect x="64" y="392" width="272" height="14" fill="#8a6a52" opacity=".12"/>
    <path d="M128 700V582Q128 528 200 528Q272 528 272 582V700Z" fill="#e6ddd0"/>
    <path d="M140 700V586Q140 542 200 542Q260 542 260 586V700Z" fill="url(#who-box)"/>
    <ellipse cx="200" cy="690" rx="52" ry="7" fill="#ff7a2e" opacity=".7"/>
    ${birch(682, -7, 250)}${birch(682, 7, 150)}
    <rect x="104" y="696" width="192" height="12" rx="2" fill="#cfc9c1"/>
    <rect x="104" y="696" width="192" height="2.5" fill="#e9e4dd"/>
    <clipPath id="who-rug"><path d="M98 714H302L326 758H74Z"/></clipPath>
    <path d="M98 714H302L326 758H74Z" fill="#f4ede1"/>
    <g clip-path="url(#who-rug)">
      <rect x="60" y="721" width="280" height="4" fill="#d9776a" opacity=".75"/>
      <rect x="60" y="729" width="280" height="2" fill="#7f9cba" opacity=".8"/>
      <rect x="60" y="737" width="280" height="6" fill="#e9c98f" opacity=".8"/>
      <rect x="60" y="747" width="280" height="2" fill="#7f9cba" opacity=".8"/>
      <rect x="60" y="752" width="280" height="4" fill="#d9776a" opacity=".75"/>
    </g>
    <path d="M${Array.from({ length: 26 }, (_, i) => `${78 + i * 9.6} 758v4`).join('M')}" stroke="#e6dccb" stroke-width="1.4"/>

    <rect x="48" y="388" width="304" height="7" fill="#a87d52"/>
    <rect x="40" y="372" width="320" height="18" rx="3" fill="url(#who-oak)"/>
    <rect x="40" y="372" width="320" height="2.5" rx="1" fill="#f0d6b0"/>
    ${candle(66, 34)}${candle(84, 22)}
    <path d="M298 360l11-34 11 34ZM316 360l8-24 8 24Z" fill="#e2c39a"/>
    <path d="M309 326v34M324 336v24" stroke="#c9a676" stroke-width="1"/>
    <path d="M336 360c0-14 4-22 10-22s10 8 10 22Z" fill="#9aabbf"/>
    <path d="M335 340L346 304L357 340Z" fill="#d9655a"/>
    <path d="M337 340c2 10 16 10 18 0c-4 3-14 3-18 0Z" fill="#fbf7f0"/>
    <circle cx="346" cy="341" r="3" fill="#f3b99a"/>
    ${garland}

    <path d="M12 660H62L58 704H16Z" fill="#c99c6a"/>
    <path d="M14 672H60M15 684H59M16 696H58" stroke="#a87a4a" stroke-width="2"/>
    <g transform="rotate(-12 30 652)"><rect x="20" y="636" width="13" height="30" rx="6.5" fill="#efe9df"/><path d="M24 644v4M29 654v5" stroke="#4a443e" stroke-width="2" stroke-linecap="round"/></g>
    <g transform="rotate(10 46 652)"><rect x="38" y="632" width="13" height="34" rx="6.5" fill="#f3eee6"/><path d="M42 640v5M47 652v4" stroke="#4a443e" stroke-width="2" stroke-linecap="round"/></g>
    <path d="M366 596L346 640H386ZM366 618L341 664H391ZM366 640L337 684H395Z" fill="#4d7559"/>
    <path d="M366 606L352 640M366 628L348 664M366 650L345 684" stroke="#628b6b" stroke-width="3" stroke-linecap="round"/>
    <path d="M366 588l2.4 5 5.4.6-4 3.6 1.2 5.3-5-2.8-5 2.8 1.2-5.3-4-3.6 5.4-.6Z" fill="#e8b64a"/>
    <path d="M350 684H382L378 704H354Z" fill="#f4efe8"/>
    <rect x="348" y="682" width="36" height="5" rx="2" fill="#e7dfd3"/>
  </svg>
  <div class="who-flames" aria-hidden="true">
    <span class="who-flame is-outer"></span><span class="who-flame is-left"></span>
    <span class="who-flame is-right"></span><span class="who-flame is-inner"></span>
  </div>
  <div class="who-glow" aria-hidden="true"></div>
  <div class="who-panes" aria-hidden="true"><svg viewBox="244 64 144 216">
    <rect x="314" y="73" width="4" height="182" fill="#fdfbf7"/>
    <rect x="261" y="160" width="110" height="4" fill="#fdfbf7"/>
    <path d="M317 73V104" stroke="#e9dccb" stroke-width="1.2"/>
    <path d="M274 262l-3-16h22l-3 16Z" fill="#c9765a"/>
    <path d="M282 247C276 236 270 232 266 233C272 238 276 242 279 247ZM283 246C284 234 282 226 279 222C286 228 288 236 286 246ZM285 247C292 238 299 236 303 238C297 241 292 244 288 248Z" fill="#628b6b"/>
  </svg></div>
  <div class="who-star" aria-hidden="true" data-who-star><svg viewBox="-52 -52 104 104"><polygon points="${ADVENT_STAR}" fill="#fff0c8"/></svg></div>`;
}

// The advent star's sixteen points, around its middle.
const ADVENT_STAR = Array.from({ length: 16 }, (_, i) => {
  const r = i % 2 ? 8 : 19;
  const t = (i * 22.5 - 90) * Math.PI / 180;
  return `${(r * Math.cos(t)).toFixed(1)},${(r * Math.sin(t)).toFixed(1)}`;
}).join(' ');
// The window's glass in the room's art (400 × 760): its middle and size.
const WINDOW_GLASS = { x: 316, y: 164, w: 110, h: 182 };
// How much further in the room goes while it fades, past covering the screen (who-through).
const THROUGH_WINDOW_ON = 1.35;
// From a stocking's tap to the night outside, in step with the room's animation (who-through).
const THROUGH_WINDOW_MS = 2000;

// After a stocking is chosen: in through the window and out into the night, where Santa Claus
// Village is (the page's own background). The room moves so the glass comes to the middle of the
// screen and grows until its night covers it, then fades into the page's. The advent star leaves
// the room and shrinks to a far star; once the question closes it stays over the page a moment
// and melts into the sky.
function throughWindow(dialog, role) {
  const art = $('.who-art', dialog).getBoundingClientRect();
  const unit = art.width / 400;
  const glass = { x: art.left + WINDOW_GLASS.x * unit, y: art.top + WINDOW_GLASS.y * unit };
  const zoom = Math.max(innerWidth / (WINDOW_GLASS.w * unit), innerHeight / (WINDOW_GLASS.h * unit)) * 1.08;
  const body = $('.who-body', dialog);
  const box = body.getBoundingClientRect();
  body.style.transformOrigin = `${glass.x - box.left}px ${glass.y - box.top}px`;
  dialog.style.setProperty('--dx', `${innerWidth / 2 - glass.x}px`);
  dialog.style.setProperty('--dy', `${innerHeight / 2 - glass.y}px`);
  dialog.style.setProperty('--zoom', String(zoom));
  // The star goes where the zoom takes its place on the screen, getting smaller instead of larger.
  const star = $('[data-who-star]', dialog);
  const at = star.getBoundingClientRect();
  const middle = { x: at.left + at.width / 2, y: at.top + at.height / 2 };
  const to = scale => `${innerWidth / 2 + scale * (middle.x - glass.x) - middle.x}px`;
  const down = scale => `${innerHeight / 2 + scale * (middle.y - glass.y) - middle.y}px`;
  star.style.cssText = `left: ${at.left}px; top: ${at.top}px; width: ${at.width}px; --sx: ${to(zoom)}; --sy: ${down(zoom)};`
    + ` --sx2: ${to(zoom * THROUGH_WINDOW_ON)}; --sy2: ${down(zoom * THROUGH_WINDOW_ON)}`;
  star.classList.add('is-free');
  dialog.append(star);
  dialog.classList.add('is-leaving');
  setTimeout(() => {
    const left = star.getBoundingClientRect();
    const sky = node('div', 'arrival-star');
    sky.setAttribute('aria-hidden', 'true');
    sky.innerHTML = star.innerHTML;
    sky.style.cssText = `left: ${left.left}px; top: ${left.top}px; width: ${left.width}px; height: ${left.height}px`;
    sky.addEventListener('animationend', () => sky.remove(), { once: true });
    document.body.append(sky);
    dialog.close(role);
  }, THROUGH_WINDOW_MS);
}

// The room as it was, for when the question is asked again ("ちがう？").
function resetWhoRoom(dialog) {
  dialog.classList.remove('is-leaving', 'is-fading');
  $('.who-body', dialog).style.transformOrigin = '';
  const star = $('[data-who-star]', dialog);
  if (star && !star.closest('.who-scene')) {
    star.classList.remove('is-free');
    star.style.cssText = '';
    $('[data-who-scene]', dialog).append(star);
  }
}

// The eight-point star of the Fair Isle band, in stitches around its middle.
const KNIT_STAR = [[0, -2], [0, -1], [0, 0], [0, 1], [0, 2], [-2, 0], [-1, 0], [1, 0], [2, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]];

// A knitted stocking on a brass hook: a ribbed cuff with the name embroidered on it, a Fair Isle
// band (dots, zigzags, eight-point stars) across the leg, the heel and toe in a second color, and
// knit stitches all over. Both point their toes to the right.
function stockingSvg(role) {
  const { base, patch, band, motif, zig, ink } = PEOPLE[role].stocking;
  const body = 'M20 46H80V128C80 138 86 144 96 148L104 152C118 158 122 174 116 186C110 198 94 202 80 196L42 178C26 171 19 157 20 140Z';
  const stitch = (x, y, color) => `<rect x="${x - 1.5}" y="${y - 1.5}" width="3" height="3" fill="${color}"/>`;
  const zigzag = y => `<path d="M14 ${y}${Array.from({ length: 12 }, (_, i) => `L${20 + i * 6} ${i % 2 ? y : y + 5}`).join('')}" fill="none" stroke="${zig}" stroke-width="2.6"/>`;
  const knitBand = [
    `<rect x="0" y="58" width="124" height="38" fill="${band}"/>`,
    ...Array.from({ length: 10 }, (_, i) => stitch(23 + i * 6, 62, motif)),
    zigzag(66),
    ...[32, 50, 68].flatMap(cx => KNIT_STAR.map(([dx, dy]) => stitch(cx + dx * 3, 79 + dy * 3, motif))),
    zigzag(87),
    ...Array.from({ length: 10 }, (_, i) => stitch(26 + i * 6, 96, motif))
  ].join('');
  const ribs = Array.from({ length: 15 }, (_, i) => `<path d="M${15 + i * 5} 20V48"/>`).join('');
  return `<svg viewBox="0 0 124 206" aria-hidden="true">
    <defs>
      <clipPath id="leg-${role}"><path d="${body}"/></clipPath>
      <clipPath id="cuff-${role}"><rect x="10" y="18" width="80" height="32" rx="7"/></clipPath>
      <pattern id="knit-${role}" width="6" height="5" patternUnits="userSpaceOnUse"><path d="M0 0L3 3.4L6 0" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="1.1"/></pattern>
      <linearGradient id="shade-${role}" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#5a3b28" stop-opacity=".18"/><stop offset=".22" stop-color="#5a3b28" stop-opacity="0"/>
        <stop offset=".78" stop-color="#5a3b28" stop-opacity="0"/><stop offset="1" stop-color="#5a3b28" stop-opacity=".14"/>
      </linearGradient>
    </defs>
    <path d="${body}" fill="${base}"/>
    <g clip-path="url(#leg-${role})">
      ${knitBand}
      <path d="M18 130C25 125 32 126 36 131C33 152 39 170 54 184L40 178C25 171 18 157 18 140Z" fill="${patch}"/>
      <path d="M104 151C118 158 122 174 116 186C111 196 100 200 89 199C94 188 95 166 104 151Z" fill="${patch}"/>
      <rect width="124" height="206" fill="url(#knit-${role})"/>
      <rect width="124" height="206" fill="url(#shade-${role})"/>
      <rect x="0" y="48" width="124" height="5" fill="#5a3b28" opacity=".12"/>
    </g>
    <path d="M30 1V7C30 11 27 12 25 11" fill="none" stroke="#c9a25a" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M25 10C19 12 18 18 21 22" fill="none" stroke="${patch}" stroke-width="3" stroke-linecap="round"/>
    <rect x="10" y="18" width="80" height="32" rx="7" fill="#fffaf2"/>
    <g clip-path="url(#cuff-${role})" stroke="#ebe0cf" stroke-width="1.4">${ribs}</g>
    <text class="who-name" x="50" y="40" fill="${ink}">${PEOPLE[role].name}</text>
  </svg>`;
}

// A few soft lights drift up out of the tapped stocking, each in its own wide arc.
function sparkFrom(button, color) {
  const sparks = [[-62, -150, 0], [-26, -190, 60], [8, -170, 20], [40, -200, 110], [70, -140, 40]];
  button.append(...sparks.map(([dx, dy, delay]) => {
    const spark = node('span', 'who-spark');
    spark.style.cssText = `--dx: ${dx}px; --dy: ${dy}px; --delay: ${delay}ms; --spark: ${color}`;
    return spark;
  }));
}

function askWho() {
  const dialog = $('#who');
  const scene = $('[data-who-scene]', dialog);
  if (!scene.querySelector('.who-art')) scene.insertAdjacentHTML('afterbegin', fireplaceArt());
  resetWhoRoom(dialog);
  let picked = false;
  $('[data-who-choices]', dialog).replaceChildren(...ROLE_KEYS.map(role => {
    const button = node('button', `who-choice is-${role}`);
    button.value = role;
    button.setAttribute('aria-label', PEOPLE[role].name);
    button.insertAdjacentHTML('beforeend', stockingSvg(role));
    // The stocking hops and lets its lights out, and the room goes out through the window. With
    // less motion asked for, the room only fades.
    button.addEventListener('click', event => {
      event.preventDefault();
      if (picked) return;
      picked = true;
      if (reduceMotion.matches) {
        dialog.classList.add('is-fading');
        setTimeout(() => dialog.close(role), 400);
        return;
      }
      button.classList.add('is-picked');
      sparkFrom(button, PEOPLE[role].stocking.spark);
      throughWindow(dialog, role);
    });
    return button;
  }));
  return askInDialog(dialog, value => ROLE_KEYS.includes(value));
}

// The other person's character cannot be chosen.
function askAvatar() {
  const dialog = $('#role');
  const other = otherRole(state.role);
  const taken = avatarOf(other);
  $('[data-role-note]', dialog).textContent = `アバターを選んでね。選ぶのは最初の1回だけだよ`;
  $('[data-role-choices]', dialog).replaceChildren(...AVATAR_KEYS.map(avatar => {
    const button = node('button', 'role-choice');
    button.value = avatar;
    const face = node('span', 'role-face');
    face.append(avatarImage(avatar));
    button.append(face, node('strong', '', AVATARS[avatar].label));
    if (avatar === taken) {
      button.disabled = true;
      button.classList.add('is-taken');
      button.append(node('small', '', `${PEOPLE[other].name}が選択中`));
    }
    return button;
  }));
  return askInDialog(dialog, value => AVATAR_KEYS.includes(value) && value !== taken);
}

// Who is on this device, asked once per browser: the server cannot tell the two apart (they share
// one password). Each person's character is kept with them on the server, so it is asked only the
// first time, on whichever device that is.
async function identify() {
  if (state.role && resetOf(state.role) !== Number(localStorage.getItem(RESET_KEY) ?? 0)) forgetPerson();
  if (!state.role) {
    state.role = await askWho();
    localStorage.setItem(ROLE_KEY, state.role);
    localStorage.setItem(RESET_KEY, String(resetOf(state.role)));
  }
  while (!avatarOf(state.role)) {
    const avatar = await askAvatar();
    // A plan saved before characters could be chosen is kept.
    if (await savePlan({ avatar, plan: state.plans[state.role]?.plan ?? null })) break;
    alert(`${PEOPLE[otherRole(state.role)].name}が先にそのキャラクターを選んでるよ。選び直してね`);
  }
  renderTree();
  greet();
}

// A light hello on each visit: before this person has confirmed their day, and after.
function greet() {
  const greeting = $('[data-greeting]');
  const face = $('[data-greeting-face]', greeting);
  face.replaceChildren(avatarImage(avatarOf(state.role)));
  $('[data-greeting-text]', greeting).textContent =
    `${state.plans[state.role]?.plan ? 'おかえり' : 'こんにちは'}、${PEOPLE[state.role].call}`;
  greeting.hidden = false;
  greeting.classList.remove('is-showing');
  void greeting.offsetWidth;
  greeting.classList.add('is-showing');
}

const resetOf = role => {
  const reset = state.plans[role]?.reset;
  return Number.isInteger(reset) && reset > 0 ? reset : 0;
};

function forgetPerson() {
  state.role = null;
  localStorage.removeItem(ROLE_KEY);
  localStorage.removeItem(RESET_KEY);
}

// "ちがう？" in the greeting: this device is the other person (a wrong tap the first time).
function switchPerson() {
  const greeting = $('[data-greeting]');
  greeting.classList.remove('is-showing');
  greeting.hidden = true;
  forgetPerson();
  identify();
}

// Start the other person over, as on their first visit: their character and confirmed day go, and
// their device asks who is there again. Only on the server: the two share one password, so this is
// offered on one person's screen rather than guarded.
async function startOtherOver() {
  const other = otherRole(state.role);
  if (!confirm(`${PEOPLE[other].call}のキャラクターと確定した一日を消して、初めて開いたときの状態に戻します。よろしいですか？`)) return;
  try {
    const response = await fetch(new URL('api/day-plans', BASE), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'reset-person', role: other })
    });
    const data = await response.json();
    if (!data?.ok) throw new Error(data?.error ?? 'reset failed');
    state.plans = { reindeer: data.plans.reindeer ?? null, snowman: data.plans.snowman ?? null };
  } catch {
    alert('サーバーにつながらないため、はじめからにできませんでした');
    return;
  }
  renderAxes();
  announce(`${PEOPLE[other].call}をはじめからにしました`);
}

async function confirmPlan() {
  const plan = planSnapshot();
  if (!plan) return;
  if (!state.role) await identify();
  const finish = $('[data-finish]');
  finish.disabled = true;
  // Refused only when this person's character changed on the server meanwhile.
  const saving = savePlan({ avatar: avatarOf(state.role), plan });
  saving.then(saved => {
    if (!saved) alert('保存できませんでした。ページを開き直してから、もう一度「確定」を押してね');
  });
  const show = revealIn => {
    finish.disabled = false;
    renderTree();
    openAxes(revealIn);
    announce('確定したよ。ふたりの軸を表示するね');
  };
  if (reduceMotion.matches) {
    await saving;
    show();
    return;
  }
  // A blizzard blows the tree away; the axes take its place in the white-out (once the plan is
  // saved: the snow holds until then) and come out of the snow as it passes.
  let shown = false;
  // A save slower than the snow's longest wait arrives after the axes are up: draw them again.
  saving.then(() => {
    if (!shown) return;
    renderTree();
    if (!$('[data-axes]').hidden) renderAxes();
  });
  await blowBlizzard({ ready: saving, onCover: ({ revealIn }) => { shown = true; show(revealIn); } });
}

// revealIn: after a blizzard, the axes come out of the snow from the left once it has passed.
function openAxes(revealIn = null) {
  renderAxes();
  const axes = $('[data-axes]');
  axes.classList.toggle('is-blown-in', revealIn != null);
  if (revealIn != null) axes.style.setProperty('--reveal-in', `${revealIn}ms`);
  axes.hidden = false;
  document.body.classList.add('is-axes');
  $('[data-axes-back]').focus({ preventScroll: true });
}

function closeAxes() {
  $('[data-axes]').hidden = true;
  document.body.classList.remove('is-axes');
  renderTree();
}

// The time scale runs down the page: minutes to pixels, and the least room between two stops.
const PX_PER_MIN = 1.5;
const MIN_GAP = 66;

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
    return { role, entry, area, avatar: avatarOf(role), stops: meeting ? [meeting, ...computed] : computed };
  });
  const times = rows.flatMap(row => row.stops.map(stop => stop.start));
  const from = Math.floor(((times.length ? Math.min(...times) : 14 * 60) - 20) / 60) * 60;
  const to = Math.ceil(((times.length ? Math.max(...times) : 20 * 60) + 60) / 60) * 60;
  // A little room above the first hour, so its ball is not cut off under the names.
  const y = minutes => 28 + (minutes - from) * PX_PER_MIN;

  const track = $('[data-axes-track]');
  track.replaceChildren();
  track.style.setProperty('--cols', String(rows.length));

  // Who is in each column: held at the top while the day scrolls.
  const head = node('div', 'axes-head');
  head.append(node('span', 'axes-corner'));
  rows.forEach(row => {
    const label = node('div', 'axis-label');
    const face = node('span', 'axis-avatar');
    if (row.avatar) face.append(avatarImage(row.avatar));
    const meta = node('span', 'axis-meta');
    const who = node('span', 'axis-who', PEOPLE[row.role].name);
    if (row.role === state.role) who.append(node('small', '', 'あなた'));
    meta.append(who);
    if (row.area) {
      const chip = node('span', 'axis-area', row.area.name);
      chip.style.setProperty('--area', row.area.color);
      meta.append(chip);
    }
    label.append(face, meta);
    head.append(label);
  });
  track.append(head);

  const body = node('div', 'axes-body');
  for (let minutes = from; minutes <= to; minutes += 60) {
    const tick = node('div', 'tick');
    tick.style.top = `${y(minutes)}px`;
    tick.append(node('span', '', clock(minutes)));
    body.append(tick);
  }

  // Same store, same scene, in both columns: mark it in both.
  const ids = rows.map(row => new Map(row.stops.filter(stop => stop.scene !== 'meeting').map(stop => [stop.scene, stop.item.id])));
  const matches = new Set(SCENE_KEYS.filter(scene => ids[0].get(scene) && ids[0].get(scene) === ids[1]?.get(scene)));
  let bottom = y(to);

  rows.forEach((row, index) => {
    const lane = node('div', 'axis-lane');
    lane.style.gridColumn = String(index + 2);
    lane.style.setProperty('--row', row.avatar ? AVATARS[row.avatar].color : NO_AVATAR_COLOR);
    if (!row.stops.length) {
      lane.append(node('p', 'axis-empty', state.online || row.role === state.role
        ? 'まだツリーを飾っていないよ' : 'まだ届いていないよ（相手の選択は通信が完了すると見られるよ）'));
    }
    let lastY = -Infinity;
    row.stops.forEach(stop => {
      // Keep the time scale, but never let two stops overlap; a move between them needs room for its label.
      const top = Math.max(y(stop.start), lastY + (stop.travel > 0 ? MIN_GAP + 46 : MIN_GAP));
      if (stop.travel > 0) {
        const late = stop.late > LATE_MARGIN;
        const move = node('span', `axis-move${late ? ' is-late' : ''}`, late ? `約${stop.late}分遅れ` : `移動 約${stop.travel}分`);
        move.style.top = `${(lastY + top) / 2}px`;
        lane.append(move);
      }
      lastY = top;
      const item = node('div', `axis-stop${matches.has(stop.scene) ? ' is-match' : ''}`);
      item.style.top = `${top}px`;
      item.style.setProperty('--area', stop.area.color);
      const ball = node('span', 'axis-ball');
      if (stop.scene === 'meeting' || !stop.item.photo) ball.innerHTML = svgIcon(stop.scene === 'meeting' ? 'area' : stop.scene);
      else ball.append(image(stop.item.photo));
      const text = node('span', 'axis-text');
      text.append(node('span', 'axis-time', clock(stop.start)), node('span', 'axis-name', stop.item.name),
        node('span', 'axis-kind', stop.scene === 'meeting' ? '集合' : sceneOf(stop.scene).label));
      item.append(ball, text);
      lane.append(item);
    });
    bottom = Math.max(bottom, lastY + 48);
    body.append(lane);
  });
  body.style.height = `${bottom}px`;
  track.append(body);

  $('[data-axes-clear]').hidden = !(state.role && state.plans[state.role]?.plan);
  const startOver = $('[data-axes-start-over]');
  startOver.hidden = !(state.online && PEOPLE[state.role]?.startsOver);
  if (!startOver.hidden) startOver.textContent = `${PEOPLE[otherRole(state.role)].name}をはじめからにする`;
  const both = rows.every(row => row.stops.length);
  $('[data-axes-note]').innerHTML = both
    ? (matches.size ? `おそろいが<strong>${matches.size}つ</strong>。♥の玉がふたりとも選んだもの` : '選んだ一日を見くらべてみて')
    : '相手が確定すると、となりの列に並ぶよ';
}

// Log out, then show the login page. A form would not do: this page sends no referrer, so a
// form's POST carries "Origin: null" and the server refuses it; fetch sends the real origin.
async function logOut(event) {
  event.currentTarget.disabled = true;
  await fetch(new URL('logout', BASE), { method: 'POST', redirect: 'manual' }).catch(() => {});
  location.replace(new URL('login.html', BASE));
}

function resetAll() {
  state.area = null;
  state.picks = { cafe: null, dinner: null };
  switchStep('area');
  renderTree();
  announce('最初からやり直すね');
}

// ---- Battery -------------------------------------------------------------------------------------

// These CSS animations repaint what they move. The skyline and the tree are SVG pictures, drawn
// again in full (glow and blur filters included) whenever one window blinks, and the targets' glow
// is a painted shadow. Left free they redraw on every frame of the screen (60-120 a second) for as
// long as the page is open, so they are stepped here a few times a second: slow blinks and drifts
// look the same. Snow, stars, meteors and the ornaments' swing only move layers, so they keep
// their own smooth pace. A scene that has faded out has no animations at all (day-skyline.js).
const PACED_ANIMATIONS = new Set([
  'window-blink', 'shimmer', 'train', 'smoke', 'cabin-flicker',
  'twinkle', 'star-blink', 'target-pulse'
]);
const PACED_FPS = 15;
// The town's slow changes (windows over 5-9 seconds, smoke, the river's shimmer) look the same
// at a third of that, and each step repaints the whole town.
const SLOW_PACED = new Set(['window-blink', 'shimmer', 'smoke', 'cabin-flicker']);
const SLOW_EVERY = 3;
// Listing the page's animations is itself work, so the list is made again only this often
// (one that starts in between runs at its own pace until then).
const PACED_GATHER_MS = 1000;

function paceRepaintingAnimations() {
  if (typeof document.getAnimations !== 'function' || !document.timeline) return;
  const starts = new WeakMap();
  let paced = [];
  let gathered = -Infinity;
  // Every paced animation is held still; only the ones that can be seen are stepped (the tree
  // under the two axes, say, cannot).
  const gather = now => {
    gathered = now;
    paced = document.getAnimations().filter(animation => {
      if (!PACED_ANIMATIONS.has(animation.animationName)) return false;
      if (!starts.has(animation)) {
        // Keep its place in the cycle (each one's own delay), then hold it between steps.
        starts.set(animation, now - (animation.currentTime ?? 0));
        animation.pause();
      }
      const target = animation.effect?.target;
      return !target?.checkVisibility || target.checkVisibility({ visibilityProperty: true });
    });
  };
  let count = 0;
  const tick = () => {
    if (document.hidden) return;
    const now = document.timeline.currentTime;
    if (now - gathered >= PACED_GATHER_MS) gather(now);
    const slowToo = count++ % SLOW_EVERY === 0;
    // One whose element lost it since (a class change) is gone: setting its time would bring it
    // back. All are checked before any is moved, as each check after a move restyles the page.
    const live = paced.filter(animation => (slowToo || !SLOW_PACED.has(animation.animationName))
      && animation.playState !== 'idle');
    for (const animation of live) animation.currentTime = now - starts.get(animation);
  };
  tick();
  setInterval(tick, 1000 / PACED_FPS);
}

// ---- Start ---------------------------------------------------------------------------------------

async function start() {
  // First, so logging out works even when the area pages cannot be read.
  $('[data-logout]').addEventListener('click', logOut);
  buildSkylines($('[data-skyline]'));
  paceRepaintingAnimations();
  try {
    await loadAreas();
  } catch (error) {
    $('[data-hint]').textContent = '本文を読み込めませんでした。プレビュー用のサーバーから開いてください。';
    console.error(error);
    return;
  }
  buildTree();
  // The shared stores come with the plans, before the first ornaments are hung (with the listed
  // stores' chosen photos already known).
  await loadListedStores();
  await fetchPlans();
  await shareLocalStores();
  await seedListedStores();
  state.step = STEPS.find(entry => !stepDone(entry.key))?.key ?? 'area';
  // The page under the question is ready (its hint shown), as it comes into view through the window.
  renderTree();
  // Who is here comes before the ornaments: asked on a new device, then a hello.
  await identify();
  measureObstacles();
  spawnStep();
  renderTree();
  wake();

  document.querySelectorAll('[data-reset]').forEach(button => button.addEventListener('click', resetAll));
  $('[data-finish]').addEventListener('click', confirmPlan);
  $('[data-open-axes]').addEventListener('click', () => fetchPlans().then(openAxes));
  $('[data-axes-back]').addEventListener('click', closeAxes);
  $('[data-axes-refresh]').addEventListener('click', () => fetchPlans().then(renderAxes));
  $('[data-axes-clear]').addEventListener('click', clearMyPlan);
  $('[data-greeting-switch]').addEventListener('click', switchPerson);
  $('[data-axes-start-over]').addEventListener('click', startOtherOver);
  $('[data-greeting]').addEventListener('animationend', event => {
    if (event.animationName === 'greet') event.currentTarget.hidden = true;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !$('[data-axes]').hidden && !document.querySelector('dialog[open]')) closeAxes();
  });
  $('#sheet').addEventListener('click', event => { if (event.target === event.currentTarget) event.currentTarget.close(); });
  $('#sheet').addEventListener('close', event => resetSheetScroll(event.currentTarget));

  const form = $('[data-link-form]');
  const input = $('[data-link-input]');
  // The last paste with a store link, with its lines (the field itself drops line breaks).
  let pasted = null;
  // The keyboard closes as soon as the link is in: during the user's own tap or paste, which
  // is when iOS lets a page close it (a blur after the store has loaded may be ignored).
  form.addEventListener('submit', event => {
    event.preventDefault();
    input.blur();
    if (!form.classList.contains('is-busy')) createFromLink(input.value, pasted);
  });
  // Pasting is enough: in the field, or anywhere on the page outside a text field. Only the URL
  // is kept in the field, whatever else was copied with it.
  const onPaste = event => {
    const link = readLink(event.clipboardData?.getData('text'));
    if (!link) return;
    event.preventDefault();
    pasted = link;
    input.value = link.url;
    input.blur();
    if (!form.classList.contains('is-busy')) createFromLink(link.url, link);
  };
  // The field is switched off for now (LINK_FIELD): hidden, and a pasted link makes nothing.
  form.hidden = !LINK_FIELD;
  if (LINK_FIELD) {
    input.addEventListener('paste', onPaste);
    document.addEventListener('paste', event => {
      if (event.target.closest?.('input, textarea')) return;
      onPaste(event);
    });
  }
  window.addEventListener('resize', () => requestAnimationFrame(() => {
    measureObstacles();
    if (!$('[data-axes]').hidden) renderAxes();
  }));
}

start();
