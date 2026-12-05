// Prototype: hang an area on the tree's star and cafe / dinner ornaments on its hooks,
// then confirm to see both people's choices side by side on one time line running down the page.
// Reads the published area fragments; it never writes to them or to the shared schedule.
import { WALK_MAPS } from '../js/walk-map/walk-maps.js';
import { buildSkylines, showSkyline } from './day-skyline.js';
import { blowBlizzard } from './day-blizzard.js';
import { fireplaceArt, WINDOW_GLASS } from './day-room.js';
import { startMeteors } from './day-meteors.js';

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
const DAY = new Date(2026, 11, 23);
// The whole day (area, cafe, dinner) this device last saw the two axes as one for ('' when they
// were last seen as two): the merge plays only when they become one, not on opening them so.
const ONE_SEEN_KEY = 'christmas2026-day-builder-one-seen';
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
  // stocking: their knitted stocking in "自分の靴下を選んでね": its body, heel and toe, the Fair Isle
  // band's ground, stars and zigzags, the name's thread and the lights that drift out when tapped.
  reindeer: { name: 'たくや', call: 'たくやくん', startsOver: true,
    stocking: { base: '#ffc99a', patch: '#ffdf8a', band: '#fff6e6', motif: '#ef8a4c', zig: '#f2bf4a', ink: '#8a4a1c', spark: '#f6b26b' } },
  snowman: { name: 'あかり', call: 'あかりちゃん',
    stocking: { base: '#a9d6f2', patch: '#f7b6cf', band: '#fdf6f9', motif: '#e27fa8', zig: '#6fa8d8', ink: '#5d4a8c', spark: '#f29bbd' } }
};
const ROLE_KEYS = Object.keys(PEOPLE);
// Each character's color, taken from its own picture (the reindeer's red nose, the cookie's bake,
// the elf's lime, the tree's evergreen, the winter sky over the snowman, the bear's pink cheeks).
// They differ in lightness as well as hue, so no two are close, and none is the page's gold.
const AVATARS = {
  reindeer: { label: 'トナカイ', color: '#f7857d' },
  snowman: { label: 'ゆきだるま', color: '#7abdff' },
  elf: { label: 'エルフ', color: '#b8e777' },
  gingerbread: { label: 'ジンジャーマン', color: '#f9aa60' },
  polarbear: { label: 'シロクマ', color: '#f5b9da' },
  tree: { label: 'ツリー', color: '#53bc8d' }
};
const AVATAR_KEYS = Object.keys(AVATARS);
const NO_AVATAR_COLOR = '#9a9cc0';
const ICONS = {
  // The area goes on the tree's star: the same star wherever an area is meant.
  area: '<path d="m12 2.6 2.7 6 6.5.6-4.9 4.3 1.5 6.4L12 16.6l-5.8 3.3 1.5-6.4-4.9-4.3 6.5-.6Z"/>',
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
  listed: [], listedPhotos: new Map(),
  // The axes' ties already drawn since they were opened (each is drawn in once).
  tiesShown: new Set(),
  // The timer that merges the two axes once the ties are drawn.
  oneTimer: 0,
  // The tag of the plans last read (fetchPlans).
  plansTag: null,
  // Hearts just sent or received ('role:id'): the next drawing of the axes brings them in with a pop.
  newHearts: new Set(),
  // Whether the axes were last drawn as one: a store changed on them then parts the one axis.
  wasOne: false
};

function node(tag, className, text) {
  const result = document.createElement(tag);
  if (className) result.className = className;
  if (text) result.textContent = text;
  return result;
}
const svgIcon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
// A name that wraps between its words, not inside them (with CSS word-break: keep-all): a line may
// break after a "・" and where the script changes (東京|ミッドタウン), but not before kana that
// follow (六本木の|イルミネーション). Spaces break as usual.
const SCRIPT_OF = [[/[ぁ-ゖ]/u, 'hira'], [/[ァ-ヺー]/u, 'kata'], [/[\p{Script=Han}々〆]/u, 'han'], [/[A-Za-z0-9]/, 'latin']];
// A word longer than seven full-width letters marks the name "is-long" (set smaller in CSS).
function phrased(className, value) {
  const element = node('span', className);
  let word = '';
  let last = '';
  let longest = 0;
  const put = () => {
    element.append(word);
    // Half-width letters and spaces take about half the room; a space ends a word.
    const widths = word.split(' ').map(part => [...part].reduce((sum, char) => sum + (char.charCodeAt(0) < 0x2000 ? .55 : 1), 0));
    longest = Math.max(longest, ...widths);
  };
  for (const char of String(value)) {
    const kind = SCRIPT_OF.find(([pattern]) => pattern.test(char))?.[1] ?? 'other';
    const breaks = word && (word.endsWith('・') || (kind !== last && !['hira', 'other'].includes(kind) && last !== 'other'));
    if (breaks) { put(); element.append(document.createElement('wbr')); word = ''; }
    word += char;
    last = kind;
  }
  put();
  element.classList.toggle('is-long', longest > 7);
  return element;
}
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
  // The town behind the tree follows the star: the chosen area's, or Tokyo. Over the axes it is
  // the confirmed day's (renderAxes).
  showSkyline($('[data-skyline]'), $('[data-axes]').hidden ? state.area : axesArea());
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
  // The areas (a handful of stars, whose photo shows only inside the star) may hang larger than stores.
  const areas = active.every(b => b.kind === 'area');
  const largest = viewport().width < 600 ? (areas ? 80 : 62) : (areas ? 110 : 84);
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
  markTheirs(bubble);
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
  const entry = state.custom.find(stored => stored.id === item.id);
  try {
    await changeStores({ op: 'remove-store', id: item.id });
  } catch (error) {
    linkStatus(error.message, true);
    return;
  }
  spots.forEach(([x, y]) => pop(x, y, state.areaById.get(item.area).color, 10));
  renderTree();
  // A few seconds to take it back.
  if (entry) showToast(`${item.label}を消したよ`, { duration: 6000, action: { label: '元に戻す', run: () => restoreStore(entry) } });
}

// Put a removed store back among the shared ones, and among the candidates when it is this step's.
async function restoreStore(entry) {
  try {
    await changeStores({ op: 'add-store', store: entry });
  } catch (error) {
    showToast(error.message);
    return;
  }
  const item = state.items.get(entry.id);
  if (item && item.area === state.area && item.scene === state.step && !state.bubbles.some(bubble => bubble.item === item && !bubble.leaving)) {
    addItemBubble(item);
  }
  renderTree();
  showToast(`${item?.label ?? entry.name}を元に戻したよ`);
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

// In a sheet opened on the tree: the other person chose this too (their face, as on the ornament,
// with their name, so the face on the ornament says whose it is).
function sheetTheirs(dialog, theirs) {
  const line = $('[data-sheet-theirs]', dialog);
  line.hidden = !theirs;
  if (!theirs) return;
  const other = otherRole(state.role);
  line.style.setProperty('--c', colorOfRole(other));
  const face = node('span', 'sheet-theirs-face');
  if (avatarOf(other)) face.append(avatarImage(avatarOf(other)));
  line.replaceChildren(face, node('span', '', `${PEOPLE[other].name}も選んでるよ`));
}

function sheetButton(label, onClick, className = 'secondary') {
  const button = node('button', className, label);
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

// An area's sheet: its photo, the day's times there, and what the star brings (skate and lights).
// take: { label, run } when opened from the other person's axis, in place of the tree's buttons.
function openAreaSheet(areaId, take = null) {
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
  sheetTheirs(dialog, !take && state.plans[otherRole(state.role)]?.plan?.area === area.id);
  $('[data-sheet-place]', dialog).textContent = area.meeting
    ? `集合：${area.meeting.name}${area.meeting.time != null ? ` ${clock(area.meeting.time)}` : ''}` : '';
  $('[data-sheet-line]', dialog).textContent = [skate && `スケート：${skate.name}`, lights && `イルミ：${lights.name}`].filter(Boolean).join('／');
  $('[data-sheet-quote]', dialog).hidden = true;
  $('[data-sheet-facts]', dialog).replaceChildren(...(photos.length ? [node('li', '', '写真の出典は元のページに載っています')] : []));
  // The forecast for the day, once it is near (added when it arrives, if the sheet is still this area's).
  weatherFor(area.id).then(weather => {
    if (!weather || !dialog.open || $('[data-sheet-title]', dialog).textContent !== area.name) return;
    $('[data-sheet-facts]', dialog).prepend(node('li', 'sheet-weather', weatherText(weather, area.id)));
  });

  const buttons = [];
  if (take) {
    buttons.push(sheetButton(take.label, () => { dialog.close(); take.run(); }, 'primary'));
    if (take.like) buttons.push(likeButton(dialog, take.like));
  } else if (area.id !== state.area) {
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

function openSheet(item, take = null) {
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
  const theirPlan = state.plans[otherRole(state.role)]?.plan;
  sheetTheirs(dialog, !take && [theirPlan?.cafe?.id, theirPlan?.dinner?.id].includes(item.id));
  $('[data-sheet-place]', dialog).textContent = item.place;
  $('[data-sheet-line]', dialog).textContent = item.line;
  $('[data-sheet-quote]', dialog).hidden = !(item.custom && item.line);
  const facts = [...item.facts];
  if (item.custom && item.km > 3) facts.push(`${area.name}から約${Math.round(item.km)}km離れたお店`);
  $('[data-sheet-facts]', dialog).replaceChildren(...facts.map(fact => node('li', '', fact)));

  const close = then => () => { dialog.close(); then(); };
  const buttons = [];
  if (take) {
    buttons.push(sheetButton(take.label, close(take.run), 'primary'));
    if (take.like) buttons.push(likeButton(dialog, take.like));
  } else if (AUTO_SCENES.includes(item.scene)) {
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
  if (item.custom && !take) {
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
    // The last reply's tag: unchanged plans come back as 304, with nothing to read.
    const response = await fetch(new URL('api/day-plans', BASE), {
      cache: 'no-store', headers: state.plansTag ? { 'If-None-Match': state.plansTag } : {}
    });
    if (response.status === 304) {
      state.online = true;
      return;
    }
    const data = await response.json();
    if (!data?.ok) throw new Error('No plans API');
    state.plans = { reindeer: data.plans.reindeer ?? null, snowman: data.plans.snowman ?? null };
    state.online = true;
    applyStores(data.stores);
    state.seeded = Array.isArray(data.seeded) ? data.seeded : [];
    state.plansTag = response.headers.get('ETag');
  } catch {
    state.plansTag = null;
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
  if (!await askChoice({ title: '自分の軸をクリアする？', text: '確定した一日を消すよ。キャラクターはそのままだよ', yes: 'クリアする' })) return;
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
  const { glass, zoom } = aimAtWindow(dialog);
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

// Where the window's glass is on the screen and how much the room must grow for the glass to cover
// it: the room grows from there (--dx, --dy, --zoom: who-in, who-through). Measured with the room
// standing still.
function aimAtWindow(dialog) {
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
  return { glass, zoom, unit };
}

// The way in, the way out backwards: the window's night covers the screen, then closes in to the
// glass while the room settles back around it (who-night-in, who-settle). The room itself is only
// ever a little larger than it is: grown far, as on the way out, a phone (iPhone) has to draw the
// hand-warped picture again at that size and shows it with pieces missing while it catches up.
// The way out can grow it because it only enlarges what is already drawn. The stockings wait until
// it has stopped, so the way out is measured from the room standing still.
// (The time is only a backstop, in case its end never comes: who-settle itself takes 1.2 seconds.)
const INTO_ROOM_MS = 1500;
function intoRoom(dialog) {
  const { glass, unit } = aimAtWindow(dialog);
  if (!$('.who-night', dialog)) {
    const night = node('div', 'who-night');
    night.setAttribute('aria-hidden', 'true');
    dialog.append(night);
  }
  // Where the night stops: the glass, as insets from the screen's edges.
  const half = { w: WINDOW_GLASS.w * unit / 2, h: WINDOW_GLASS.h * unit / 2 };
  dialog.style.setProperty('--glass-top', `${glass.y - half.h}px`);
  dialog.style.setProperty('--glass-right', `${innerWidth - glass.x - half.w}px`);
  dialog.style.setProperty('--glass-bottom', `${innerHeight - glass.y - half.h}px`);
  dialog.style.setProperty('--glass-left', `${glass.x - half.w}px`);
  // The night carries the window's own light where the window has it (the advent star, the band of
  // the northern lights), so it melts into the drawn window without a seam.
  const star = $('[data-who-star]', dialog).getBoundingClientRect();
  dialog.style.setProperty('--star-x', `${star.left + star.width / 2}px`);
  dialog.style.setProperty('--star-y', `${star.top + star.height / 2}px`);
  dialog.style.setProperty('--star-r', `${star.width / 2}px`);
  dialog.style.setProperty('--aurora-y', `${glass.y - half.h * .25}px`);
  dialog.classList.add('is-entering');
  const done = () => {
    clearTimeout(intoRoom.timer);
    dialog.classList.remove('is-entering');
  };
  clearTimeout(intoRoom.timer);
  intoRoom.timer = setTimeout(done, INTO_ROOM_MS);
  $('.who-body', dialog).addEventListener('animationend', function ended(event) {
    if (event.animationName !== 'who-settle') return;
    event.currentTarget.removeEventListener('animationend', ended);
    done();
  });
}

// The fire's light on the stockings goes up and down with its light on the bricks (fire-glow).
function syncFireLight(dialog) {
  const lights = dialog.getAnimations?.({ subtree: true }).filter(animation => animation.animationName === 'fire-glow') ?? [];
  const time = lights[0]?.currentTime ?? 0;
  for (const light of lights.slice(1)) light.currentTime = time;
}

// The room as it was, for when the question is asked again ("ちがう？").
function resetWhoRoom(dialog) {
  clearTimeout(intoRoom.timer);
  dialog.classList.remove('is-leaving', 'is-fading', 'is-entering');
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

// A stocking's leg and its cuff (viewBox 0 0 124 206): drawn by stockingSvg, and the shape the
// fire's light falls on (who-firelight, a layer of its own so the drawing is not repainted).
const STOCKING_BODY = 'M20 46H80V128C80 138 86 144 96 148L104 152C118 158 122 174 116 186C110 198 94 202 80 196L42 178C26 171 19 157 20 140Z';
const STOCKING_SHAPE = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 124 206'><path d='${STOCKING_BODY}'/><rect x='10' y='18' width='80' height='32' rx='7'/></svg>`)}")`;

// The names embroidered on the cuffs: kana drawn by hand, one thread line per stroke, each in a
// 20 x 20 box (y down). Drawn as lines rather than set in a font, so they look sewn by hand like the
// room around them and show the same on every phone (no font is loaded or needed).
const NAME_STITCHES = {
  'く': ['M14 2.5C10.5 5.6 7.6 8.2 5.2 10.4C8.2 13 11.2 15.6 14.6 18.2'],
  'た': [
    'M3 6.6C5.8 6.4 8.4 6 11 5.4',
    'M7.8 2.2C7.2 8 5.6 13.6 2.8 18.2',
    'M11.2 10.2C13.2 9.7 15.2 9.5 17.2 9.8',
    'M11 14.2C10.8 16.6 12.4 17.8 15 17.7C16 17.7 17 17.5 18.2 17.1'
  ],
  'や': [
    'M2.6 9.8C7 7.8 12 6.5 15.6 7.1C18.6 7.7 18.6 11.1 16 12.5C15 13 13.7 13.1 12.6 12.8',
    'M8.6 3.8C9.7 4.9 10.5 6.1 11 7.5',
    'M5.4 2.6C6.9 8 8.6 13.4 10.4 18.6'
  ],
  'あ': [
    'M4 6.2C7.5 6.1 11 5.7 14.8 5',
    'M8.6 2.2C8 7.6 8.6 13 10.8 17.6',
    'M13.8 8.6C11.6 13.6 8 17.4 5.2 16.6C3 16 3.2 13 5.8 11.4C8.8 9.6 13.8 9.4 16.2 11.4C18.6 13.4 17.6 17.2 13 18.6'
  ],
  'か': [
    'M2.6 8.4C6 7.8 9.4 7.2 12 7.1C13.6 7 14.1 8.2 13.9 10C13.6 13 12.8 16 11.1 18C10.6 18.5 9.8 18.1 9 17.4',
    'M7.8 2.6C7.5 8 6 13.6 3 18.4',
    'M15.6 6.4C17 8 18 10 18.6 12.2'
  ],
  'り': [
    'M5.6 3.4C5 7 5 10.4 6.2 13.4C6.6 12.4 7.2 11.4 8.1 10.6',
    'M13.4 2.8C15.4 5.6 15.8 9.6 14.6 13C13.6 15.6 11.4 17.6 8.6 19'
  ]
};

// A name sewn across the middle of the cuff (x 10-90, y 18-50) in the person's thread, with a faint
// sheen along each stroke.
function embroideredName(name, ink) {
  const size = 19;
  const gap = 1.5;
  const chars = [...name];
  const left = 50 - (chars.length * size + (chars.length - 1) * gap) / 2;
  const strokes = chars.map((char, i) => `<g transform="translate(${left + i * (size + gap)} ${34 - size / 2}) scale(${size / 20})">`
    + `${(NAME_STITCHES[char] ?? []).map(d => `<path d="${d}"/>`).join('')}</g>`).join('');
  return `<g class="who-name" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <g stroke="${ink}" stroke-width="2.4">${strokes}</g>
      <g stroke="#fff" stroke-opacity=".35" stroke-width=".65" transform="translate(-.3 -.35)">${strokes}</g>
    </g>`;
}

// A knitted stocking on a brass hook: a ribbed cuff with the name embroidered on it, a Fair Isle
// band (dots, zigzags, eight-point stars) across the leg, the heel and toe in a second color, and
// knit stitches all over. Both point their toes to the right. Drawn like the room around them
// (day-room.js), warped a little by hand with a brown line a little off the fill, but in their own
// clean, bright colors.
function stockingSvg(role) {
  const { base, patch, band, motif, zig, ink } = PEOPLE[role].stocking;
  const body = STOCKING_BODY;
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
    <g filter="url(#who-hand)">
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
    <path d="${body}" fill="none" stroke="#56443a" stroke-opacity=".5" stroke-width="1.2" transform="translate(.9 -.6)"/>
    <rect x="10" y="18" width="80" height="32" rx="7" fill="#fffaf2"/>
    <g clip-path="url(#cuff-${role})" stroke="#ebe0cf" stroke-width="1.4">${ribs}</g>
    <rect x="10" y="18" width="80" height="32" rx="7" fill="none" stroke="#56443a" stroke-opacity=".45" stroke-width="1.1" transform="translate(.9 -.6)"/>
    </g>
    ${embroideredName(PEOPLE[role].name, ink)}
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
    const light = node('span', 'who-firelight');
    light.setAttribute('aria-hidden', 'true');
    light.style.setProperty('--shape', STOCKING_SHAPE);
    button.append(light);
    // The stocking gives a little under the finger as soon as it touches (not only once it lifts).
    button.addEventListener('pointerdown', () => button.classList.add('is-pressed'));
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
      button.addEventListener(type, () => button.classList.remove('is-pressed'));
    }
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
  const answer = askInDialog(dialog, value => ROLE_KEYS.includes(value));
  if (!reduceMotion.matches) intoRoom(dialog);
  syncFireLight(dialog);
  // The room covers the page now, so the page can be there when the room goes out through the window.
  revealPage();
  return answer;
}

// The tree stays out of sight until it is known who is here: the room comes first on a new device.
function revealPage() {
  document.body.classList.remove('is-identifying');
}

// The other person's character cannot be chosen.
function askAvatar() {
  const dialog = $('#role');
  const other = otherRole(state.role);
  const taken = avatarOf(other);
  $('[data-role-note]', dialog).textContent = '枠の色が、ふたりの軸でのあなたの色になるよ。あとから選び直せるよ';
  $('[data-role-choices]', dialog).replaceChildren(...avatarChoices({ taken }));
  $('[data-role-cancel]', dialog).hidden = true;
  return askInDialog(dialog, value => AVATAR_KEYS.includes(value) && value !== taken);
}

// Who is on this device, asked once per browser: the server cannot tell the two apart (they share
// one password). Each person's character is kept with them on the server, so it is asked only the
// first time, on whichever device that is.
// A device that does not know who it is has the room open already (asked: its answer to come).
async function identify(asked = null) {
  if (state.role && resetOf(state.role) !== Number(localStorage.getItem(RESET_KEY) ?? 0)) forgetPerson();
  if (!state.role) {
    state.role = await (asked ?? askWho());
    localStorage.setItem(ROLE_KEY, state.role);
    localStorage.setItem(RESET_KEY, String(resetOf(state.role)));
  }
  while (!avatarOf(state.role)) {
    const avatar = await askAvatar();
    // A plan saved before characters could be chosen is kept.
    if (await savePlan({ avatar, plan: state.plans[state.role]?.plan ?? null })) break;
    await askChoice({ title: 'そのキャラクターは選ばれちゃった', text: `${PEOPLE[otherRole(state.role)].name}が先にそのキャラクターを選んでるよ。選び直してね`, yes: '選び直す', no: null });
  }
  revealPage();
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
  if (!await askChoice({
    title: `${PEOPLE[other].name}をはじめからにする？`,
    text: `${PEOPLE[other].call}のキャラクターと確定した一日を消して、初めて開いたときの状態に戻すよ`,
    yes: 'はじめからにする'
  })) return;
  try {
    const response = await fetch(new URL('api/day-plans', BASE), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'reset-person', role: other })
    });
    const data = await response.json();
    if (!data?.ok) throw new Error(data?.error ?? 'reset failed');
    state.plans = { reindeer: data.plans.reindeer ?? null, snowman: data.plans.snowman ?? null };
  } catch {
    showToast('はじめからにできなかったよ', { sub: 'サーバーにつながらないみたい' });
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
    if (!saved) showToast('保存できなかったよ', { sub: 'ページを開き直してから、もう一度「確定」を押してね', duration: 6000 });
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
  state.tiesShown.clear();
  state.wasOne = false;
  const axes = $('[data-axes]');
  // Before drawing: the merge waits for the snow as the ties do.
  axes.classList.toggle('is-blown-in', revealIn != null);
  if (revealIn != null) axes.style.setProperty('--reveal-in', `${revealIn}ms`);
  renderAxes();
  axes.hidden = false;
  document.body.classList.add('is-axes');
  schedulePoll();
  $('[data-axes-back]').focus({ preventScroll: true });
}

function closeAxes() {
  $('[data-axes]').hidden = true;
  $('[data-axes-weather]').hidden = true;
  schedulePoll();
  document.body.classList.remove('is-axes');
  renderTree();
}

// ---- Taking the other person's choices -----------------------------------------------------------

// What this tree can take from the other person's confirmed day: their area, and their cafe and
// dinner while those stores are still among the shared ones (null for one that is not).
function otherChoices() {
  const plan = state.role ? state.plans[otherRole(state.role)]?.plan : null;
  if (!plan || !state.areaById.has(plan.area)) return null;
  const known = (snapshot, scene) => {
    const item = snapshot && state.items.get(snapshot.id);
    return item?.scene === scene ? item : null;
  };
  return { area: plan.area, cafe: known(plan.cafe, 'cafe'), dinner: known(plan.dinner, 'dinner') };
}

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

// Take some of the other person's choices onto this tree ({ area, cafe, dinner }, any of them): the
// tree comes back and they fly to it one by one, the same as hanging them by hand. Confirming is
// left to this person. A bare tree first takes this person's own confirmed day, so that only what
// is taken changes.
async function takeFromOther(take) {
  const mine = state.plans[state.role]?.plan;
  // Stores of this person's own confirmed area change their day here on the axes (the star stays,
  // so nothing else comes off); only a new star goes back to the tree.
  const storesOnly = mine && (take.area ?? take.cafe?.area ?? take.dinner?.area) === mine.area;
  if (storesOnly) {
    const change = Object.fromEntries(['cafe', 'dinner'].filter(scene => take[scene] && take[scene].id !== mine[scene]?.id)
      .map(scene => [scene, take[scene]]));
    const other = otherRole(state.role);
    if (!Object.keys(change).length) {
      showToast('もうおそろいだよ', { face: avatarOf(other) });
      return;
    }
    if (await changeMine(change)) {
      afterChange(() => showToast(`${PEOPLE[other].call}から${Object.keys(change).map(scene => sceneOf(scene).label).join('と')}をもらったよ`, { face: avatarOf(other) }));
    }
    return;
  }
  if (!state.area && mine && state.areaById.has(mine.area)) {
    state.area = mine.area;
    for (const scene of ['cafe', 'dinner']) {
      const item = mine[scene] && state.items.get(mine[scene].id);
      state.picks[scene] = item?.scene === scene && item.area === mine.area ? item.id : null;
    }
  }
  const area = take.area ?? take.cafe?.area ?? take.dinner?.area;
  // Stores belong to their area: a new star takes this tree's stores of the old one off, unless
  // they are being replaced anyway. Ask before that.
  const lost = area === state.area ? []
    : ['cafe', 'dinner'].map(pickOf).filter(item => item && !take[item.scene] && item.area !== area);
  const areaName = state.areaById.get(area).name;
  if (lost.length && !await askChoice({
    title: `星が${areaName}に変わるよ`,
    text: `ツリーには${areaName}のお店しかかけられないから、いまの${lost.map(item => sceneOf(item.scene).label).join('と')}は外れちゃうよ。それでももらう？`,
    art: takeArt(area, take, lost)
  })) return;

  const steps = [];
  if (area !== state.area) steps.push('area');
  for (const scene of ['cafe', 'dinner']) if (take[scene] && state.picks[scene] !== take[scene].id) steps.push(scene);
  const other = otherRole(state.role);
  const face = avatarOf(other);
  const names = steps.map(key => key === 'area' ? '★' : sceneOf(key).label).join('と');
  // The whole day (star, cafe and dinner) is said in fewer words.
  const whole = steps.length === 3;
  // Say where this goes before going there: the note stays over the axes, then over the tree.
  showToast(!steps.length ? 'もうツリーにかかっているよ'
    : whole ? `${PEOPLE[other].call}の候補をまるごともらうね` : `${PEOPLE[other].call}から${names}をもらうね`,
    { sub: 'ツリーに戻るよ', face, duration: 0 });
  // Nothing else is taken meanwhile.
  $('[data-axes]').inert = true;
  await pause(reduceMotion.matches ? 900 : 1400);
  await leaveAxes();
  if (!steps.length) {
    // The step's candidates again, for a tree that has just taken this person's own day.
    switchStep(state.step);
    renderTree();
    showToast('もうツリーにかかっているよ', { face });
    return;
  }
  showToast(whole ? 'もらった候補をかけるね' : `${PEOPLE[other].call}からもらった${names}をかけるね`, { face, duration: 0 });
  // The tree shows first; then each goes up from among that step's candidates (or comes in from above).
  await pause(reduceMotion.matches ? 0 : 450);
  for (const key of steps) {
    clearTimeout(state.advanceTimer);
    if (state.step !== key) {
      switchStep(key);
      renderTree();
    }
    if (key === 'area') {
      const bubble = state.bubbles.find(entry => entry.kind === 'area' && entry.area === area && !entry.leaving);
      chooseArea(area, bubble ?? addAreaBubble(state.areaById.get(area)));
    } else {
      const item = take[key];
      placeItem(item, state.bubbles.find(entry => entry.item === item && !entry.leaving) ?? addItemBubble(item));
    }
    // A hang finishes within its flight (flyTo's timer).
    await pause(reduceMotion.matches ? 60 : 900);
  }
  const next = STEPS.find(entry => !stepDone(entry.key));
  showToast(whole ? 'ぜんぶかけたよ' : `${names}をかけたよ`, { sub: next ? `あとは${next.label}を選んでね` : 'よければ「確定」してね', face, duration: 4200 });
}

// Change this person's confirmed day from the axes ({ cafe, dinner }: items of its area): saved at
// once (it stays confirmed), the tree kept in step, the axes drawn again (a new tie draws itself).
async function changeMine(change) {
  const mine = state.plans[state.role]?.plan;
  if (!mine) return false;
  const plan = { ...mine };
  for (const [scene, item] of Object.entries(change)) plan[scene] = snapshotOf(item);
  const saved = await savePlan({ avatar: avatarOf(state.role), plan });
  if (!saved) {
    showToast('保存できなかったよ', { sub: 'ページを開き直してから、もう一度ためしてね' });
    renderAxes();
    return false;
  }
  state.area = plan.area;
  for (const scene of ['cafe', 'dinner']) {
    const item = state.items.get(plan[scene].id);
    state.picks[scene] = item?.scene === scene ? item.id : null;
  }
  // The tree's candidates again (unseen under the axes): the new pick is not among them.
  switchStep(state.step);
  renderTree();
  renderAxes();
  return true;
}

// A note about a change made on the axes, once the one axis (if it is coming apart) has parted:
// shown at once it would sit over the heart going back into the line.
function afterChange(show) {
  const parting = $('[data-axes-track]').querySelector('.axis-unwind');
  if (parting) setTimeout(show, SPLIT_AT + 900); else show();
}

// Choosing this person's cafe or dinner on the axes: the area's candidates in a list, the one now
// chosen marked, and the other person's choice too. A row chooses; "くわしく" shows its sheet.
function openPicker(scene) {
  const mine = state.plans[state.role]?.plan;
  const area = mine && state.areaById.get(mine.area);
  if (!area) return;
  const theirs = state.plans[otherRole(state.role)]?.plan?.[scene]?.id;
  const dialog = $('#pick');
  dialog.style.setProperty('--area', area.color);
  $('[data-pick-meta]', dialog).textContent = `${area.name} · ${sceneOf(scene).label}`;
  $('[data-pick-title]', dialog).textContent = `${sceneOf(scene).label}を選ぶ`;
  const choose = item => {
    dialog.close();
    if (item.id !== mine[scene]?.id) changeMine({ [scene]: item }).then(saved => {
      if (saved) afterChange(() => showToast(`${sceneOf(scene).label}を${item.label}にしたよ`));
    });
  };
  const items = [...state.items.values()].filter(item => item.custom && item.scene === scene && item.area === area.id);
  $('[data-pick-list]', dialog).replaceChildren(...items.map(item => {
    const current = item.id === mine[scene]?.id;
    const row = node('li', `pick-row${current ? ' is-current' : ''}`);
    const pick = node('button', 'pick-choose');
    pick.type = 'button';
    const ball = node('span', 'pick-ball');
    if (item.photo) ball.append(image(item.photo)); else ball.innerHTML = svgIcon(scene);
    const text = node('span', 'pick-text');
    text.append(node('strong', '', item.name), node('small', '', [item.rating ? `★${item.rating.toFixed(2)}` : '', item.place].filter(Boolean).join(' · ')));
    pick.append(ball, text);
    const tags = node('span', 'pick-tags');
    if (current) tags.append(node('span', 'pick-tag is-mine', 'いまの'));
    if (item.id === theirs) {
      const tag = node('span', 'pick-tag is-theirs', `${PEOPLE[otherRole(state.role)].name}も選んでるよ`);
      tag.style.setProperty('--c', colorOfRole(otherRole(state.role)));
      tags.prepend(tag);
    }
    if (tags.childElementCount) pick.append(tags);
    pick.addEventListener('click', () => choose(item));
    const more = node('button', 'pick-more', 'くわしく');
    more.type = 'button';
    more.addEventListener('click', () => openSheet(item, { label: current ? 'いまのお店' : 'これにする', run: () => choose(item) }));
    row.append(pick, more);
    return row;
  }));
  dialog.showModal();
  dialog.scrollTop = 0;
}

// The ask dialog's picture for taking: what comes off the tree, and what comes onto it.
function takeArt(areaId, take, lost) {
  const area = state.areaById.get(areaId);
  const piece = (item, className = '') => {
    const color = state.areaById.get(item?.area ?? areaId).color;
    const wrap = node('span', `ask-piece ${className}`.trim());
    const ball = node('span', 'ask-ball');
    ball.style.setProperty('--area', color);
    if (!item) ball.innerHTML = svgIcon('area');
    else if (item.photo) ball.append(image(item.photo));
    else ball.innerHTML = svgIcon(item.scene);
    wrap.append(ball, node('small', '', item ? item.label ?? item.name : area.name));
    return wrap;
  };
  const group = (className, caption, pieces) => {
    const result = node('div', `ask-group ${className}`);
    const row = node('div', 'ask-row');
    row.append(...pieces);
    result.append(row, node('p', 'ask-caption', caption));
    return result;
  };
  const arrow = node('span', 'ask-arrow');
  arrow.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6"/></svg>';
  return [
    group('is-lose', 'はずれる', lost.map(item => piece(item, 'is-lost'))),
    arrow,
    group('is-get', 'もらう', [piece(null, 'is-star'), ...['cafe', 'dinner'].filter(scene => take[scene]).map(scene => piece(take[scene]))])
  ];
}

// ---- Asking and telling --------------------------------------------------------------------------

// A yes-or-no question in the page's own look (not the browser's confirm). Resolves true for yes;
// Escape, a tap outside or the other button is no.
function askChoice({ title, text, art = [], yes = 'もらう', no = 'やめておく' }) {
  const dialog = $('#ask');
  const picture = $('[data-ask-art]', dialog);
  picture.replaceChildren(...art);
  picture.hidden = !art.length;
  $('[data-ask-title]', dialog).textContent = title;
  $('[data-ask-text]', dialog).textContent = text;
  $('[data-ask-yes]', dialog).textContent = yes;
  // no: null asks nothing (a notice with one button).
  $('[data-ask-no]', dialog).hidden = no === null;
  if (no !== null) $('[data-ask-no]', dialog).textContent = no;
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise(resolve => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'yes'), { once: true });
  });
}

// A short note at the top, over the tree or the axes, with a face when it is about someone.
// duration 0 keeps it until the next note.
let toastTimer = 0;
// action: { label, run } adds a button (an undo).
function showToast(text, { sub = '', face = null, duration = 3200, action = null } = {}) {
  const toast = $('[data-toast]');
  clearTimeout(toastTimer);
  $('[data-toast-face]', toast).replaceChildren(...(face ? [avatarImage(face)] : []));
  $('[data-toast-text]', toast).textContent = text;
  $('[data-toast-sub]', toast).textContent = sub;
  const button = $('[data-toast-action]', toast);
  button.hidden = !action;
  button.onclick = action ? () => { toast.classList.remove('is-shown'); action.run(); } : null;
  if (action) button.textContent = action.label;
  toast.classList.toggle('has-action', Boolean(action));
  toast.classList.add('is-shown');
  if (duration) toastTimer = setTimeout(() => toast.classList.remove('is-shown'), duration);
}

// Back from the axes to the tree with a short crossing: the axes sink away, the tree rises.
async function leaveAxes() {
  const axes = $('[data-axes]');
  if (axes.hidden) {
    axes.inert = false;
    return;
  }
  if (!reduceMotion.matches) {
    axes.classList.add('is-leaving');
    await pause(380);
    axes.classList.remove('is-leaving');
  }
  closeAxes();
  axes.inert = false;
  document.body.classList.add('is-back');
  setTimeout(() => document.body.classList.remove('is-back'), 600);
}

// ---- Dragging on the axes ------------------------------------------------------------------------

// The other person's ornament dragged onto this person's own axis is taken, as one is hung on the
// tree by dragging; a tap (no move) still opens its sheet. While it is held, this person's axis is
// marked and a dashed line runs to the ornament of the same kind there.
function startAxisDrag(event, { ball, scene, run, hold = null }) {
  if (event.button > 0) return;
  const lane = $('.axis-lane.is-left');
  if (!lane) return;
  const target = lane.querySelector(`.axis-stop[data-scene="${scene}"] .axis-ball`);
  const start = { x: event.clientX, y: event.clientY };
  const lift = event.pointerType !== 'mouse' ? -46 : 0;
  const listening = new AbortController();
  let ghost = null;
  let guide = null;
  let at = start;
  ball.setPointerCapture(event.pointerId);
  // Held still a moment: a heart instead of a drag. A ring fills round the ornament meanwhile (it
  // shows only after a short moment, so a tap does not flash it).
  const charge = hold ? chargeRing(ball) : null;
  const holding = hold && setTimeout(() => {
    listening.abort();
    charge?.remove();
    state.suppressClickUntil = performance.now() + 700;
    hold();
  }, HOLD_MS);

  const over = point => {
    const rect = lane.getBoundingClientRect();
    return point.x > rect.left - 16 && point.x < rect.right + 28 && point.y > rect.top && point.y < rect.bottom;
  };
  const aim = point => {
    if (target) return targetCenter(target);
    const rect = lane.getBoundingClientRect();
    return { x: rect.right - 25.6, y: point.y };
  };
  const place = (point, scale = 1.12) => {
    ghost.style.transform = `translate(${point.x}px, ${point.y}px) translate(-50%, -50%) scale(${scale})`;
  };
  const move = moved => {
    if (moved.pointerId !== event.pointerId) return;
    if (!ghost) {
      if (Math.hypot(moved.clientX - start.x, moved.clientY - start.y) <= DRAG_THRESHOLD) return;
      clearTimeout(holding);
      charge?.remove();
      ghost = node('div', `axis-ghost${scene === 'meeting' ? ' is-area' : ''}`);
      ghost.style.setProperty('--area', getComputedStyle(ball).getPropertyValue('--area'));
      ghost.append(ball.cloneNode(true));
      guide = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      guide.setAttribute('class', 'guide axis-guide');
      guide.setAttribute('aria-hidden', 'true');
      guide.innerHTML = '<path d=""/>';
      document.body.append(guide, ghost);
      ball.classList.add('is-lifted');
      lane.classList.add('is-drop-target');
      target?.closest('.axis-stop').classList.add('is-target');
    }
    at = { x: moved.clientX, y: moved.clientY + lift };
    place(at);
    const near = over(at);
    lane.classList.toggle('is-near', near);
    target?.closest('.axis-stop').classList.toggle('is-near', near);
    const to = aim(at);
    guide.firstChild.setAttribute('d', `M${at.x} ${at.y}L${to.x} ${to.y}`);
  };
  const end = async (ended, cancelled) => {
    if (ended.pointerId !== event.pointerId) return;
    clearTimeout(holding);
    charge?.remove();
    listening.abort();
    if (!ghost) return;
    // The click that follows the drag must not open the sheet.
    state.suppressClickUntil = performance.now() + 400;
    const drop = !cancelled && over(at);
    lane.classList.remove('is-drop-target', 'is-near');
    target?.closest('.axis-stop').classList.remove('is-target', 'is-near');
    guide.remove();
    const to = drop ? aim(at) : targetCenter(ball);
    if (!reduceMotion.matches) {
      await ghost.animate([
        { transform: ghost.style.transform },
        { transform: `translate(${to.x}px, ${to.y}px) translate(-50%, -50%) scale(${drop ? .9 : 1})`, opacity: drop ? 1 : .6 }
      ], { duration: drop ? 240 : 300, easing: 'cubic-bezier(.3, .8, .3, 1)' }).finished.catch(() => {});
    }
    ghost.remove();
    ball.classList.remove('is-lifted');
    if (drop) {
      if (target) bounce(target);
      run();
    }
  };
  ball.addEventListener('pointermove', move, { signal: listening.signal });
  ball.addEventListener('pointerup', ended => end(ended, false), { signal: listening.signal });
  ball.addEventListener('pointercancel', ended => end(ended, true), { signal: listening.signal });
}

// ---- The other person's changes ------------------------------------------------------------------

// How often the plans are read again: often over the axes (where the other person's changes show),
// seldom over the tree, never while the page is hidden.
const POLL_MS = 15000;
const POLL_TREE_MS = 45000;
// A heart, drawn the same on every device (a ♥ character may become an emoji).
const HEART_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-4.5-9.3-9.2C1.2 8.6 3.1 5 6.6 5c2.1 0 3.6 1.2 5.4 3.2C13.8 6.2 15.3 5 17.4 5c3.5 0 5.4 3.6 3.9 6.8C19 16.5 12 21 12 21Z"/></svg>';
// The little lights a heart throws off as it lands: where each goes, and its size.
const LIKE_SPARKS = [[-17, -15, 5], [3, -21, 4], [18, -10, 5], [-20, 6, 4], [16, 10, 3], [-4, 15, 4]];
const colorOfRole = role => AVATARS[avatarOf(role)]?.color ?? NO_AVATAR_COLOR;

// The ring that fills round the other person's ornament while it is held for a heart.
function chargeRing(ball) {
  const ring = node('span', 'like-charge');
  ring.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47" pathLength="1"/></svg>';
  ring.style.setProperty('--heart', colorOfRole(state.role));
  ball.append(ring);
  return ring;
}

// The ornament held long enough: it gives a little under the finger and a ring of one's color
// spreads from it (and a phone that can, buzzes once).
function pressBall(ball) {
  navigator.vibrate?.(12);
  if (reduceMotion.matches) return;
  ball.classList.remove('is-pressed');
  void ball.offsetWidth;
  ball.classList.add('is-pressed');
  const wave = node('span', 'like-wave');
  wave.style.setProperty('--heart', colorOfRole(state.role));
  ball.append(wave);
  wave.addEventListener('animationend', () => wave.remove());
}

// A heart taken back shrinks away before the axes are drawn without it.
async function shrinkHeart(id) {
  const heart = $(`.axis-lane.is-right .axis-like[data-like-id="${id}"]`);
  if (!heart || reduceMotion.matches) return;
  await heart.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(0)', opacity: 0 }],
    { duration: 220, easing: 'cubic-bezier(.5, 0, .75, 0)', fill: 'forwards' }).finished.catch(() => {});
}

// A new heart (sent or received) flies from its sender's face in the names above to the ornament,
// on a low arc, then lands: it springs a little past its size and throws off a few lights.
function deliverHeart(heart) {
  const land = () => {
    heart.classList.remove('is-arriving');
    heart.classList.add('is-new');
    LIKE_SPARKS.forEach(([x, y, size], i) => {
      const spark = node('span', `like-spark${i % 3 === 1 ? ' is-star' : ''}`);
      spark.style.setProperty('--x', `${x}px`);
      spark.style.setProperty('--y', `${y}px`);
      spark.style.setProperty('--s', `${size}px`);
      heart.append(spark);
    });
  };
  const face = $(`.axis-label[data-role="${heart.dataset.from}"] .axis-avatar`);
  if (reduceMotion.matches || !face) {
    land();
    return;
  }
  const a = face.getBoundingClientRect();
  const b = heart.getBoundingClientRect();
  const from = { x: a.left + a.width / 2, y: a.top + a.height / 2 };
  const to = { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  const lift = Math.min(90, Math.hypot(to.x - from.x, to.y - from.y) * .35);
  const control = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - lift };
  const flyer = node('span', 'like-flyer');
  flyer.innerHTML = HEART_SVG;
  flyer.style.setProperty('--heart', heart.style.getPropertyValue('--heart'));
  document.body.append(flyer);
  const frames = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    const e = t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    const x = (1 - e) ** 2 * from.x + 2 * (1 - e) * e * control.x + e * e * to.x;
    const y = (1 - e) ** 2 * from.y + 2 * (1 - e) * e * control.y + e * e * to.y;
    return { offset: t, transform: `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${(.7 + .45 * Math.sin(Math.PI * t)).toFixed(3)})` };
  });
  flyer.animate(frames, { duration: 420, easing: 'linear' }).finished.catch(() => {}).then(() => {
    flyer.remove();
    land();
  });
}

// Choosing one's character again, from the two axes only: the characters, each framed in its own
// color (the color one's axis takes), the one now held marked, the other person's not to be had.
async function chooseAvatarAgain() {
  const mine = avatarOf(state.role);
  const taken = avatarOf(otherRole(state.role));
  if (!mine) return;
  const dialog = $('#role');
  $('[data-role-note]', dialog).textContent = '枠の色が、ふたりの軸でのあなたの色になるよ';
  $('[data-role-choices]', dialog).replaceChildren(...avatarChoices({ current: mine, taken }));
  const cancel = $('[data-role-cancel]', dialog);
  cancel.hidden = false;
  dialog.returnValue = '';
  dialog.showModal();
  const value = await new Promise(resolve => dialog.addEventListener('close', () => resolve(dialog.returnValue), { once: true }));
  cancel.hidden = true;
  if (!AVATAR_KEYS.includes(value) || value === mine || value === taken) return;
  if (state.online) {
    try {
      const response = await fetch(new URL('api/day-plans', BASE), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ op: 'change-avatar', role: state.role, from: mine, avatar: value })
      });
      const data = await response.json();
      if (data?.plans) state.plans = { reindeer: data.plans.reindeer ?? null, snowman: data.plans.snowman ?? null };
      if (!data?.ok) throw new Error(data?.error ?? '');
    } catch (error) {
      showToast('キャラを変えられなかったよ', { sub: error.message || 'サーバーにつながらないみたい' });
      renderAxes();
      return;
    }
  } else {
    state.plans = { ...state.plans, [state.role]: { ...state.plans[state.role], avatar: value } };
    const local = loadJSON(LOCAL_PLANS_KEY, {});
    local[state.role] = state.plans[state.role];
    saveJSON(LOCAL_PLANS_KEY, local);
  }
  renderAxes();
  renderTree();
  showToast(`キャラを${AVATARS[value].label}にしたよ`, { face: value });
}

// The characters to choose from, each framed in its own color.
function avatarChoices({ current = null, taken = null }) {
  const other = otherRole(state.role);
  return AVATAR_KEYS.map(avatar => {
    const button = node('button', `role-choice${avatar === current ? ' is-current' : ''}`);
    button.value = avatar;
    button.style.setProperty('--c', AVATARS[avatar].color);
    const face = node('span', 'role-face');
    face.append(avatarImage(avatar));
    button.append(face, node('strong', '', AVATARS[avatar].label));
    if (avatar === taken) {
      button.disabled = true;
      button.classList.add('is-taken');
      button.append(node('small', '', `${PEOPLE[other].name}が選択中`));
    } else if (avatar === current) {
      button.append(node('small', '', 'いまのキャラ'));
    }
    return button;
  });
}
const HOLD_MS = 550;
let polling = false;
let polledMinute = -1;
let pollTimer = 0;

function schedulePoll() {
  clearTimeout(pollTimer);
  if (document.hidden) return;
  pollTimer = setTimeout(async () => {
    await pollPlans();
    schedulePoll();
  }, $('[data-axes]').hidden ? POLL_TREE_MS : POLL_MS);
}

// Read the plans again (quietly) and say what the other person changed: a new choice, a confirmed
// or cleared day, a heart received. The axes are drawn again when anything shown changed (and each
// minute on 12/23 itself); the tree marks the other person's choices again. Not while a sheet or
// question is open or something is held: the next round picks it up.
async function pollPlans() {
  if (polling || document.hidden || !state.role || state.drag || $('.axis-ghost') || document.querySelector('dialog[open]')) return;
  polling = true;
  const other = otherRole(state.role);
  const before = JSON.stringify(state.plans);
  const theirsBefore = state.plans[other];
  try {
    await fetchPlans();
  } finally {
    polling = false;
  }
  const theirs = state.plans[other];
  const changed = JSON.stringify(state.plans) !== before;
  // Hearts the other person has just sent for this person's choices: they pop in on the axes.
  const hearts = (theirs?.likes ?? []).filter(id => !(theirsBefore?.likes ?? []).includes(id) && myChoiceIds().includes(id));
  hearts.forEach(id => state.newHearts.add(`${other}:${id}`));
  const minute = Math.floor(nowDate().getTime() / 60000);
  const axesOpen = !$('[data-axes]').hidden;
  if (axesOpen && (changed || (isTheDay(nowDate()) && minute !== polledMinute))) renderAxes();
  polledMinute = minute;
  if (!axesOpen && changed) {
    renderTree();
    state.bubbles.forEach(markTheirs);
  }
  const said = describeChange(theirsBefore?.plan, theirs?.plan);
  const face = avatarOf(other);
  const newFace = theirsBefore?.avatar && theirs?.avatar && theirs.avatar !== theirsBefore.avatar;
  if (said) showToast(`${PEOPLE[other].name}が${said}`, { face });
  else if (newFace) showToast(`${PEOPLE[other].name}がキャラを${AVATARS[theirs.avatar]?.label ?? ''}に変えたよ`, { face });
  else {
    if (hearts.length) showToast(`${PEOPLE[other].name}から♥が届いたよ`, { sub: hearts.map(choiceLabel).join('と'), face });
  }
}

// What changed between two of the other person's plans, said short ('' for nothing).
function describeChange(before, after) {
  if (!before && after) return '一日を確定したよ';
  if (before && !after) return '軸をクリアしたよ';
  if (!before || !after) return '';
  if (before.area !== after.area) return `★を${state.areaById.get(after.area)?.name ?? ''}に変えたよ`;
  const scenes = ['cafe', 'dinner'].filter(scene => before[scene]?.id !== after[scene]?.id);
  return scenes.length ? `${scenes.map(scene => sceneOf(scene).label).join('と')}を変えたよ` : '';
}

const myChoiceIds = () => {
  const plan = state.plans[state.role]?.plan;
  return plan ? [plan.area, plan.cafe?.id, plan.dinner?.id].filter(Boolean) : [];
};
const choiceLabel = id => {
  const plan = state.plans[state.role]?.plan;
  if (id === plan?.area) return '★';
  return ['cafe', 'dinner'].filter(scene => plan?.[scene]?.id === id).map(scene => sceneOf(scene).label)[0] ?? '';
};

// ---- Hearts and bookings -------------------------------------------------------------------------

const marksOf = (role, kind) => state.plans[role]?.[kind] ?? [];
const likedBy = (role, id) => Boolean(role) && marksOf(role, 'likes').includes(id);
const reservedBy = id => ROLE_KEYS.filter(role => marksOf(role, 'reserved').includes(id));

// Set one of this person's marks ('likes' or 'reserved'): shown at once, then kept by the server
// (or on this device without it).
async function sendMark(kind, id, on) {
  const role = state.role;
  const entry = state.plans[role];
  if (!role || !entry) return false;
  const list = (entry[kind] ?? []).filter(item => item !== id);
  state.plans = { ...state.plans, [role]: { ...entry, [kind]: on ? [...list, id] : list } };
  if (!state.online) {
    const local = loadJSON(LOCAL_PLANS_KEY, {});
    local[role] = state.plans[role];
    saveJSON(LOCAL_PLANS_KEY, local);
    return true;
  }
  try {
    const response = await fetch(new URL('api/day-plans', BASE), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'mark', role, kind, id, on })
    });
    const data = await response.json();
    if (data?.plans) state.plans = { reindeer: data.plans.reindeer ?? null, snowman: data.plans.snowman ?? null };
    return Boolean(data?.ok);
  } catch {
    return false;
  }
}

// A heart for one of the other person's choices (or taken back): a long press on their ornament,
// or the button in its sheet. A small burst of hearts rises from the ornament.
async function toggleLike(id, ball = null) {
  const on = !likedBy(state.role, id);
  if (ball) pressBall(ball);
  if (!on) await shrinkHeart(id);
  const saved = await sendMark('likes', id, on);
  // The heart comes onto their ornament with a pop (renderAxes).
  if (saved && on) state.newHearts.add(`${state.role}:${id}`);
  if (!$('[data-axes]').hidden) renderAxes();
  const other = otherRole(state.role);
  showToast(!saved ? '送れなかったよ' : on ? `${PEOPLE[other].name}に♥を送ったよ` : '♥を取り消したよ', { face: on && saved ? avatarOf(other) : null });
}

function likeButton(dialog, id) {
  const liked = likedBy(state.role, id);
  return sheetButton(liked ? '♥ 送ったよ（取り消す）' : '♡ いいねを送る', () => {
    dialog.close();
    toggleLike(id);
  }, `secondary like-button${liked ? ' is-liked' : ''}`);
}

// The other person's choice marked on the tree's candidates (a small face on the ornament).
function markTheirs(bubble) {
  const plan = state.plans[otherRole(state.role)]?.plan;
  const theirs = Boolean(plan) && (bubble.kind === 'area' ? plan.area === bubble.area
    : [plan.cafe?.id, plan.dinner?.id].includes(bubble.item?.id));
  bubble.element.classList.toggle('is-theirs', theirs);
  let badge = bubble.element.querySelector('.bubble-theirs');
  if (theirs && !badge) {
    badge = node('span', 'bubble-theirs');
    badge.style.setProperty('--c', colorOfRole(otherRole(state.role)));
    badge.title = `${PEOPLE[otherRole(state.role)].name}も選んでるよ`;
    const face = avatarOf(otherRole(state.role));
    if (face) badge.append(avatarImage(face));
    bubble.element.append(badge);
  } else if (!theirs) badge?.remove();
}

// The bookings for the day, under the heart once the whole day is the same: the cafe and the
// dinner, each ticked by either person, with its page to book on.
function reserveCardOf(top, stops, played) {
  const card = node('div', `axis-reserve${played ? ' is-new' : ''}`);
  card.style.top = `${top}px`;
  const done = stops.filter(stop => reservedBy(stop.item.id).length);
  card.append(node('p', 'reserve-title', done.length === stops.length ? '予約もばっちり！' : '予約した？'));
  stops.forEach(stop => {
    const by = reservedBy(stop.item.id);
    const row = node('div', `reserve-row${by.length ? ' is-done' : ''}`);
    const check = node('button', 'reserve-check');
    check.type = 'button';
    check.setAttribute('aria-pressed', String(by.length > 0));
    const label = node('span', 'reserve-text');
    label.append(node('small', '', `${sceneOf(stop.scene).label} ${clock(stop.start)}`), node('strong', '', stop.item.name));
    check.append(node('span', 'reserve-box'), label,
      node('span', 'reserve-state', by.length ? (by.includes(state.role) ? '予約済み' : `${PEOPLE[by[0]].name}が予約`) : 'まだ'));
    check.addEventListener('click', async () => {
      if (by.length && !by.includes(state.role)) {
        showToast(`${PEOPLE[by[0]].name}が予約済みにしているよ`);
        return;
      }
      const saved = await sendMark('reserved', stop.item.id, !by.length);
      renderAxes();
      const name = stop.item.label ?? stop.item.name;
      showToast(!saved ? '保存できなかったよ' : by.length ? `${name}を「まだ」に戻したよ` : `${name}を予約済みにしたよ`);
    });
    row.append(check);
    if (stop.item.url) {
      const link = node('a', 'reserve-link', '予約ページ');
      link.href = stop.item.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      row.append(link);
    }
    card.append(row);
  });
  return card;
}

// ---- The day itself, the weather, the picture ----------------------------------------------------

// Now, or the time given in the address for a preview (?now=2026-12-23T16:10).
function nowDate() {
  const given = new URLSearchParams(location.search).get('now');
  const date = given ? new Date(given) : new Date();
  return Number.isNaN(date.getTime()) ? new Date() : date;
}
const isTheDay = date => date.getFullYear() === DAY.getFullYear() && date.getMonth() === DAY.getMonth() && date.getDate() === DAY.getDate();
const daysUntilDay = date => Math.round((DAY - new Date(date.getFullYear(), date.getMonth(), date.getDate())) / 86400000);

const escapeHtml = value => String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

// The forecast for 12/23 at an area, from a week before (Open-Meteo: only the area's place is
// sent).
const WEATHER_DAYS = 7;
const weatherCache = new Map();
const WEATHER_KINDS = [
  [[0], '☀', '晴れ'], [[1, 2], '🌤', '晴れ時々くもり'], [[3], '☁', 'くもり'], [[45, 48], '🌫', 'きり'],
  [[51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82], '☂', '雨'], [[71, 73, 75, 77, 85, 86], '❄', '雪'], [[95, 96, 99], '⚡', '雷雨']
];
async function weatherFor(areaId) {
  const days = daysUntilDay(nowDate());
  const center = centerOf(areaId);
  if (!center || days < 0 || days > WEATHER_DAYS || daysUntilDay(new Date()) > 15) return null;
  // Kept an hour; a miss (no answer) is not asked again for a quarter of an hour.
  const cached = weatherCache.get(areaId);
  if (cached && Date.now() < cached.until) return cached.value;
  const day = '2026-12-23';
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${center[0].toFixed(3)}&longitude=${center[1].toFixed(3)}`
    + `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FTokyo&start_date=${day}&end_date=${day}`;
  try {
    const data = await (await fetch(url, { referrerPolicy: 'no-referrer' })).json();
    const value = readForecast(data);
    weatherCache.set(areaId, { until: Date.now() + (value ? 3600000 : 900000), value });
    return value;
  } catch {
    weatherCache.set(areaId, { until: Date.now() + 900000, value: null });
    return null;
  }
}
function readForecast(data) {
  const daily = data?.daily;
  if (!daily?.weather_code?.length) return null;
  const code = daily.weather_code[0];
  const [, icon, label] = WEATHER_KINDS.find(([codes]) => codes.includes(code)) ?? [[], '☁', 'くもり'];
  return { icon, label, max: Math.round(daily.temperature_2m_max[0]), min: Math.round(daily.temperature_2m_min[0]),
    rain: daily.precipitation_probability_max?.[0] ?? null };
}
const weatherText = (weather, areaId) => `12/23の${state.areaById.get(areaId)?.name ?? ''}は ${weather.icon} ${weather.label}`
  + ` ${weather.max}° / ${weather.min}°${weather.rain != null ? `・降水${weather.rain}%` : ''}`;

async function showWeather(element, areaId) {
  if (!element || !areaId) return;
  const weather = await weatherFor(areaId);
  element.hidden = !weather;
  if (weather) element.textContent = weatherText(weather, areaId);
}

// The day as one picture (once it is the same in full), to send or keep: the two characters, the
// stops down a violet line, the heart with the day in it. Shared where the device can, else saved.
async function saveDayImage() {
  const plan = state.plans[state.role]?.plan;
  if (!plan || !sameDay()) return;
  const canvas = await drawDayImage(plan);
  const blob = await new Promise(resolve => {
    try { canvas.toBlob(resolve, 'image/png'); } catch { resolve(null); }
  });
  if (!blob) {
    showToast('画像をつくれなかったよ');
    return;
  }
  const file = new File([blob], 'futari-1223.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'ふたりの12/23' });
      return;
    } catch (error) {
      if (error?.name === 'AbortError') return;
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  showToast('画像を保存したよ');
}

async function drawDayImage(plan) {
  const area = state.areaById.get(plan.area);
  const stops = dayStopsOf(plan);
  const W = 1080;
  // Tall enough for every stop, the heart under them and the days left under it.
  const H = 470 + 150 * stops.length + 400;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  // The page's own lettering (--round), its letters for this picture loaded first: a canvas does
  // not wait for a web font, and would draw in another one.
  const round = getComputedStyle(document.documentElement).getPropertyValue('--round').trim() || 'sans-serif';
  const words = ['CHRISTMAS 2026', 'ふたりの12/23 ★●＆・…集合', PEOPLE[state.role].name, PEOPLE[otherRole(state.role)].name,
    area?.name ?? '', countdown() || '全部おそろい！', ...stops.flatMap(stop => [stop.item.name, clock(stop.start), sceneOf(stop.scene)?.label ?? ''])].join('');
  await Promise.all(['500', '700'].map(weight => document.fonts?.load(`${weight} 40px "Zen Maru Gothic"`, words))).catch(() => {});
  const left = AVATARS[avatarOf(state.role)]?.color ?? NO_AVATAR_COLOR;
  const right = AVATARS[avatarOf(otherRole(state.role))]?.color ?? NO_AVATAR_COLOR;
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#11172d');
  sky.addColorStop(1, '#2b1e3d');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(255,255,255,${(.2 + (i * 37 % 60) / 100).toFixed(2)})`;
    g.beginPath();
    g.arc((i * 211) % W, (i * 97) % (H * .6), 1 + (i % 3), 0, Math.PI * 2);
    g.fill();
  }
  g.textAlign = 'center';
  g.fillStyle = '#f4d394';
  g.font = `600 30px ${round}`;
  g.fillText('CHRISTMAS 2026', W / 2, 100);
  g.fillStyle = '#f6f1ff';
  g.font = `600 76px ${round}`;
  g.fillText('ふたりの12/23', W / 2, 190);
  const load = src => new Promise(resolve => {
    if (!src) return resolve(null);
    const img = new Image();
    if (/^https?:/.test(src) && !src.startsWith(location.origin)) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
  const faces = await Promise.all([state.role, otherRole(state.role)].map(role =>
    load(avatarOf(role) ? new URL(`media/characters/${avatarOf(role)}.svg`, BASE).href : '')));
  faces.forEach((face, i) => {
    if (!face) return;
    const x = W / 2 + (i ? 70 : -190);
    g.save();
    g.beginPath();
    g.rect(x, 225, 120, 120);
    g.clip();
    g.drawImage(face, x - 120, 225, 240, 120);
    g.restore();
  });
  g.fillStyle = '#f4d394';
  g.font = `40px ${round}`;
  g.fillText('★', W / 2, 300);
  g.fillStyle = '#f6f1ff';
  g.font = `600 34px ${round}`;
  g.fillText(`${PEOPLE[state.role].name} ＆ ${PEOPLE[otherRole(state.role)].name}・${area?.name ?? ''}`, W / 2, 395);
  // The line and the stops.
  const lineX = 300;
  const top = 470;
  const gap = 150;
  const mixed = g.createLinearGradient(0, top, 0, top + gap * stops.length);
  mixed.addColorStop(0, '#e9dcff');
  mixed.addColorStop(1, '#8a63d2');
  g.strokeStyle = mixed;
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(lineX, top - 30);
  g.lineTo(lineX, top + gap * (stops.length - 1) + 110);
  g.stroke();
  const photos = await Promise.all(stops.map(stop => load(stop.scene === 'meeting' ? '' : stop.item.photo)));
  stops.forEach((stop, i) => {
    const cy = top + i * gap;
    g.save();
    g.beginPath();
    g.arc(lineX, cy, 52, 0, Math.PI * 2);
    g.fillStyle = '#1b1930';
    g.fill();
    g.clip();
    if (photos[i]) {
      const img = photos[i];
      const scale = Math.max(104 / img.width, 104 / img.height);
      g.drawImage(img, lineX - img.width * scale / 2, cy - img.height * scale / 2, img.width * scale, img.height * scale);
    } else {
      g.fillStyle = '#f4d394';
      g.font = `52px ${round}`;
      g.textAlign = 'center';
      g.fillText(stop.scene === 'meeting' ? '★' : '●', lineX, cy + 18);
    }
    g.restore();
    g.strokeStyle = '#f4d394';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(lineX, cy, 52, 0, Math.PI * 2);
    g.stroke();
    g.textAlign = 'left';
    g.fillStyle = '#f6f1ff';
    g.font = `700 36px ${round}`;
    g.fillText(clock(stop.start), lineX + 90, cy - 14);
    g.font = `600 40px ${round}`;
    let name = stop.item.name;
    while (g.measureText(name).width > W - lineX - 160 && name.length > 2) name = `${name.slice(0, -2)}…`;
    g.fillText(name, lineX + 90, cy + 34);
    g.fillStyle = '#b9b0d6';
    g.font = `28px ${round}`;
    g.fillText(stop.scene === 'meeting' ? '集合' : sceneOf(stop.scene).label, lineX + 90, cy + 72);
  });
  // The heart, with the day in it.
  const hx = W / 2;
  const hy = top + gap * stops.length + 40;
  const heart = new Path2D(FINALE_FILL);
  g.save();
  g.translate(hx, hy);
  g.scale(2.6, 2.6);
  const fill = g.createLinearGradient(0, 0, 0, 80);
  fill.addColorStop(0, 'rgba(233,220,255,.85)');
  fill.addColorStop(1, 'rgba(138,99,210,.9)');
  g.fillStyle = fill;
  g.fill(heart);
  g.lineWidth = 1.6;
  g.strokeStyle = '#7d55c9';
  g.stroke(heart);
  g.restore();
  g.textAlign = 'center';
  g.fillStyle = '#ffffff';
  g.font = `700 64px ${round}`;
  g.fillText('12/23', hx, hy + 120);
  g.fillStyle = '#f4d394';
  g.font = `600 36px ${round}`;
  g.fillText(countdown() || '全部おそろい！', hx, hy + 270);
  // Both colors along the foot, the two lines that became one.
  const foot = g.createLinearGradient(0, 0, W, 0);
  foot.addColorStop(0, left);
  foot.addColorStop(1, right);
  g.fillStyle = foot;
  g.fillRect(0, H - 14, W, 14);
  return canvas;
}

// ---- The first drag ------------------------------------------------------------------------------

// Once on a device: a hand shows how an ornament is taken up and hung (dragged to the star, or to
// the tree), from one of the candidates. Gone at the first touch.
const HINT_KEY = 'christmas2026-day-builder-drag-hint';
function showDragHint() {
  if (localStorage.getItem(HINT_KEY) || reduceMotion.matches || !$('[data-axes]').hidden || document.body.classList.contains('is-identifying')) return;
  const bubble = state.bubbles.find(entry => !entry.leaving && entry.home);
  const target = bubble && targetOf(bubble);
  if (!target) return;
  const to = targetCenter(target);
  const hint = node('div', 'drag-hint');
  hint.setAttribute('aria-hidden', 'true');
  hint.innerHTML = '<svg viewBox="0 0 24 24"><path d="M9 11V4.5a1.5 1.5 0 0 1 3 0V10m0-1.5a1.5 1.5 0 0 1 3 0V11m0-1a1.5 1.5 0 0 1 3 0v4.5c0 3.6-2.4 6.5-6 6.5h-.6c-2 0-3.5-.8-4.7-2.4L4 15.2a1.5 1.5 0 0 1 2.3-1.9L9 15.5"/></svg>'
    + `<span>つまんで${bubble.kind === 'area' ? '星' : 'ツリー'}へ</span>`;
  hint.style.setProperty('--from-x', `${bubble.home.x}px`);
  hint.style.setProperty('--from-y', `${bubble.home.y}px`);
  hint.style.setProperty('--to-x', `${to.x}px`);
  hint.style.setProperty('--to-y', `${to.y}px`);
  document.body.append(hint);
  localStorage.setItem(HINT_KEY, '1');
  const done = () => hint.remove();
  hint.addEventListener('animationend', done);
  window.addEventListener('pointerdown', done, { once: true });
}

// ---- One axis -------------------------------------------------------------------------------------

// The merge starts once the last tie (the dinner's heart) has lit up.
const ONE_AT = 3000;
// The heart that closes the day: 7rem (112px) across, its top dip (where the one line comes in)
// and its height in pixels (its picture runs from y -10 to 82 at 1.12px each: the dip at y 14 is
// 24 down). Its halves are drawn from the dip in the one line's violet and meet at the bottom point.
const FINALE_CUSP = 27;
const FINALE_HEIGHT = 103;
const FINALE_HALF = 'M0 14C-8 -2 -46 -2 -46 26C-46 48 -18 62 0 80';
const FINALE_FILL = `${FINALE_HALF}C18 62 46 48 46 26C46 -2 8 -2 0 14Z`;

// The days until 12/23, said for under the heart ('' once it has passed).
function countdown() {
  const days = daysUntilDay(nowDate());
  return days > 0 ? `12/23まで、あと${days}日` : days === 0 ? '今日がその日！' : '';
}

// The two lines become one, their colors mixed, from just above the first stop down to the
// heart's dip.
function oneLineOf(top, end) {
  const line = node('span', 'axis-one-line');
  line.style.top = `${top}px`;
  line.style.height = `${Math.max(0, end - top)}px`;
  return line;
}

// The axes part this long after the heart has begun to break.
const SPLIT_AT = 950;

// The two characters side by side in the heart, both smiling (the happy half of each picture).
function heartFaces(avatars, className) {
  const faces = node('span', className);
  faces.setAttribute('aria-hidden', 'true');
  avatars.filter(Boolean).forEach(avatar => {
    const face = node('span', 'finale-face');
    face.append(avatarImage(avatar));
    faces.append(face);
  });
  return faces;
}

// The heart going back into the line as the one axis comes apart (the merge run backwards): its
// light fades, its two halves draw back up into the dip they came from, and a few small lights
// rise out of it.
function fadingHeartOf(top, avatars) {
  const fading = node('div', 'axis-unwind');
  fading.style.top = `${top}px`;
  fading.setAttribute('aria-hidden', 'true');
  fading.innerHTML = '<svg viewBox="-50 -10 100 92">'
    + '<defs><linearGradient id="unwind-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" class="finale-stop-top"/><stop offset="1" class="finale-stop-bottom"/></linearGradient></defs>'
    + `<path class="unwind-fill" d="${FINALE_FILL}"/>`
    + `<path class="unwind-strand" pathLength="1" d="${FINALE_HALF}"/>`
    + `<path class="unwind-strand" pathLength="1" transform="scale(-1 1)" d="${FINALE_HALF}"/>`
    + '</svg>';
  fading.append(heartFaces(avatars, 'finale-faces unwind-faces'));
  [-26, -12, 0, 13, 27].forEach((x, index) => {
    const spark = node('span', 'unwind-spark');
    spark.style.setProperty('--x', `${x}px`);
    spark.style.setProperty('--delay', `${index % 2 ? 180 : 60 + index * 40}ms`);
    fading.append(spark);
  });
  return fading;
}

// The heart after dinner, with the two of them in it and the days left under it. A tap plays the
// whole merge again.
function finaleOf(top, played, avatars) {
  const finale = node('button', `axis-finale${played ? ' is-new' : ''}`);
  finale.type = 'button';
  finale.style.top = `${top}px`;
  finale.setAttribute('aria-label', 'ふたりの一日（タップするともう一度）');
  finale.innerHTML = '<svg viewBox="-50 -10 100 92" aria-hidden="true">'
    + '<defs><linearGradient id="finale-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" class="finale-stop-top"/><stop offset="1" class="finale-stop-bottom"/></linearGradient></defs>'
    + `<path class="finale-fill" d="${FINALE_FILL}"/>`
    + `<path class="finale-strand" pathLength="1" d="${FINALE_HALF}"/>`
    + `<path class="finale-strand" pathLength="1" transform="scale(-1 1)" d="${FINALE_HALF}"/>`
    + '</svg>';
  finale.append(heartFaces(avatars, 'finale-faces'));
  const note = countdown();
  if (note) finale.append(node('span', 'finale-note', note));
  finale.addEventListener('click', () => {
    localStorage.removeItem(ONE_SEEN_KEY);
    state.tiesShown.clear();
    renderAxes();
  });
  return finale;
}

// The town behind the axes: the area on the star of this person's confirmed day, else the other
// person's, else the tree's.
function axesArea() {
  return state.plans[state.role]?.plan?.area ?? state.plans[otherRole(state.role)]?.plan?.area ?? state.area;
}

// The time scale runs down the page: minutes to pixels, and the least room between two stops.
const PX_PER_MIN = 1.5;
const MIN_GAP = 66;
// A tie between two stops both chose, from one ball's center (x -50) to the other's (x 50); the CSS
// keeps the balls that far apart. For a choice, a thread in each person's color draws half a heart
// from their ball and the halves meet in the middle; skate and lights get a plain thread.
const TIE_HALF = '<path class="tie-strand" pathLength="1" d="M-26 0H-16C-16 6 -6 10 0 15"/>'
  + '<path class="tie-lobe" pathLength="1" d="M-16 0C-16 -5.5 -12.5 -8.5 -8 -8.5C-4 -8.5 -1.2 -6 0 -3"/>';
const TIE_HEART = '<svg viewBox="-50 -20 100 40" aria-hidden="true">'
  + '<path class="tie-fill" d="M0 -3C-1.2 -6 -4 -8.5 -8 -8.5C-12.5 -8.5 -16 -5.5 -16 0C-16 6 -6 10 0 15C6 10 16 6 16 0C16 -5.5 12.5 -8.5 8 -8.5C4 -8.5 1.2 -6 0 -3Z"/>'
  + `<g class="tie-left">${TIE_HALF}</g><g class="tie-right" transform="scale(-1 1)">${TIE_HALF}</g></svg>`;
const TIE_THREAD = '<svg viewBox="-50 -20 100 40" aria-hidden="true"><path class="tie-thread" d="M-26 0H26"/></svg>';

// One person's confirmed day as stops in time order: the meeting (the area's star) first when
// the day starts with skating, then skate, cafe, lights and dinner with their times.
function dayStopsOf(plan) {
  if (!plan) return [];
  const area = state.areaById.get(plan.area);
  const computed = computePlan(stopsFor(plan.area, itemFromSnapshot(plan.cafe, 'cafe'), itemFromSnapshot(plan.dinner, 'dinner')));
  const meeting = area?.meeting?.time != null && computed[0]?.scene === 'skate'
    ? { scene: 'meeting', start: area.meeting.time, item: { id: area.id, name: area.meeting.name, area: area.id }, area, travel: 0 } : null;
  return meeting ? [meeting, ...computed] : computed;
}

// The id a heart is sent for: the area for its star, else the store.
const markIdOf = stop => stop.scene === 'meeting' ? stop.area.id : stop.item.id;

function renderAxes() {
  const roles = state.role ? [state.role, otherRole(state.role)] : ROLE_KEYS;
  const rows = roles.map(role => {
    const entry = state.plans[role];
    const plan = entry?.plan;
    const area = plan ? state.areaById.get(plan.area) : null;
    return { role, entry, area, avatar: avatarOf(role), stops: dayStopsOf(plan) };
  });
  const times = rows.flatMap(row => row.stops.map(stop => stop.start));
  const from = Math.floor(((times.length ? Math.min(...times) : 14 * 60) - 20) / 60) * 60;
  const to = Math.ceil(((times.length ? Math.max(...times) : 20 * 60) + 60) / 60) * 60;
  // A little room above the first hour, so its ball is not cut off under the names.
  const y = minutes => 28 + (minutes - from) * PX_PER_MIN;

  const track = $('[data-axes-track]');
  showSkyline($('[data-skyline]'), axesArea());
  track.replaceChildren();
  track.style.setProperty('--cols', String(rows.length));

  // Who is in each column: held at the top while the day scrolls.
  const head = node('div', 'axes-head');
  head.append(node('span', 'axes-corner'));
  rows.forEach((row, index) => {
    const label = node('div', `axis-label${rows.length === 2 ? (index ? ' is-right' : ' is-left') : ''}`);
    label.dataset.role = row.role;
    // One's own face: tapped to choose the character again (only here, on the two axes).
    const own = row.role === state.role && Boolean(row.avatar);
    const face = node(own ? 'button' : 'span', `axis-avatar${own ? ' is-changeable' : ''}`);
    if (row.avatar) face.append(avatarImage(row.avatar));
    if (own) {
      face.type = 'button';
      face.style.setProperty('--c', colorOfRole(row.role));
      face.setAttribute('aria-label', `キャラを選び直す（いまは${AVATARS[row.avatar].label}）`);
      face.addEventListener('click', chooseAvatarAgain);
    }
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

  // Same scene, same choice, in both columns: the area's star (its meeting row), the same store.
  const keyOf = stop => stop.scene === 'meeting' ? stop.area.id : stop.item.id;
  const ids = rows.map(row => new Map(row.stops.map(stop => [stop.scene, keyOf(stop)])));
  const matches = ['meeting', ...SCENE_KEYS].filter(scene => ids[0].get(scene) && ids[0].get(scene) === ids[1]?.get(scene));
  // What the two chose themselves (the steps: area, cafe, dinner) is tied with a heart; skate and
  // lights only come with the area.
  const sameArea = Boolean(rows[0].area && rows[0].area === rows[1]?.area);
  const chosen = (sameArea ? 1 : 0) + matches.filter(scene => scene === 'cafe' || scene === 'dinner').length;
  const colorOf = row => row.avatar ? AVATARS[row.avatar].color : NO_AVATAR_COLOR;

  // Keep the time scale, but never let two stops overlap; a move between them needs room for its
  // label. A stop both chose sits at one height in both columns, so the tie between them runs straight.
  const place = (stops, floors) => {
    let lastY = -Infinity;
    return stops.map(stop => {
      lastY = Math.max(y(stop.start), lastY + (stop.travel > 0 ? MIN_GAP + 46 : MIN_GAP), floors.get(stop.scene) ?? -Infinity);
      return lastY;
    });
  };
  const floors = new Map();
  const indexOf = (row, scene) => row.stops.findIndex(stop => stop.scene === scene);
  let tops = rows.map(row => place(row.stops, floors));
  for (const scene of matches) {
    floors.set(scene, Math.max(...rows.map((row, index) => tops[index][indexOf(row, scene)])));
    tops = rows.map(row => place(row.stops, floors));
  }
  let bottom = y(to);

  // 12/23 itself: the stop under way now on each axis, a line at the time, the next stop said.
  const now = nowDate();
  const today = isTheDay(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const nowStops = rows.map(row => today ? [...row.stops].reverse().find(stop => stop.start <= nowMinutes) ?? null : null);
  if (today && nowMinutes >= from && nowMinutes <= to) {
    const line = node('div', 'axes-now');
    line.style.top = `${y(nowMinutes)}px`;
    line.append(node('span', '', `いま ${clock(nowMinutes)}`));
    body.append(line);
  }

  // The other person's choices this person does not share can be taken (tapped on their axis).
  const choices = otherChoices();
  const takeable = (row, stop) => Boolean(choices) && row.role !== state.role && !matches.includes(stop.scene)
    && (stop.scene === 'meeting' || (['cafe', 'dinner'].includes(stop.scene) && choices[stop.scene]?.id === stop.item.id));
  let offered = false;
  let picking = false;

  // Two people face each other (names outward), and the ties run across the room between them.
  const pair = rows.length === 2;
  // The whole day the same: the two axes become one, and a violet heart closes the day. When they
  // become one (last seen as two on this device) it plays out: ties, then the merge, then the
  // heart. Already one (a reload, opening them again, a redraw) shows it merged at once.
  const one = pair && chosen === 3 && rows.every(row => row.stops.length);
  const oneKey = one ? [rows[0].area.id, ids[0].get('cafe'), ids[0].get('dinner')].join('|') : '';
  const played = one && !reduceMotion.matches && localStorage.getItem(ONE_SEEN_KEY) !== oneKey;
  // Remembered only once both days are known (not while the other's is still on its way).
  if (pair && rows.every(row => row.stops.length)) localStorage.setItem(ONE_SEEN_KEY, oneKey);
  // The one axis comes apart when a store chosen on it is no longer the same: the heart goes back
  // into the line, then the axes part again.
  const split = pair && !one && state.wasOne && !reduceMotion.matches && !$('[data-axes]').hidden;
  state.wasOne = one;
  clearTimeout(state.oneTimer);
  track.classList.remove('is-one', 'is-settled');
  if ((one && !played) || split) track.classList.add('is-one', 'is-settled');
  if (split) {
    state.oneTimer = setTimeout(() => {
      track.classList.remove('is-settled');
      void track.offsetWidth;
      track.classList.remove('is-one');
    }, SPLIT_AT);
  }
  if (played) {
    const axes = $('[data-axes]');
    const snow = axes.classList.contains('is-blown-in') ? (parseFloat(axes.style.getPropertyValue('--reveal-in')) || 0) + 800 : 0;
    state.oneTimer = setTimeout(() => track.classList.add('is-one'), ONE_AT + snow);
  }
  if (pair) {
    const ties = node('div', 'axis-ties');
    ties.style.setProperty('--left', colorOf(rows[0]));
    ties.style.setProperty('--right', colorOf(rows[1]));
    // New ties draw one after another; one added later (a store taken) draws at once.
    let order = 0;
    matches.forEach(scene => {
      const key = `${scene}:${ids[0].get(scene)}`;
      const heart = !AUTO_SCENES.includes(scene);
      // Drawn once when it first appears: a redraw (a resize, say) keeps it as it is.
      const tie = node('div', `axis-tie${heart ? ' is-heart' : ''}${state.tiesShown.has(key) ? '' : ' is-new'}`);
      state.tiesShown.add(key);
      tie.style.top = `${tops[0][indexOf(rows[0], scene)]}px`;
      if (tie.classList.contains('is-new')) tie.style.setProperty('--i', String(order++));
      tie.innerHTML = heart ? TIE_HEART : TIE_THREAD;
      ties.append(tie);
    });
    if (one) {
      const first = tops[0][0];
      const heartTop = tops[0][rows[0].stops.length - 1] + 56;
      ties.append(oneLineOf(first - 40, heartTop + FINALE_CUSP), finaleOf(heartTop, played, rows.map(row => row.avatar)));
      const cardTop = heartTop + FINALE_HEIGHT + 48;
      ties.append(reserveCardOf(cardTop, rows[1].stops.filter(stop => ['cafe', 'dinner'].includes(stop.scene)), played));
      bottom = Math.max(bottom, cardTop + 190);
    } else if (split) {
      const first = tops[0][0];
      const heartTop = tops[0][rows[0].stops.length - 1] + 56;
      ties.append(oneLineOf(first - 40, heartTop + FINALE_CUSP), fadingHeartOf(heartTop, rows.map(row => row.avatar)));
      bottom = Math.max(bottom, heartTop + FINALE_HEIGHT + 60);
    }
    body.append(ties);
  }

  rows.forEach((row, index) => {
    const lane = node('div', `axis-lane${pair ? (index ? ' is-right' : ' is-left') : ''}`);
    lane.style.gridColumn = String(index + 2);
    lane.style.setProperty('--row', colorOf(row));
    if (!row.stops.length) {
      lane.append(node('p', 'axis-empty', state.online || row.role === state.role
        ? 'まだツリーを飾っていないよ' : 'まだ届いていないよ（相手の選択は通信が完了すると見られるよ）'));
    }
    let lastY = -Infinity;
    row.stops.forEach((stop, at) => {
      const top = tops[index][at];
      if (stop.travel > 0) {
        const late = stop.late > LATE_MARGIN;
        const move = node('span', `axis-move${late ? ' is-late' : ''}`, late ? `約${stop.late}分遅れ` : `移動 約${stop.travel}分`);
        move.style.top = `${(lastY + top) / 2}px`;
        lane.append(move);
      }
      lastY = top;
      const canTake = takeable(row, stop);
      offered ||= canTake;
      // This person's own cafe and dinner are chosen again here; merged, the one axis shown is the
      // right one (the same stores).
      const canPick = !canTake && Boolean(state.plans[state.role]?.plan) && ['cafe', 'dinner'].includes(stop.scene)
        && (one ? index === 1 : row.role === state.role);
      picking ||= canPick;
      const item = node(canTake || canPick ? 'button' : 'div', `axis-stop${matches.includes(stop.scene) ? ' is-match' : ''}${stop.scene === 'meeting' ? ' is-area' : ''}${canTake ? ' is-takeable' : ''}${canPick ? ' is-pickable' : ''}`);
      if (canPick) {
        item.type = 'button';
        item.setAttribute('aria-label', `自分の${sceneOf(stop.scene).label}：${stop.item.name}（タップして選び直す）`);
        item.addEventListener('click', () => openPicker(stop.scene));
      }
      // Today: the stop under way now.
      if (today && stop === nowStops[index]) item.classList.add('is-now');
      if (canTake) {
        item.type = 'button';
        const kind = stop.scene === 'meeting' ? `${stop.area.name}の★` : `${sceneOf(stop.scene).label}の${stop.item.name}`;
        item.setAttribute('aria-label', `${PEOPLE[row.role].name}の${kind}（タップして、もらうか見る）`);
        const take = () => takeFromOther(stop.scene === 'meeting' ? { area: stop.area.id } : { [stop.scene]: choices[stop.scene] });
        item.addEventListener('click', () => {
          if (performance.now() < state.suppressClickUntil) return;
          if (stop.scene === 'meeting') openAreaSheet(stop.area.id, { label: 'この★をもらう', run: take, like: markIdOf(stop) });
          else openSheet(choices[stop.scene], { label: 'このお店をもらう', run: take, like: markIdOf(stop) });
        });
      }
      item.dataset.scene = stop.scene;
      item.style.top = `${top}px`;
      item.style.setProperty('--area', stop.area.color);
      const ball = node('span', 'axis-ball');
      if (stop.scene === 'meeting' || !stop.item.photo) ball.innerHTML = svgIcon(stop.scene === 'meeting' ? 'area' : stop.scene);
      else ball.append(image(stop.item.photo));
      const text = node('span', 'axis-text');
      // The meeting says 集合 under its name already ("東京ミッドタウン集合" → "東京ミッドタウン").
      const name = stop.scene === 'meeting' ? stop.item.name.replace(/(.)集合$/u, '$1') : stop.item.name;
      text.append(node('span', 'axis-time', clock(stop.start)), phrased('axis-name', name),
        node('span', 'axis-kind', stop.scene === 'meeting' ? '集合' : sceneOf(stop.scene).label));
      if (canTake) {
        const take = () => takeFromOther(stop.scene === 'meeting' ? { area: stop.area.id } : { [stop.scene]: choices[stop.scene] });
        ball.addEventListener('pointerdown', event => startAxisDrag(event, {
          ball, scene: stop.scene, run: take, hold: () => toggleLike(markIdOf(stop), ball)
        }));
      }
      // A heart on a choice: on this person's own, one the other person sent; on the other's, one
      // this person sent. None once the two axes are one (everything is shared then).
      if (!one && (stop.scene === 'meeting' || ['cafe', 'dinner'].includes(stop.scene))) {
        const from = row.role === state.role ? otherRole(state.role) : state.role;
        if (from && likedBy(from, markIdOf(stop))) {
          const fresh = state.newHearts.has(`${from}:${markIdOf(stop)}`);
          const heart = node('span', `axis-like${row.role === state.role ? ' is-received' : ''}${fresh ? ' is-arriving' : ''}`);
          heart.innerHTML = HEART_SVG;
          heart.dataset.likeId = markIdOf(stop);
          heart.dataset.from = from;
          heart.style.setProperty('--heart', colorOfRole(from));
          heart.setAttribute('role', 'img');
          heart.setAttribute('aria-label', row.role === state.role ? `${PEOPLE[from].name}から♥` : '♥を送ったよ');
          ball.append(heart);
        }
      }
      if (today && stop === nowStops[index]) {
        text.append(node('span', 'axis-now-tag', 'いまここ'));
        ball.append(node('span', 'axis-now-ring'));
      }
      item.append(ball, text);
      lane.append(item);
    });
    bottom = Math.max(bottom, lastY + 48);
    body.append(lane);
  });
  body.style.height = `${bottom}px`;
  track.append(body);
  state.newHearts.clear();
  // New hearts fly in from their sender's face in the names above, then land.
  track.querySelectorAll('.axis-like.is-arriving').forEach(deliverHeart);
  if (one || split) {
    // Both names come together over the one axis (and part with it).
    const and = node('span', 'axes-and');
    and.innerHTML = svgIcon('area');
    and.setAttribute('aria-hidden', 'true');
    head.append(and);
  }

  $('[data-axes-clear]').hidden = !(state.role && state.plans[state.role]?.plan);
  $('[data-axes-image]').hidden = !one;
  showWeather($('[data-axes-weather]'), axesArea());
  const startOver = $('[data-axes-start-over]');
  startOver.hidden = !(state.online && PEOPLE[state.role]?.startsOver);
  if (!startOver.hidden) startOver.textContent = `${PEOPLE[otherRole(state.role)].name}をはじめからにする`;
  // The whole day, unless it is already this person's confirmed one.
  const mine = state.role ? state.plans[state.role]?.plan : null;
  const takeAll = $('[data-axes-take]');
  takeAll.hidden = !choices || Boolean(mine && mine.area === choices.area
    && mine.cafe?.id === choices.cafe?.id && mine.dinner?.id === choices.dinner?.id);
  if (!takeAll.hidden) takeAll.textContent = `${PEOPLE[otherRole(state.role)].name}の候補をまるごともらう`;
  const both = rows.every(row => row.stops.length);
  const mineNow = nowStops[0];
  const next = today ? rows[0].stops.find(stop => stop.start > nowMinutes) : null;
  const todayLine = !today || !rows[0].stops.length ? ''
    : `<small class="axes-today">今日が12/23！ ${next ? `次は${escapeHtml(next.item.name)}（${clock(next.start)}）、あと${next.start - nowMinutes}分` : mineNow ? 'ふたりの12/23、楽しんでね' : ''}</small>`;
  $('[data-axes-note]').innerHTML = todayLine + (both
    ? (one ? '<strong>全部おそろい！</strong>やったね！'
      : chosen ? `おそろいが<strong>${chosen}つ</strong>` : '選んだ候補を見くらべてみて')
    : '相手が確定すると、となりの列に並ぶよ')
    // One short line of help: what a tap does here.
    + (offered && picking ? `<small class="axes-hint">お店をタップすると、${PEOPLE[otherRole(state.role)].name}のをもらったり、自分のを選び直したりできるよ</small>`
      : offered ? `<small class="axes-hint">${PEOPLE[otherRole(state.role)].name}の★やお店をタップすると、もらえるよ</small>`
      : picking ? '<small class="axes-hint">カフェやディナーをタップすると、選び直せるよ</small>' : '');
}

// Log out, then show the login page. A form would not do: this page sends no referrer, so a
// form's POST carries "Origin: null" and the server refuses it; fetch sends the real origin.
async function logOut(event) {
  event.currentTarget.disabled = true;
  await fetch(new URL('logout', BASE), { method: 'POST', redirect: 'manual' }).catch(() => {});
  location.replace(new URL('login.html', BASE));
}

// The "…" menus (over the tree, under the axes): the actions seldom needed. One closes when one of
// its items is chosen, on a tap elsewhere and on Escape; opening one closes the other.
function setUpMenus() {
  const menus = [...document.querySelectorAll('[data-more]')];
  const closeAll = except => menus.forEach(menu => { if (menu !== except) menu.open = false; });
  menus.forEach(menu => {
    menu.addEventListener('toggle', () => { if (menu.open) closeAll(menu); });
    menu.querySelector('.more-list').addEventListener('click', event => {
      if (event.target.closest('button, a')) menu.open = false;
    });
  });
  document.addEventListener('pointerdown', event => {
    if (!event.target.closest?.('[data-more]')) closeAll();
  });
  document.addEventListener('keydown', event => {
    const open = menus.find(menu => menu.open);
    if (event.key !== 'Escape' || !open) return;
    // Escape closes the menu only, not the axes under it.
    event.stopImmediatePropagation();
    open.open = false;
    open.querySelector('summary').focus();
  }, true);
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
  // Stepped only while something paced can be seen: with nothing (or the page hidden), it looks
  // again once a second instead of fifteen times.
  const loop = () => {
    tick();
    setTimeout(loop, document.hidden || !paced.length ? PACED_GATHER_MS : 1000 / PACED_FPS);
  };
  loop();
}

// ---- Start ---------------------------------------------------------------------------------------

async function start() {
  // First, so logging out works even when the area pages cannot be read.
  $('[data-logout]').addEventListener('click', logOut);
  setUpMenus();
  // Not over the room on a new device: the night is hidden behind it.
  startMeteors($('[data-meteors]'), { reducedMotion: reduceMotion, covered: () => document.body.classList.contains('is-identifying') });
  buildSkylines($('[data-skyline]'));
  paceRepaintingAnimations();
  // A device that does not know who it is opens the room at once, before the tree is read, so the
  // tree never shows first. (A known person is checked once the plans are in: identify.)
  const asked = state.role ? null : askWho();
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
  // The page under the question is ready (its hint shown), as it comes into view through the window
  // (if the room was answered before this, the page shows its hint until the plans are in).
  renderTree();
  // Who is here comes before the ornaments: asked on a new device, then a hello.
  await identify(asked);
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
  $('[data-axes-take]').addEventListener('click', () => {
    const choices = otherChoices();
    if (choices) takeFromOther(choices);
  });
  $('[data-greeting-switch]').addEventListener('click', switchPerson);
  $('[data-axes-start-over]').addEventListener('click', startOtherOver);
  $('[data-greeting]').addEventListener('animationend', event => {
    if (event.animationName === 'greet') event.currentTarget.hidden = true;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !$('[data-axes]').hidden && !document.querySelector('dialog[open]')) closeAxes();
  });
  $('#sheet').addEventListener('click', event => { if (event.target === event.currentTarget) event.currentTarget.close(); });
  $('#ask').addEventListener('click', event => { if (event.target === event.currentTarget) event.currentTarget.close(); });
  $('#pick').addEventListener('click', event => { if (event.target === event.currentTarget) event.currentTarget.close(); });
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
  // When the two days are the same in full, the page opens on the two axes (as one).
  if (sameDay()) openAxes();
  else setTimeout(showDragHint, 1600);
  // The other person's changes come in by themselves: every little while, and on coming back.
  schedulePoll();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearTimeout(pollTimer);
    else pollPlans().then(schedulePoll);
  });
  $('[data-axes-image]').addEventListener('click', saveDayImage);
}

// Both people have confirmed the same day: the same area, cafe and dinner.
function sameDay() {
  const [mine, theirs] = ROLE_KEYS.map(role => state.plans[role]?.plan);
  return Boolean(mine && theirs && mine.area === theirs.area
    && mine.cafe?.id === theirs.cafe?.id && mine.dinner?.id === theirs.dinner?.id);
}

start();
